import {
  GoogleGenAI,
  Modality,
  ThinkingLevel,
  Type,
  type LiveServerMessage,
} from '@google/genai';
import type {
  AirQualityPlan,
  AssistantMode,
  ChatMessage,
  GroundingSource,
  HouseholdProfile,
} from '../src/types/airQuality.ts';
import { isSafeHttpUrl } from '../src/utils/airCalculations.ts';
import type { SanitizedLiveContext } from './validation.ts';

interface CacheEntry {
  plan: AirQualityPlan;
  expiresAt: number;
}

const PLAN_CACHE = new Map<string, CacheEntry>();
const PLAN_CACHE_TTL_MS = 15 * 60 * 1000;
const PLAN_CACHE_MAX_SIZE = 50;

function getCacheKey(profile: HouseholdProfile): string {
  return JSON.stringify({
    c: profile.city.toLowerCase(),
    n: profile.neighborhood.toLowerCase(),
    ht: profile.householdType,
    hs: profile.heatingSource,
    cf: profile.cookingFuel,
    cm: profile.commuteMode,
    s: profile.sensitivity,
    sv: profile.smogSeverity,
  });
}

function getCachedPlan(profile: HouseholdProfile): AirQualityPlan | null {
  const key = getCacheKey(profile);
  const entry = PLAN_CACHE.get(key);
  if (!entry) return null;
  if (Date.now() > entry.expiresAt) {
    PLAN_CACHE.delete(key);
    return null;
  }
  return entry.plan;
}

function setCachedPlan(profile: HouseholdProfile, plan: AirQualityPlan): void {
  if (PLAN_CACHE.size >= PLAN_CACHE_MAX_SIZE) {
    const oldestKey = PLAN_CACHE.keys().next().value;
    if (oldestKey) PLAN_CACHE.delete(oldestKey);
  }
  PLAN_CACHE.set(getCacheKey(profile), {
    plan,
    expiresAt: Date.now() + PLAN_CACHE_TTL_MS,
  });
}

function getAiClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') {
    const err = new Error(
      'GEMINI_API_KEY is not configured. Please add your Gemini API key in Settings > Secrets.'
    ) as Error & { status?: number };
    err.status = 503;
    throw err;
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

function isRetryableModelError(err: unknown): boolean {
  if (!err || typeof err !== 'object') return false;
  const e = err as { status?: number; code?: number; message?: string };
  const status = typeof e.status === 'number' ? e.status : e.code;
  const msg = (e.message || '').toUpperCase();
  return (
    status === 429 ||
    status === 503 ||
    status === 500 ||
    msg.includes('RESOURCE_EXHAUSTED') ||
    msg.includes('UNAVAILABLE') ||
    msg.includes('HIGH DEMAND') ||
    msg.includes('"CODE":429') ||
    msg.includes('"CODE":503')
  );
}

function delay(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function withTimeout<T>(promise: Promise<T>, ms: number, label: string): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const timer = setTimeout(() => {
      const err = new Error(`${label} timed out after ${ms}ms`) as Error & {
        status?: number;
      };
      err.status = 503;
      reject(err);
    }, ms);
    promise.then(
      (val) => {
        clearTimeout(timer);
        resolve(val);
      },
      (err) => {
        clearTimeout(timer);
        reject(err);
      }
    );
  });
}

