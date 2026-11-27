import 'dotenv/config';
import express from 'express';
import http from 'http';
import path from 'path';
import { fileURLToPath } from 'url';
import { WebSocketServer } from 'ws';
import {
  answerAssistantQuestion,
  createLiveVoiceSession,
  generateTailoredPlan,
} from './server/geminiService.ts';
import {
  fetchAirQualityHeatmapTile,
  getCityNeighborhoodAirMap,
  getGoogleMapsApiKey,
  MapsProxyError,
  validateHeatmapTileParams,
} from './server/mapsService.ts';
import {
  sanitizeChatPayload,
  sanitizeHouseholdProfile,
  sanitizeLiveVoiceContext,
} from './server/validation.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();
app.disable('x-powered-by');
app.use(express.json({ limit: '512kb' }));

// Security headers compatible with iframe preview hosting
app.use((_req, res, next) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  res.setHeader(
    'Permissions-Policy',
    'camera=(), microphone=(), geolocation=()'
  );
  next();
});

// Lightweight per-IP rate limiting for AI endpoints
const RATE_WINDOW_MS = 60_000;
const RATE_MAX_REQUESTS = 30;
const requestCounters = new Map<string, { count: number; resetAt: number }>();

function rateLimitApi(
  req: express.Request,
  res: express.Response,
  next: express.NextFunction
) {
  const clientIp = req.ip || 'unknown';
  const now = Date.now();
  const record = requestCounters.get(clientIp);
  if (!record || now > record.resetAt) {
    requestCounters.set(clientIp, { count: 1, resetAt: now + RATE_WINDOW_MS });
    next();
    return;
  }
  if (record.count >= RATE_MAX_REQUESTS) {
    res.setHeader(
      'Retry-After',
      String(Math.ceil((record.resetAt - now) / 1000))
    );
    res.status(429).json({
      error: 'Too many requests in a short window. Please wait a moment and try again.',
    });
    return;
  }
  record.count += 1;
  next();
}

function extractErrorDetails(err: unknown): {
  status: number;
  message: string;
} {
  if (err && typeof err === 'object') {
    const e = err as { status?: number; code?: number; message?: string };
    const status =
      typeof e.status === 'number'
        ? e.status
        : typeof e.code === 'number'
          ? e.code
          : 500;
    const rawMsg = e.message || '';
    const upper = rawMsg.toUpperCase();
    if (status === 403 || upper.includes('PERMISSION_DENIED')) {
      return {
        status: 403,
        message:
          'Gemini API permission denied. Please verify your API key in Settings > Secrets.',
      };
    }
    if (status === 400 || upper.includes('API_KEY_INVALID')) {
      return {
        status: 400,
        message:
          'Invalid Gemini API key or request. Please check your key in Settings > Secrets.',
      };
    }
    if (status === 429 || upper.includes('RESOURCE_EXHAUSTED')) {
      return {
        status: 429,
        message:
          'Gemini API quota exceeded for the current key. Wait a minute to retry, or select a billing-enabled API key in Settings > Secrets.',
      };
    }
    if (status === 503 || upper.includes('UNAVAILABLE') || upper.includes('HIGH DEMAND')) {
      return {
        status: 503,
        message:
          rawMsg.includes('GEMINI_API_KEY')
            ? rawMsg
            : 'The AI service is temporarily experiencing high demand. Please retry in a few seconds.',
      };
    }
  }
  return {
    status: 500,
    message: 'Unable to complete the request right now. Please try again.',
  };
}

app.get('/api/health', (_req, res) => {
  res.json({ ok: true, service: 'FreshAir' });
});

app.post('/api/plan/generate', rateLimitApi, async (req, res) => {
  try {
    const validation = sanitizeHouseholdProfile(req.body?.profile);
    if (!validation.ok) {
      res.status(400).json({ error: validation.error });
      return;
    }

    const plan = await generateTailoredPlan(validation.profile);
    res.json({ plan });
  } catch (err) {
    const { status, message } = extractErrorDetails(err);
    if (status >= 500) {
      console.error('Error generating plan:', err);
    } else {
      console.warn(`[FreshAir] /api/plan/generate returned ${status}: ${message}`);
    }
    res.status(status).json({ error: message });
  }
});

app.post('/api/assistant/chat', rateLimitApi, async (req, res) => {
  try {
    const validation = sanitizeChatPayload(req.body);
    if (!validation.ok) {
      res.status(400).json({ error: validation.error });
      return;
    }

    const reply = await answerAssistantQuestion({
      message: validation.data.message,
      history: validation.data.history,
      profile: validation.profile,
      adoptedSummary: validation.data.adoptedSummary,
      mode: validation.data.mode,
    });
    res.json({ message: reply });
  } catch (err) {
    const { status, message } = extractErrorDetails(err);
    if (status >= 500) {
      console.error('Error in assistant chat:', err);
    } else {
      console.warn(`[FreshAir] /api/assistant/chat returned ${status}: ${message}`);
    }
    res.status(status).json({ error: message });
  }
});