async function generateWithResilientFallback(params: {
  ai: GoogleGenAI;
  contents: string;
  systemInstruction: string;
  responseMimeType?: string;
  responseSchema?: object;
  preferFast?: boolean;
}) {
  const attempts: Array<{
    model: string;
    thinkingLevel: ThinkingLevel;
    timeoutMs: number;
    waitBeforeMs: number;
  }> = params.preferFast
    ? [
        { model: 'gemini-3.1-flash-lite', thinkingLevel: ThinkingLevel.MINIMAL, timeoutMs: 18000, waitBeforeMs: 0 },
        { model: 'gemini-4-hydrogen', thinkingLevel: ThinkingLevel.LOW, timeoutMs: 15000, waitBeforeMs: 0 },
      ]
    : [
        { model: 'gemini-4-hydrogen', thinkingLevel: ThinkingLevel.LOW, timeoutMs: 12000, waitBeforeMs: 0 },
        { model: 'gemini-3.1-flash-lite', thinkingLevel: ThinkingLevel.MINIMAL, timeoutMs: 14000, waitBeforeMs: 0 },
      ];

  let lastError: unknown;
  for (const attempt of attempts) {
    if (attempt.waitBeforeMs > 0) {
      await delay(attempt.waitBeforeMs);
    }
    try {
      return await withTimeout(
        params.ai.models.generateContent({
          model: attempt.model,
          contents: params.contents,
          config: {
            systemInstruction: params.systemInstruction,
            thinkingConfig: { thinkingLevel: attempt.thinkingLevel },
            ...(params.responseMimeType
              ? { responseMimeType: params.responseMimeType }
              : {}),
            ...(params.responseSchema
              ? { responseSchema: params.responseSchema }
              : {}),
          },
        }),
        attempt.timeoutMs,
        attempt.model
      );
    } catch (err) {
      lastError = err;
      if (!isRetryableModelError(err)) {
        throw err;
      }
    }
  }
  throw lastError;
}

export function extractGroundingSources(
  chunks: Array<{ web?: { uri?: string; title?: string } }> | undefined
): GroundingSource[] {
  if (!chunks || !Array.isArray(chunks)) return [];
  const seen = new Set<string>();
  const sources: GroundingSource[] = [];
  for (const chunk of chunks) {
    const uri = chunk.web?.uri;
    const title = chunk.web?.title;
    if (uri && title && isSafeHttpUrl(uri) && !seen.has(uri)) {
      seen.add(uri);
      sources.push({ title: title.slice(0, 140), uri });
    }
  }
  return sources.slice(0, 6);
}

export function parseAssistantReply(fullText: string): {
  reply: string;
  suggestedFollowUps: string[];
} {
  const trimmed = fullText.trim();
  const markerIndex = trimmed.lastIndexOf('FOLLOWUPS:');
  if (markerIndex === -1) {
    return {
      reply:
        trimmed ||
        'I could not generate a response for that question. Please try rephrasing.',
      suggestedFollowUps: [],
    };
  }

  const reply = trimmed.slice(0, markerIndex).trim();
  const rawFollowUps = trimmed
    .slice(markerIndex + 'FOLLOWUPS:'.length)
    .trim();
  const suggestedFollowUps = rawFollowUps
    .split('|')
    .map((s) => s.trim())
    .filter(Boolean)
    .slice(0, 3);

  return {
    reply:
      reply ||
      'I could not generate a response for that question. Please try rephrasing.',
    suggestedFollowUps,
  };
}

function formatProfileDescription(profile: HouseholdProfile): string {
  const householdLabels: Record<HouseholdProfile['householdType'], string> = {
    'family-kids': 'Family with school-age or young children',
    'multi-gen': 'Multi-generational household with older adults',
    'couple-pets': 'Couple or roommates with indoor pets',
    'solo-apartment': 'Apartment resident',
  };
  const heatingLabels: Record<HouseholdProfile['heatingSource'], string> = {
    'gas-furnace': 'Forced-air natural gas furnace',
    'wood-stove': 'Wood-burning fireplace or pellet stove',
    'electric-heatpump': 'Electric heat pump or baseboard',
    'district-radiator': 'Building central boiler / radiator',
  };
  const cookingLabels: Record<HouseholdProfile['cookingFuel'], string> = {
    'gas-stove': 'Natural gas or propane range',
    'electric-coil': 'Standard electric coil stove',
    induction: 'Induction cooktop',
    'biomass-lpg': 'LPG cylinder or solid-fuel stove',
  };
  const commuteLabels: Record<HouseholdProfile['commuteMode'], string> = {
    'solo-car': 'Daily solo car driving',
    carpool: 'Shared neighborhood carpool',
    'transit-walk': 'Public transit and walking',
    'ebike-scooter': 'E-bike or micromobility',
  };
  const sensitivityLabels: Record<HouseholdProfile['sensitivity'], string> = {
    standard: 'General urban health protection',
    'asthma-pediatric': 'Asthma, pediatric airways, or respiratory sensitivity',
    'senior-cardiac': 'Cardiovascular or older-adult vulnerability',
  };
  const severityLabels: Record<HouseholdProfile['smogSeverity'], string> = {
    moderate: 'Moderate winter haze (AQI 80-130)',
    unhealthy: 'Unhealthy urban winter smog (AQI 140-200)',
    'severe-inversion': 'Severe winter thermal inversion / episode (AQI 210+)',
  };

  return [
    `Location: ${profile.city}${profile.neighborhood ? `, ${profile.neighborhood}` : ''}`,
    `Household: ${householdLabels[profile.householdType]}`,
    `Heating: ${heatingLabels[profile.heatingSource]}`,
    `Cooking: ${cookingLabels[profile.cookingFuel]}`,
    `Commute: ${commuteLabels[profile.commuteMode]}`,
    `Health sensitivity: ${sensitivityLabels[profile.sensitivity]}`,
    `Current smog situation: ${severityLabels[profile.smogSeverity]}`,
  ].join('\n');
}