app.get('/api/maps/config', (_req, res) => {
  const apiKey = getGoogleMapsApiKey();
  res.json({
    configured: Boolean(apiKey),
    apiKey,
  });
});

app.get('/api/maps/neighborhoods', rateLimitApi, async (req, res) => {
  try {
    const city = typeof req.query.city === 'string' ? req.query.city : '';
    const aqi = typeof req.query.aqi === 'string' ? Number(req.query.aqi) : undefined;
    const pm25 = typeof req.query.pm25 === 'string' ? Number(req.query.pm25) : undefined;
    const mapData = await getCityNeighborhoodAirMap(city, { aqi, pm25 });
    res.json({ mapData });
  } catch (err) {
    if (err instanceof MapsProxyError) {
      res.status(err.status).json({
        error: err.message,
        quotaExceeded: err.quotaExceeded,
      });
      return;
    }
    console.error('Error fetching city air map:', err);
    res.status(500).json({
      error: 'Unable to load neighborhood air quality map data right now.',
      quotaExceeded: false,
    });
  }
});

app.get('/api/maps/heatmap/:mapType/:z/:x/:y', async (req, res) => {
  try {
    const validation = validateHeatmapTileParams({
      mapType: req.params.mapType,
      z: req.params.z,
      x: req.params.x,
      y: req.params.y,
    });
    if (!validation.ok) {
      res.status(400).json({ error: validation.error });
      return;
    }

    const tileBuffer = await fetchAirQualityHeatmapTile(
      validation.mapType,
      validation.z,
      validation.x,
      validation.y
    );
    res.setHeader('Content-Type', 'image/png');
    res.setHeader('Cache-Control', 'public, max-age=1800');
    res.send(tileBuffer);
  } catch (err) {
    if (err instanceof MapsProxyError) {
      res.status(err.status).json({
        error: err.message,
        quotaExceeded: err.quotaExceeded,
      });
      return;
    }
    console.error('Error fetching air quality heatmap tile:', err);
    res.status(500).json({
      error: 'Unable to load air quality heatmap tile.',
      quotaExceeded: false,
    });
  }
});

async function startServer() {
  const PORT = Number(process.env.PORT) || 3000;
  const isProd = process.env.NODE_ENV === 'production';

  if (!isProd) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  const server = http.createServer(app);
  const wss = new WebSocketServer({ server, path: '/api/live/voice' });

  wss.on('connection', (clientWs) => {
    let liveSession: Awaited<ReturnType<typeof createLiveVoiceSession>> | null =
      null;
    let isClosing = false;

    const safeSend = (payload: Record<string, unknown>) => {
      if (clientWs.readyState === clientWs.OPEN) {
        clientWs.send(JSON.stringify(payload));
      }
    };

    const cleanupSession = () => {
      if (isClosing) return;
      isClosing = true;
      if (liveSession) {
        try {
          liveSession.close();
        } catch {
          // Ignore close errors
        }
        liveSession = null;
      }
    };

    clientWs.on('message', async (rawData) => {
      try {
        const parsed = JSON.parse(rawData.toString()) as {
          type?: string;
          context?: unknown;
          data?: string;
          text?: string;
        };

        if (parsed.type === 'start') {
          if (liveSession) return;
          const context = sanitizeLiveVoiceContext(parsed.context);
          liveSession = await createLiveVoiceSession(context, {
            onAudioChunk: (audioData) =>
              safeSend({ type: 'audio', data: audioData }),
            onInterrupted: () => safeSend({ type: 'interrupted' }),
            onTurnComplete: () => safeSend({ type: 'turnComplete' }),
            onInputTranscript: (text) =>
              safeSend({ type: 'inputTranscript', text }),
            onOutputTranscript: (text) =>
              safeSend({ type: 'outputTranscript', text }),
            onError: (msg) => safeSend({ type: 'error', error: msg }),
            onClose: () => safeSend({ type: 'closed' }),
          });
          safeSend({ type: 'ready', model: 'gemini-3.8-live' });
          return;
        }

        if (parsed.type === 'audio' && typeof parsed.data === 'string' && liveSession) {
          liveSession.sendRealtimeInput({
            audio: {
              data: parsed.data,
              mimeType: 'audio/pcm;rate=16000',
            },
          });
          return;
        }

        if (parsed.type === 'text' && typeof parsed.text === 'string' && liveSession) {
          const text = parsed.text.trim().slice(0, 400);
          if (text) {
            liveSession.sendRealtimeInput({ text });
          }
        }
      } catch (err) {
        const { message } = extractErrorDetails(err);
        safeSend({ type: 'error', error: message });
        cleanupSession();
      }
    });

    clientWs.on('close', cleanupSession);
    clientWs.on('error', cleanupSession);
  });

  server.listen(PORT, '0.0.0.0', () => {
    console.log(`FreshAir server listening on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