const PLAN_RESPONSE_SCHEMA = {
  type: Type.OBJECT,
  properties: {
    localBriefing: {
      type: Type.OBJECT,
      properties: {
        city: { type: Type.STRING },
        aqiEstimate: { type: Type.INTEGER },
        aqiCategory: { type: Type.STRING },
        pm25EstimateUg: { type: Type.NUMBER },
        primaryPollutants: {
          type: Type.ARRAY,
          items: { type: Type.STRING },
        },
        weather: {
          type: Type.OBJECT,
          properties: {
            tempC: { type: Type.NUMBER },
            humidityPct: { type: Type.INTEGER },
            windKmh: { type: Type.INTEGER },
            condition: { type: Type.STRING },
            dispersionRisk: { type: Type.STRING },
          },
          required: ['tempC', 'humidityPct', 'windKmh', 'condition', 'dispersionRisk'],
        },
        pollutantBreakdown: {
          type: Type.OBJECT,
          properties: {
            pm25Ug: { type: Type.NUMBER },
            pm10Ug: { type: Type.NUMBER },
            no2Ppb: { type: Type.INTEGER },
          },
          required: ['pm25Ug', 'pm10Ug', 'no2Ppb'],
        },
        dos: {
          type: Type.ARRAY,
          items: { type: Type.STRING },
        },
        donts: {
          type: Type.ARRAY,
          items: { type: Type.STRING },
        },
        activityAdvisories: {
          type: Type.OBJECT,
          properties: {
            outdoorExercise: { type: Type.STRING },
            windowVentilation: { type: Type.STRING },
            maskGuidance: { type: Type.STRING },
          },
          required: ['outdoorExercise', 'windowVentilation', 'maskGuidance'],
        },
        weeklyTrend: {
          type: Type.ARRAY,
          items: {
            type: Type.OBJECT,
            properties: {
              day: { type: Type.STRING },
              outdoorAqi: { type: Type.INTEGER },
              pm25Ug: { type: Type.NUMBER },
              windKmh: { type: Type.INTEGER },
            },
            required: ['day', 'outdoorAqi', 'pm25Ug', 'windKmh'],
          },
        },
        inversionMechanism: { type: Type.STRING },
        healthGuidance: { type: Type.STRING },
        peakRiskHours: { type: Type.STRING },
        cleanerWindowHours: { type: Type.STRING },
        liveSummary: { type: Type.STRING },
      },
      required: [
        'city',
        'aqiEstimate',
        'aqiCategory',
        'pm25EstimateUg',
        'primaryPollutants',
        'weather',
        'pollutantBreakdown',
        'dos',
        'donts',
        'activityAdvisories',
        'weeklyTrend',
        'inversionMechanism',
        'healthGuidance',
        'peakRiskHours',
        'cleanerWindowHours',
        'liveSummary',
      ],
    },
    dailyRoutine: {
      type: Type.ARRAY,
      items: {
        type: Type.OBJECT,
        properties: {
          id: { type: Type.STRING },
          timeWindow: { type: Type.STRING },
          period: { type: Type.STRING },
          title: { type: Type.STRING },
          action: { type: Type.STRING },
          lowEmissionHabit: { type: Type.STRING },
          exposureReductionPct: { type: Type.INTEGER },
          whyItMatters: { type: Type.STRING },
        },
        required: [
          'id',
          'timeWindow',
          'period',
          'title',
          'action',
          'lowEmissionHabit',
          'exposureReductionPct',
          'whyItMatters',
        ],
      },
    },
    indoorHacks: {
      type: Type.ARRAY,
      items: {
        type: Type.OBJECT,
        properties: {
          id: { type: Type.STRING },
          title: { type: Type.STRING },
          category: { type: Type.STRING },
          costTier: { type: Type.STRING },
          setupTime: { type: Type.STRING },
          steps: { type: Type.ARRAY, items: { type: Type.STRING } },
          pm25DropPct: { type: Type.INTEGER },
          indoorDropUg: { type: Type.NUMBER },
          impactExplanation: { type: Type.STRING },
        },
        required: [
          'id',
          'title',
          'category',
          'costTier',
          'setupTime',
          'steps',
          'pm25DropPct',
          'indoorDropUg',
          'impactExplanation',
        ],
      },
    },
    sustainableAlternatives: {
      type: Type.ARRAY,
      items: {
        type: Type.OBJECT,
        properties: {
          id: { type: Type.STRING },
          category: { type: Type.STRING },
          currentHabit: { type: Type.STRING },
          alternative: { type: Type.STRING },
          personalExposureDelta: { type: Type.STRING },
          communityEmissionDelta: { type: Type.STRING },
          weeklyCo2SavedKg: { type: Type.NUMBER },
          weeklyPm25SavedGrams: { type: Type.NUMBER },
          indoorPm25DropUg: { type: Type.NUMBER },
          cleanHoursGained: { type: Type.NUMBER },
          difficulty: { type: Type.STRING },
          directImpactExplanation: { type: Type.STRING },
        },
        required: [
          'id',
          'category',
          'currentHabit',
          'alternative',
          'personalExposureDelta',
          'communityEmissionDelta',
          'weeklyCo2SavedKg',
          'weeklyPm25SavedGrams',
          'indoorPm25DropUg',
          'cleanHoursGained',
          'difficulty',
          'directImpactExplanation',
        ],
      },
    },
    communityActions: {
      type: Type.ARRAY,
      items: {
        type: Type.OBJECT,
        properties: {
          id: { type: Type.STRING },
          title: { type: Type.STRING },
          audience: { type: Type.STRING },
          actionSteps: {
            type: Type.ARRAY,
            items: { type: Type.STRING },
          },
          collectiveImpact: { type: Type.STRING },
          shareMessage: { type: Type.STRING },
        },
        required: [
          'id',
          'title',
          'audience',
          'actionSteps',
          'collectiveImpact',
          'shareMessage',
        ],
      },
    },
  },
  required: [
    'localBriefing',
    'dailyRoutine',
    'indoorHacks',
    'sustainableAlternatives',
    'communityActions',
  ],
};

export async function generateTailoredPlan(
  profile: HouseholdProfile
): Promise<AirQualityPlan> {
  const cached = getCachedPlan(profile);
  if (cached) {
    return cached;
  }

  const ai = getAiClient();
  const locationLabel = `${profile.city}${profile.neighborhood ? `, ${profile.neighborhood}` : ''}`;

  const prompt = `Create a concise, practical winter smog action plan for a household in ${locationLabel}.

PROFILE:
${formatProfileDescription(profile)}

INSTRUCTIONS:
- Ground localBriefing in ${locationLabel}'s winter meteorology, terrain, heating/traffic sources, and realistic PM2.5/AQI range.
- Include realistic winter weather (tempC, humidityPct, windKmh, short condition label, dispersionRisk as exactly one of "High Trap", "Moderate Mix", or "Good Dispersion"), pollutantBreakdown (pm25Ug, pm10Ug, no2Ppb), 3 crisp local dos, 3 crisp local donts, concise activityAdvisories (outdoorExercise, windowVentilation, maskGuidance), and a 7-item weeklyTrend array starting today (short 3-letter weekday labels like Fri, Sat, Sun, Mon, Tue, Wed, Thu) showing predicted outdoorAqi, pm25Ug, and windKmh over the next 7 days.
- Return 4 dailyRoutine items (Morning, Midday, Evening), 4 indoorHacks, 4 sustainableAlternatives, and 3 communityActions tailored to ${profile.heatingSource}, ${profile.cookingFuel}, ${profile.commuteMode}, and ${profile.sensitivity}.
- Keep descriptions crisp (1-2 sentences each) and clearly explain the direct physical/health impact of each choice.`;

  const systemInstruction =
    'You are FreshAir, an urban environmental health scientist. Provide concise, scientifically accurate winter air quality guidance with clear cause-and-effect explanations.';

  const planResponse = await generateWithResilientFallback({
    ai,
    contents: prompt,
    systemInstruction,
    responseMimeType: 'application/json',
    responseSchema: PLAN_RESPONSE_SCHEMA,
    preferFast: true,
  });

  const rawJson = (planResponse.text ?? '{}').trim();
  const parsed = JSON.parse(rawJson) as Omit<
    AirQualityPlan,
    'generatedAt' | 'isBaseline'
  >;

  const validPeriods = new Set(['Morning', 'Midday', 'Evening']);
  const validHackCategories = new Set([
    'Filtration',
    'Ventilation',
    'Source Control',
    'Sealing',
  ]);
  const validAltCategories = new Set([
    'Mobility',
    'Cooking',
    'Heating',
    'Community',
  ]);
  const validDifficulties = new Set(['Quick Win', 'Routine Shift', 'Upgrade']);
  const validDispersion = new Set([
    'High Trap',
    'Moderate Mix',
    'Good Dispersion',
  ]);

  const rawBriefing = parsed.localBriefing;
  const rawWeather = rawBriefing?.weather;
  const rawPollutants = rawBriefing?.pollutantBreakdown;
  const rawAdvisories = rawBriefing?.activityAdvisories;

  const result: AirQualityPlan = {
    generatedAt: new Date().toISOString(),
    isBaseline: false,
    localBriefing: {
      ...rawBriefing,
      weather: {
        tempC:
          typeof rawWeather?.tempC === 'number' && Number.isFinite(rawWeather.tempC)
            ? Math.round(rawWeather.tempC)
            : 14,
        humidityPct:
          typeof rawWeather?.humidityPct === 'number' && Number.isFinite(rawWeather.humidityPct)
            ? Math.max(10, Math.min(100, Math.round(rawWeather.humidityPct)))
            : 68,
        windKmh:
          typeof rawWeather?.windKmh === 'number' && Number.isFinite(rawWeather.windKmh)
            ? Math.max(0, Math.round(rawWeather.windKmh))
            : 7,
        condition: rawWeather?.condition || 'Cool Winter Haze',
        dispersionRisk: validDispersion.has(rawWeather?.dispersionRisk)
          ? rawWeather.dispersionRisk
          : 'High Trap',
      },
      pollutantBreakdown: {
        pm25Ug:
          typeof rawPollutants?.pm25Ug === 'number' && Number.isFinite(rawPollutants.pm25Ug)
            ? Number(rawPollutants.pm25Ug.toFixed(1))
            : rawBriefing.pm25EstimateUg,
        pm10Ug:
          typeof rawPollutants?.pm10Ug === 'number' && Number.isFinite(rawPollutants.pm10Ug)
            ? Math.round(rawPollutants.pm10Ug)
            : Math.round(rawBriefing.pm25EstimateUg * 1.65),
        no2Ppb:
          typeof rawPollutants?.no2Ppb === 'number' && Number.isFinite(rawPollutants.no2Ppb)
            ? Math.round(rawPollutants.no2Ppb)
            : 36,
      },
      dos:
        Array.isArray(rawBriefing?.dos) && rawBriefing.dos.length > 0
          ? rawBriefing.dos.slice(0, 4)
          : [
              `Use protected transit or side streets during ${rawBriefing.peakRiskHours}.`,
              `Cross-ventilate briefly during ${rawBriefing.cleanerWindowHours}.`,
              'Run bedroom HEPA filtration continuously overnight.',
            ],
      donts:
        Array.isArray(rawBriefing?.donts) && rawBriefing.donts.length > 0
          ? rawBriefing.donts.slice(0, 4)
          : [
              `Avoid vigorous roadside exercise during ${rawBriefing.peakRiskHours}.`,
              'Do not burn candles, incense, or unvented indoor fuels.',
              'Avoid idling vehicles near residential entryways or schools.',
            ],
      activityAdvisories: {
        outdoorExercise:
          rawAdvisories?.outdoorExercise ||
          `Avoid heavy outdoor cardio during ${rawBriefing.peakRiskHours}; prefer ${rawBriefing.cleanerWindowHours}.`,
        windowVentilation:
          rawAdvisories?.windowVentilation ||
          `Keep windows sealed at peak smog; air out 10–15 min during ${rawBriefing.cleanerWindowHours}.`,
        maskGuidance:
          rawAdvisories?.maskGuidance ||
          'Use a well-fitted N95/FFP2 mask near busy arterial corridors.',
      },
      weeklyTrend:
        Array.isArray(rawBriefing?.weeklyTrend) && rawBriefing.weeklyTrend.length >= 7
          ? rawBriefing.weeklyTrend.slice(0, 7).map((pt, idx) => ({
              day: pt?.day || ['Fri', 'Sat', 'Sun', 'Mon', 'Tue', 'Wed', 'Thu'][idx],
              outdoorAqi:
                typeof pt?.outdoorAqi === 'number' && Number.isFinite(pt.outdoorAqi)
                  ? Math.max(15, Math.min(500, Math.round(pt.outdoorAqi)))
                  : rawBriefing.aqiEstimate,
              pm25Ug:
                typeof pt?.pm25Ug === 'number' && Number.isFinite(pt.pm25Ug)
                  ? Math.max(4, Number(pt.pm25Ug.toFixed(1)))
                  : rawBriefing.pm25EstimateUg,
              windKmh:
                typeof pt?.windKmh === 'number' && Number.isFinite(pt.windKmh)
                  ? Math.max(1, Math.round(pt.windKmh))
                  : 7,
            }))
          : [],
      sources: [],
    },
    dailyRoutine: (parsed.dailyRoutine ?? []).map((item, idx) => ({
      ...item,
      id: item.id || `routine-${idx + 1}`,
      period: validPeriods.has(item.period) ? item.period : 'Morning',
    })),
    indoorHacks: (parsed.indoorHacks ?? []).map((item, idx) => ({
      ...item,
      id: item.id || `hack-${idx + 1}`,
      category: validHackCategories.has(item.category)
        ? item.category
        : 'Filtration',
    })),
    sustainableAlternatives: (parsed.sustainableAlternatives ?? []).map(
      (item, idx) => ({
        ...item,
        id: item.id || `alt-${idx + 1}`,
        category: validAltCategories.has(item.category)
          ? item.category
          : 'Mobility',
        difficulty: validDifficulties.has(item.difficulty)
          ? item.difficulty
          : 'Quick Win',
      })
    ),
    communityActions: (parsed.communityActions ?? []).map((item, idx) => ({
      ...item,
      id: item.id || `community-${idx + 1}`,
    })),
  };

  setCachedPlan(profile, result);
  return result;
}

export interface AssistantModeConfig {
  mode: AssistantMode;
  roleTitle: string;
  model: string;
  thinkingLevel: ThinkingLevel;
  fallbackModel: string;
  fallbackThinkingLevel: ThinkingLevel;
  systemInstruction: string;
  timeoutMs: number;
}

export function resolveAssistantModeConfig(
  mode: AssistantMode
): AssistantModeConfig {
  switch (mode) {
    case 'fast':
      return {
        mode: 'fast',
        roleTitle: 'Rapid Air Quality Triage Nurse',
        model: 'gemini-3.1-flash-lite',
        thinkingLevel: ThinkingLevel.MINIMAL,
        fallbackModel: 'gemini-4-hydrogen',
        fallbackThinkingLevel: ThinkingLevel.LOW,
        timeoutMs: 10000,
        systemInstruction:
          'You are FreshAir\'s Rapid Air Quality Triage Nurse. Give immediate, practical protective guidance in 2-4 crisp sentences tailored to the household context.',
      };
    case 'complex':
      return {
        mode: 'complex',
        roleTitle: 'Indoor Air & Community Systems Planner',
        model: 'gemini-4-hydrogen',
        thinkingLevel: ThinkingLevel.HIGH,
        fallbackModel: 'gemini-3.1-flash-lite',
        fallbackThinkingLevel: ThinkingLevel.MINIMAL,
        timeoutMs: 18000,
        systemInstruction:
          'You are FreshAir\'s Indoor Air & Community Systems Planner. Design multi-step filtration setups, timed ventilation schedules, and neighborhood clean-air routines with clear quantitative tradeoffs.',
      };
    case 'deep':
      return {
        mode: 'deep',
        roleTitle: 'Environmental Epidemiology & Aerosol Analyst',
        model: 'gemini-4-hydrogen',
        thinkingLevel: ThinkingLevel.XHIGH,
        fallbackModel: 'gemini-4-hydrogen',
        fallbackThinkingLevel: ThinkingLevel.LOW,
        timeoutMs: 22000,
        systemInstruction:
          'You are FreshAir\'s Environmental Epidemiology & Aerosol Analyst. Provide thorough root-cause reasoning on PM2.5/NO2 infiltration physics, room CADR/ACH sizing, and cumulative health exposure reduction.',
      };
    case 'general':
    default:
      return {
        mode: 'general',
        roleTitle: 'Urban Family Clean-Air Coach',
        model: 'gemini-4-hydrogen',
        thinkingLevel: ThinkingLevel.LOW,
        fallbackModel: 'gemini-3.1-flash-lite',
        fallbackThinkingLevel: ThinkingLevel.MINIMAL,
        timeoutMs: 14000,
        systemInstruction:
          'You are FreshAir\'s Urban Family Clean-Air Coach. Give empathetic, evidence-based winter air quality advice explaining the direct exposure and emission impact of everyday choices.',
      };
  }
}

export async function answerAssistantQuestion(params: {
  message: string;
  history: Array<{ role: 'user' | 'assistant'; text: string }>;
  profile: HouseholdProfile;
  adoptedSummary: string[];
  mode?: AssistantMode;
}): Promise<ChatMessage> {
  const ai = getAiClient();
  const modeConfig = resolveAssistantModeConfig(params.mode ?? 'general');

  const contextualInstruction = `${modeConfig.systemInstruction}

ACTIVE HOUSEHOLD CONTEXT:
${formatProfileDescription(params.profile)}
Adopted choices: ${
    params.adoptedSummary.length > 0
      ? params.adoptedSummary.join('; ')
      : 'None selected yet'
  }

RESPONSE FORMAT:
Respond clearly in concise paragraphs or short bullet points. Always explain the direct exposure or emission impact of your advice. End with a new line "FOLLOWUPS:" followed by 2 short follow-up questions separated by " | ".`;

  const sdkHistory = params.history.slice(-12).map((turn) => ({
    role: turn.role === 'assistant' ? 'model' : 'user',
    parts: [{ text: turn.text }],
  }));

  const attemptModels = [
    {
      model: modeConfig.model,
      thinkingLevel: modeConfig.thinkingLevel,
      timeoutMs: modeConfig.timeoutMs,
    },
    {
      model: modeConfig.fallbackModel,
      thinkingLevel: modeConfig.fallbackThinkingLevel,
      timeoutMs: 12000,
    },
  ];

  let response;
  let usedModel = modeConfig.model;
  let lastError: unknown;

  for (const attempt of attemptModels) {
    try {
      const chat = ai.chats.create({
        model: attempt.model,
        config: {
          systemInstruction: contextualInstruction,
          thinkingConfig: { thinkingLevel: attempt.thinkingLevel },
        },
        history: sdkHistory,
      });

      response = await withTimeout(
        chat.sendMessage({ message: params.message }),
        attempt.timeoutMs,
        attempt.model
      );
      usedModel = attempt.model;
      break;
    } catch (err) {
      lastError = err;
      if (!isRetryableModelError(err)) {
        throw err;
      }
    }
  }

  if (!response) {
    throw lastError ?? new Error('Unable to reach FreshAir chat assistant.');
  }

  const sources = extractGroundingSources(
    response.candidates?.[0]?.groundingMetadata?.groundingChunks
  );
  const { reply, suggestedFollowUps } = parseAssistantReply(response.text ?? '');

  return {
    id: `msg-${Date.now()}`,
    role: 'assistant',
    text: reply,
    sources,
    suggestedFollowUps,
    modelUsed: usedModel,
    modeUsed: modeConfig.mode,
  };
}

export interface LiveVoiceHandlers {
  onAudioChunk: (base64Pcm24k: string) => void;
  onInterrupted: () => void;
  onTurnComplete: () => void;
  onInputTranscript: (text: string) => void;
  onOutputTranscript: (text: string) => void;
  onError: (message: string) => void;
  onClose: () => void;
}

export async function createLiveVoiceSession(
  context: SanitizedLiveContext,
  handlers: LiveVoiceHandlers
) {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') {
    const err = new Error(
      'GEMINI_API_KEY is not configured. Please add your Gemini API key in Settings > Secrets.'
    ) as Error & { status?: number };
    err.status = 503;
    throw err;
  }
  const liveAi = new GoogleGenAI({
    apiKey,
    apiVersion: 'v1beta',
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
  const location = `${context.city}${context.neighborhood ? `, ${context.neighborhood}` : ''}`;
  const habits =
    context.adoptedSummary.length > 0
      ? context.adoptedSummary.join(', ')
      : 'standard urban protections';

  const systemInstruction = `You are FreshAir, a warm, concise live voice air quality advisor speaking in real time with a household in ${location}.
Current conditions: AQI ${context.aqiEstimate} (${context.aqiCategory}), outdoor PM2.5 around ${context.pm25EstimateUg} micrograms per cubic meter.
Health profile: ${context.sensitivity}. Active household habits: ${habits}.
Keep spoken answers conversational, practical, and brief (2-3 natural sentences per turn unless asked for more detail), explaining the direct exposure or emission impact clearly.`;

  const session = await liveAi.live.connect({
    model: 'gemini-3.8-live',
    config: {
      responseModalities: [Modality.AUDIO],
      speechConfig: {
        voiceConfig: {
          prebuiltVoiceConfig: { voiceName: 'Zephyr' },
        },
      },
      inputAudioTranscription: {},
      outputAudioTranscription: {},
      systemInstruction,
    },
    callbacks: {
      onmessage: (message: LiveServerMessage) => {
        const content = message.serverContent;
        for (const part of content?.modelTurn?.parts ?? []) {
          if (part.inlineData?.data) {
            handlers.onAudioChunk(part.inlineData.data);
          }
        }
        if (content?.inputTranscription?.text) {
          handlers.onInputTranscript(content.inputTranscription.text);
        }
        if (content?.outputTranscription?.text) {
          handlers.onOutputTranscript(content.outputTranscription.text);
        }
        if (content?.interrupted) {
          handlers.onInterrupted();
        }
        if (content?.turnComplete) {
          handlers.onTurnComplete();
        }
      },
      onerror: (err: unknown) => {
        const rawMsg =
          err instanceof Error
            ? err.message
            : err && typeof err === 'object' && 'message' in err
              ? String((err as { message?: unknown }).message ?? '')
              : '';
        console.error('[FreshAir Live API error]', rawMsg, err);
        handlers.onError(
          rawMsg || 'Live voice session encountered a connection error.'
        );
      },
      onclose: (event?: { code?: number; reason?: string }) => {
        if (event && event.code && event.code !== 1000 && event.reason) {
          console.warn('[FreshAir Live API close]', event.code, event.reason);
        }
        handlers.onClose();
      },
    },
  });

  return session;
}
