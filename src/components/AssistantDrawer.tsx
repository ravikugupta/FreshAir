import { useCallback, useEffect, useRef, useState } from 'react';
import {
  AudioLines,
  ExternalLink,
  Loader2,
  MessageSquare,
  Mic,
  MicOff,
  PhoneOff,
  Send,
  Trash2,
  X,
} from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import type {
  AssistantMode,
  ChatMessage,
  HouseholdProfile,
  LocalBriefing,
} from '../types/airQuality.ts';
import { isSafeHttpUrl } from '../utils/airCalculations.ts';
import {
  createAudioBufferFromPcm16Base64,
  downsampleFloat32,
  encodeFloat32ToPcm16Base64,
} from '../utils/liveAudio.ts';

interface AssistantDrawerProps {
  open: boolean;
  initialChannel?: 'chat' | 'voice';
  onClose: () => void;
  profile: HouseholdProfile;
  localBriefing: LocalBriefing;
  adoptedSummary: string[];
}

const STARTER_QUESTIONS = [
  'Is it safe for young kids to play outside at lunchtime today?',
  'How do I size a DIY box-fan filter for a 30 m² bedroom?',
  'Best indoor air move if we rent and have a gas stove?',
  'How can our building lower winter boiler smoke together?',
];

const CHAT_MODE_OPTIONS: Array<{
  id: AssistantMode;
  label: string;
  roleTitle: string;
  modelBadge: string;
}> = [
  {
    id: 'fast',
    label: 'Quick',
    roleTitle: 'Rapid Triage Nurse',
    modelBadge: 'gemini-3.1-flash-lite',
  },
  {
    id: 'general',
    label: 'General',
    roleTitle: 'Urban Clean-Air Coach',
    modelBadge: 'gemini-4-hydrogen',
  },
  {
    id: 'complex',
    label: 'Planner',
    roleTitle: 'Systems & Home Planner',
    modelBadge: 'gemini-4-hydrogen',
  },
  {
    id: 'deep',
    label: 'Deep',
    roleTitle: 'Aerosol Exposure Analyst',
    modelBadge: 'gemini-4-hydrogen',
  },
];

type VoiceConnectionState =
  | 'idle'
  | 'connecting'
  | 'live'
  | 'error';

interface VoiceTranscriptItem {
  id: string;
  speaker: 'user' | 'assistant';
  text: string;
}

export function AssistantDrawer({
  open,
  initialChannel = 'chat',
  onClose,
  profile,
  localBriefing,
  adoptedSummary,
}: AssistantDrawerProps) {
  const [channel, setChannel] = useState<'chat' | 'voice'>(initialChannel);
  const [chatMode, setChatMode] = useState<AssistantMode>('general');
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [input, setInput] = useState('');
  const [isSending, setIsSending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Live voice conversation state (gemini-3.8-live)
  const [voiceState, setVoiceState] = useState<VoiceConnectionState>('idle');
  const [isMuted, setIsMuted] = useState(false);
  const [voiceError, setVoiceError] = useState<string | null>(null);
  const [voiceTranscripts, setVoiceTranscripts] = useState<
    VoiceTranscriptItem[]
  >([]);

  const inputRef = useRef<HTMLInputElement>(null);
  const messagesEndRef = useRef<HTMLDivElement>(null);
  const voiceEndRef = useRef<HTMLDivElement>(null);

  // Refs for WebSocket & Web Audio lifecycle to avoid stale closures
  const wsRef = useRef<WebSocket | null>(null);
  const inputCtxRef = useRef<AudioContext | null>(null);
  const outputCtxRef = useRef<AudioContext | null>(null);
  const mediaStreamRef = useRef<MediaStream | null>(null);
  const processorRef = useRef<ScriptProcessorNode | null>(null);
  const nextStartTimeRef = useRef<number>(0);
  const activeSourcesRef = useRef<Set<AudioBufferSourceNode>>(new Set());
  const isMutedRef = useRef<boolean>(false);

  useEffect(() => {
    if (open) {
      setChannel(initialChannel);
    }
  }, [open, initialChannel]);

  useEffect(() => {
    isMutedRef.current = isMuted;
  }, [isMuted]);

  const stopQueuedOutputAudio = useCallback(() => {
    for (const source of activeSourcesRef.current) {
      try {
        source.stop();
      } catch {
        // Ignore already-stopped nodes
      }
    }
    activeSourcesRef.current.clear();
    nextStartTimeRef.current = 0;
  }, []);

  const stopVoiceSession = useCallback(() => {
    if (processorRef.current) {
      try {
        processorRef.current.disconnect();
      } catch {
        // Ignore disconnect errors
      }
      processorRef.current.onaudioprocess = null;
      processorRef.current = null;
    }

    if (mediaStreamRef.current) {
      for (const track of mediaStreamRef.current.getTracks()) {
        track.stop();
      }
      mediaStreamRef.current = null;
    }

    if (wsRef.current) {
      const ws = wsRef.current;
      wsRef.current = null;
      if (ws.readyState === WebSocket.OPEN || ws.readyState === WebSocket.CONNECTING) {
        ws.close();
      }
    }

    stopQueuedOutputAudio();

    if (inputCtxRef.current) {
      void inputCtxRef.current.close().catch(() => {});
      inputCtxRef.current = null;
    }

    if (outputCtxRef.current) {
      void outputCtxRef.current.close().catch(() => {});
      outputCtxRef.current = null;
    }

    setIsMuted(false);
    setVoiceState('idle');
  }, [stopQueuedOutputAudio]);

  useEffect(() => {
    if (!open) {
      stopVoiceSession();
      return;
    }
    const focusTimer = setTimeout(() => {
      if (channel === 'chat') {
        inputRef.current?.focus();
      }
    }, 120);

    function handleKeyDown(e: KeyboardEvent) {
      if (e.key === 'Escape') {
        onClose();
      }
    }
    window.addEventListener('keydown', handleKeyDown);
    return () => {
      clearTimeout(focusTimer);
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [open, channel, onClose, stopVoiceSession]);

  useEffect(() => {
    return () => {
      stopVoiceSession();
    };
  }, [stopVoiceSession]);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, isSending]);

  useEffect(() => {
    voiceEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [voiceTranscripts]);

  const appendVoiceTranscript = useCallback(
    (speaker: 'user' | 'assistant', chunkText: string) => {
      const cleaned = chunkText.trim();
      if (!cleaned) return;
      setVoiceTranscripts((prev) => {
        const last = prev[prev.length - 1];
        if (last && last.speaker === speaker) {
          const updated = [...prev];
          const needsSpace =
            !last.text.endsWith(' ') && !cleaned.startsWith(' ');
          updated[updated.length - 1] = {
            ...last,
            text: `${last.text}${needsSpace ? ' ' : ''}${cleaned}`,
          };
          return updated;
        }
        return [
          ...prev,
          { id: `vt-${Date.now()}-${Math.random()}`, speaker, text: cleaned },
        ];
      });
    },
    []
  );

  async function startVoiceSession() {
    if (voiceState === 'connecting' || voiceState === 'live') return;
    setVoiceError(null);
    setVoiceState('connecting');

    try {
      if (!navigator.mediaDevices?.getUserMedia) {
        throw new Error(
          'Microphone capture is not supported in this browser context.'
        );
      }

      const stream = await navigator.mediaDevices.getUserMedia({
        audio: {
          channelCount: 1,
          echoCancellation: true,
          noiseSuppression: true,
        },
      });
      mediaStreamRef.current = stream;

      const inputCtx = new AudioContext({ sampleRate: 16000 });
      const outputCtx = new AudioContext({ sampleRate: 24000 });
      inputCtxRef.current = inputCtx;
      outputCtxRef.current = outputCtx;

      if (inputCtx.state === 'suspended') await inputCtx.resume();
      if (outputCtx.state === 'suspended') await outputCtx.resume();

      const wsProtocol =
        window.location.protocol === 'https:' ? 'wss:' : 'ws:';
      const ws = new WebSocket(`${wsProtocol}//${window.location.host}/api/live/voice`);
      wsRef.current = ws;

      ws.onopen = () => {
        ws.send(
          JSON.stringify({
            type: 'start',
            context: {
              city: profile.city,
              neighborhood: profile.neighborhood,
              aqiEstimate: localBriefing.aqiEstimate,
              aqiCategory: localBriefing.aqiCategory,
              pm25EstimateUg: localBriefing.pm25EstimateUg,
              sensitivity: profile.sensitivity,
              adoptedSummary,
            },
          })
        );
      };

      ws.onmessage = (event) => {
        try {
          const msg = JSON.parse(event.data as string) as {
            type?: string;
            data?: string;
            text?: string;
            error?: string;
          };

          if (msg.type === 'ready') {
            setVoiceState('live');
            const source = inputCtx.createMediaStreamSource(stream);
            const processor = inputCtx.createScriptProcessor(4096, 1, 1);
            processorRef.current = processor;

            processor.onaudioprocess = (audioEvent) => {
              if (
                isMutedRef.current ||
                !wsRef.current ||
                wsRef.current.readyState !== WebSocket.OPEN
              ) {
                return;
              }
              const rawChannel = audioEvent.inputBuffer.getChannelData(0);
              const pcm16k = downsampleFloat32(
                rawChannel,
                inputCtx.sampleRate,
                16000
              );
              const base64Audio = encodeFloat32ToPcm16Base64(pcm16k);
              wsRef.current.send(
                JSON.stringify({ type: 'audio', data: base64Audio })
              );
            };

            source.connect(processor);
            processor.connect(inputCtx.destination);
            return;
          }

          if (msg.type === 'audio' && msg.data && outputCtxRef.current) {
            const ctx = outputCtxRef.current;
            const audioBuffer = createAudioBufferFromPcm16Base64(
              ctx,
              msg.data,
              24000
            );
            const sourceNode = ctx.createBufferSource();
            sourceNode.buffer = audioBuffer;
            sourceNode.connect(ctx.destination);

            const startTime = Math.max(
              ctx.currentTime,
              nextStartTimeRef.current
            );
            sourceNode.start(startTime);
            nextStartTimeRef.current = startTime + audioBuffer.duration;
            activeSourcesRef.current.add(sourceNode);
            sourceNode.onended = () => {
              activeSourcesRef.current.delete(sourceNode);
            };
            return;
          }

          if (msg.type === 'interrupted') {
            stopQueuedOutputAudio();
            return;
          }

          if (msg.type === 'inputTranscript' && msg.text) {
            appendVoiceTranscript('user', msg.text);
            return;
          }

          if (msg.type === 'outputTranscript' && msg.text) {
            appendVoiceTranscript('assistant', msg.text);
            return;
          }

          if (msg.type === 'error') {
            setVoiceError(
              msg.error || 'Live voice session encountered an error.'
            );
            stopVoiceSession();
            setVoiceState('error');
            return;
          }

          if (msg.type === 'closed') {
            stopVoiceSession();
          }
        } catch {
          // Ignore malformed frame
        }
      };

      ws.onerror = () => {
        setVoiceError(
          'Unable to connect to the live voice service. Please retry.'
        );
        stopVoiceSession();
        setVoiceState('error');
      };

      ws.onclose = () => {
        if (wsRef.current) {
          stopVoiceSession();
        }
      };
    } catch (err) {
      const msg =
        err instanceof Error
          ? err.message
          : 'Could not access microphone for live voice conversation.';
      setVoiceError(msg);
      stopVoiceSession();
      setVoiceState('error');
    }
  }

  async function submitQuestion(questionText: string) {
    const trimmed = questionText.trim();
    if (!trimmed || isSending) return;

    const userMsg: ChatMessage = {
      id: `user-${Date.now()}`,
      role: 'user',
      text: trimmed,
    };

    const nextHistory = messages.map((m) => ({ role: m.role, text: m.text }));
    setMessages((prev) => [...prev, userMsg]);
    setInput('');
    setError(null);
    setIsSending(true);

    try {
      const response = await fetch('/api/assistant/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          message: trimmed,
          history: nextHistory,
          profile,
          adoptedSummary,
          mode: chatMode,
        }),
      });

      const data = await response.json();
      if (!response.ok) {
        throw new Error(data.error || 'Failed to get an answer from FreshAir.');
      }

      setMessages((prev) => [...prev, data.message as ChatMessage]);
    } catch (err) {
      const msg =
        err instanceof Error
          ? err.message
          : 'Unable to reach FreshAir assistant.';
      setError(msg);
    } finally {
      setIsSending(false);
    }
  }

  const activeModeMeta =
    CHAT_MODE_OPTIONS.find((m) => m.id === chatMode) ?? CHAT_MODE_OPTIONS[1];

  return (
    <AnimatePresence>
      {open && (
        <div
          className="fixed inset-0 z-50 flex justify-end"
          role="dialog"
          aria-modal="true"
          aria-labelledby="freshair-drawer-title"
        >
          {/* Backdrop */}
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.18 }}
            onClick={onClose}
            className="fixed inset-0 bg-slate-950/35"
          />

          {/* Slide-over panel */}
          <motion.div
            initial={{ x: '100%' }}
            animate={{ x: 0 }}
            exit={{ x: '100%' }}
            transition={{ duration: 0.22, ease: [0.16, 1, 0.3, 1] }}
            className="relative z-10 w-full max-w-xl bg-white border-l border-slate-200 h-full flex flex-col shadow-xl"
          >
            {/* Header + Channel Switcher */}
            <div className="px-6 py-4 border-b border-slate-200 space-y-3">
              <div className="flex items-center justify-between gap-4">
                <div>
                  <h2
                    id="freshair-drawer-title"
                    className="font-display text-lg font-bold text-slate-900"
                  >
                    Ask FreshAir
                  </h2>
                  <p className="text-xs text-slate-500 mt-0.5">
                    {profile.city}
                    {profile.neighborhood ? `, ${profile.neighborhood}` : ''} ·{' '}
                    AQI{' '}
                    <span className="font-mono tabular-nums">
                      {localBriefing.aqiEstimate}
                    </span>{' '}
                    · {adoptedSummary.length} active habits
                  </p>
                </div>
                <button
                  type="button"
                  onClick={onClose}
                  aria-label="Close FreshAir assistant"
                  className="p-2 text-slate-500 hover:text-slate-900 hover:bg-slate-100 rounded-lg transition-colors cursor-pointer"
                >
                  <X className="w-5 h-5" aria-hidden="true" />
                </button>
              </div>

              <div
                role="tablist"
                aria-label="Assistant mode"
                className="grid grid-cols-2 gap-1 p-1 bg-slate-100 border border-slate-200 rounded-lg"
              >
                <button
                  type="button"
                  role="tab"
                  aria-selected={channel === 'chat'}
                  onClick={() => {
                    stopVoiceSession();
                    setChannel('chat');
                  }}
                  className={`inline-flex items-center justify-center gap-1.5 py-1.5 px-3 text-xs font-medium rounded-md transition-colors cursor-pointer ${
                    channel === 'chat'
                      ? 'bg-white text-slate-900 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  <MessageSquare className="w-3.5 h-3.5 text-teal-700" aria-hidden="true" />
                  <span>Gemini Chat</span>
                </button>

                <button
                  type="button"
                  role="tab"
                  aria-selected={channel === 'voice'}
                  onClick={() => setChannel('voice')}
                  className={`inline-flex items-center justify-center gap-1.5 py-1.5 px-3 text-xs font-medium rounded-md transition-colors cursor-pointer ${
                    channel === 'voice'
                      ? 'bg-white text-slate-900 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  <AudioLines className="w-3.5 h-3.5 text-teal-700" aria-hidden="true" />
                  <span>Live Voice (3.8)</span>
                </button>
              </div>
            </div>

            {channel === 'chat' ? (
              <>
                {/* Advisor Role & Model Selector */}
                <div className="px-6 py-3 border-b border-slate-100 bg-slate-50/70 space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[11px] font-medium text-slate-600">
                      Role: <strong className="text-slate-900">{activeModeMeta.roleTitle}</strong>{' '}
                      · <span className="font-mono text-teal-800">{activeModeMeta.modelBadge}</span>
                    </span>
                    {messages.length > 0 && (
                      <button
                        type="button"
                        onClick={() => {
                          setMessages([]);
                          setError(null);
                        }}
                        className="inline-flex items-center gap-1 text-[11px] font-medium text-slate-500 hover:text-slate-900 cursor-pointer"
                      >
                        <Trash2 className="w-3 h-3" aria-hidden="true" />
                        <span>Clear</span>
                      </button>
                    )}
                  </div>

                  <div
                    role="group"
                    aria-label="Chatbot reasoning mode"
                    className="grid grid-cols-4 gap-1.5"
                  >
                    {CHAT_MODE_OPTIONS.map((opt) => {
                      const selected = chatMode === opt.id;
                      return (
                        <button
                          key={opt.id}
                          type="button"
                          onClick={() => setChatMode(opt.id)}
                          className={`px-2 py-1.5 text-xs font-medium rounded-lg border transition-colors cursor-pointer ${
                            selected
                              ? 'bg-teal-700 text-white border-teal-700'
                              : 'bg-white text-slate-700 border-slate-200 hover:border-slate-300'
                          }`}
                        >
                          {opt.label}
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Scrollable Multi-Turn Thread */}
                <div className="flex-1 overflow-y-auto p-6 space-y-4">
                  {messages.length === 0 ? (
                    <div className="space-y-4">
                      <p className="text-sm text-slate-600 leading-relaxed">
                        Ask multi-turn questions about winter smog exposure, school commutes, indoor HEPA sizing, or community clean-air actions. Your conversation history stays active across follow-ups.
                      </p>
                      <div className="space-y-2">
                        <div className="text-xs font-medium text-slate-500">
                          Quick questions for your household
                        </div>
                        <div className="grid grid-cols-1 gap-2">
                          {STARTER_QUESTIONS.map((q) => (
                            <button
                              key={q}
                              type="button"
                              disabled={isSending}
                              onClick={() => submitQuestion(q)}
                              className="text-left px-3.5 py-2.5 text-xs font-medium text-slate-700 bg-slate-50 hover:bg-slate-100 border border-slate-200 rounded-lg transition-colors cursor-pointer disabled:opacity-50"
                            >
                              {q}
                            </button>
                          ))}
                        </div>
                      </div>
                    </div>
                  ) : (
                    messages.map((msg) => {
                      const safeSources = (msg.sources ?? []).filter((src) =>
                        isSafeHttpUrl(src.uri)
                      );
                      return (
                        <div
                          key={msg.id}
                          className={`p-4 rounded-xl border ${
                            msg.role === 'user'
                              ? 'bg-slate-50 border-slate-200 ml-8'
                              : 'bg-white border-slate-200 mr-4'
                          }`}
                        >
                          <div className="flex items-center justify-between gap-2 text-xs font-medium text-slate-500 mb-1">
                            <span>
                              {msg.role === 'user'
                                ? 'Your Household'
                                : 'FreshAir Advisor'}
                            </span>
                            {msg.modelUsed && (
                              <span className="font-mono text-[11px] text-slate-400">
                                {msg.modelUsed}
                              </span>
                            )}
                          </div>
                          <div className="text-sm text-slate-800 leading-relaxed whitespace-pre-wrap">
                            {msg.text}
                          </div>

                          {safeSources.length > 0 && (
                            <div className="mt-3 pt-2.5 border-t border-slate-100">
                              <div className="text-xs font-medium text-slate-500 mb-1">
                                Sources
                              </div>
                              <div className="flex flex-wrap gap-x-4 gap-y-1">
                                {safeSources.map((src) => (
                                  <a
                                    key={src.uri}
                                    href={src.uri}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    className="inline-flex items-center gap-1 text-xs text-teal-700 hover:underline"
                                  >
                                    <span>{src.title}</span>
                                    <ExternalLink className="w-3 h-3" aria-hidden="true" />
                                  </a>
                                ))}
                              </div>
                            </div>
                          )}

                          {msg.suggestedFollowUps &&
                            msg.suggestedFollowUps.length > 0 && (
                              <div className="mt-3 pt-2.5 border-t border-slate-100 flex flex-wrap gap-1.5">
                                {msg.suggestedFollowUps.map((followUp) => (
                                  <button
                                    key={followUp}
                                    type="button"
                                    disabled={isSending}
                                    onClick={() => submitQuestion(followUp)}
                                    className="px-2.5 py-1 text-xs font-medium text-teal-800 bg-teal-50 hover:bg-teal-100 border border-teal-200 rounded-md transition-colors cursor-pointer"
                                  >
                                    {followUp}
                                  </button>
                                ))}
                              </div>
                            )}
                        </div>
                      );
                    })
                  )}

                  {isSending && (
                    <div className="p-4 rounded-xl border border-slate-200 bg-white mr-4 flex items-center gap-2 text-xs text-slate-600">
                      <Loader2 className="w-4 h-4 animate-spin text-teal-700" aria-hidden="true" />
                      <span>
                        Consulting {activeModeMeta.roleTitle} ({activeModeMeta.modelBadge})...
                      </span>
                    </div>
                  )}

                  {error && (
                    <div
                      role="alert"
                      className="p-3 text-xs text-rose-800 bg-rose-50 border border-rose-200 rounded-lg"
                    >
                      {error}
                    </div>
                  )}
                  <div ref={messagesEndRef} />
                </div>

                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    submitQuestion(input);
                  }}
                  className="p-4 border-t border-slate-200 bg-slate-50 flex items-center gap-2.5"
                >
                  <label htmlFor="drawer-assistant-input" className="sr-only">
                    Ask FreshAir a question
                  </label>
                  <input
                    ref={inputRef}
                    id="drawer-assistant-input"
                    type="text"
                    value={input}
                    onChange={(e) => setInput(e.target.value)}
                    placeholder="Ask about outdoor play, HEPA sizing, or venting..."
                    className="flex-1 h-10 px-3.5 text-sm text-slate-900 bg-white border border-slate-300 rounded-lg focus:outline-none focus:border-teal-700 focus:ring-1 focus:ring-teal-700"
                  />
                  <button
                    type="submit"
                    disabled={isSending || !input.trim()}
                    className="inline-flex items-center justify-center gap-1.5 px-4 h-10 text-xs font-medium text-white bg-teal-700 hover:bg-teal-800 disabled:bg-slate-300 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    <Send className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>Send</span>
                  </button>
                </form>
              </>
            ) : (
              /* Real-Time Voice Conversation Panel (gemini-3.8-live) */
              <div className="flex-1 flex flex-col overflow-hidden">
                <div className="p-5 border-b border-slate-200 bg-slate-50 space-y-4">
                  <div className="flex items-center justify-between gap-3">
                    <div>
                      <div className="text-sm font-semibold text-slate-900">
                        Real-Time Voice Advisor
                      </div>
                      <div className="text-xs text-slate-500 mt-0.5">
                        Model: <span className="font-mono text-teal-800">gemini-3.8-live</span> · 16kHz in / 24kHz audio out
                      </div>
                    </div>
                    <span
                      className={`text-xs font-medium px-2.5 py-1 rounded-md border ${
                        voiceState === 'live'
                          ? isMuted
                            ? 'bg-amber-50 text-amber-800 border-amber-200'
                            : 'bg-teal-50 text-teal-800 border-teal-200'
                          : voiceState === 'connecting'
                            ? 'bg-slate-100 text-slate-700 border-slate-200'
                            : voiceState === 'error'
                              ? 'bg-rose-50 text-rose-800 border-rose-200'
                              : 'bg-white text-slate-600 border-slate-200'
                      }`}
                    >
                      {voiceState === 'live'
                        ? isMuted
                          ? 'Mic Muted'
                          : 'Live · Listening'
                        : voiceState === 'connecting'
                          ? 'Connecting...'
                          : voiceState === 'error'
                            ? 'Disconnected'
                            : 'Ready'}
                    </span>
                  </div>

                  <div className="flex flex-wrap items-center gap-2.5">
                    {voiceState === 'idle' || voiceState === 'error' ? (
                      <button
                        type="button"
                        onClick={() => void startVoiceSession()}
                        className="inline-flex items-center gap-2 px-4 py-2.5 text-xs font-medium text-white bg-teal-700 hover:bg-teal-800 rounded-lg transition-colors cursor-pointer"
                      >
                        <Mic className="w-4 h-4" aria-hidden="true" />
                        <span>Start Live Voice Call</span>
                      </button>
                    ) : voiceState === 'connecting' ? (
                      <button
                        type="button"
                        disabled
                        className="inline-flex items-center gap-2 px-4 py-2.5 text-xs font-medium text-white bg-slate-600 rounded-lg"
                      >
                        <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
                        <span>Starting Live Session...</span>
                      </button>
                    ) : (
                      <>
                        <button
                          type="button"
                          onClick={() => setIsMuted((prev) => !prev)}
                          className={`inline-flex items-center gap-2 px-3.5 py-2 text-xs font-medium border rounded-lg transition-colors cursor-pointer ${
                            isMuted
                              ? 'bg-amber-50 text-amber-900 border-amber-300 hover:bg-amber-100'
                              : 'bg-white text-slate-700 border-slate-300 hover:bg-slate-100'
                          }`}
                        >
                          {isMuted ? (
                            <>
                              <MicOff className="w-3.5 h-3.5" aria-hidden="true" />
                              <span>Unmute Mic</span>
                            </>
                          ) : (
                            <>
                              <Mic className="w-3.5 h-3.5 text-teal-700" aria-hidden="true" />
                              <span>Mute Mic</span>
                            </>
                          )}
                        </button>

                        <button
                          type="button"
                          onClick={stopVoiceSession}
                          className="inline-flex items-center gap-2 px-3.5 py-2 text-xs font-medium text-white bg-rose-700 hover:bg-rose-800 rounded-lg transition-colors cursor-pointer"
                        >
                          <PhoneOff className="w-3.5 h-3.5" aria-hidden="true" />
                          <span>End Voice Call</span>
                        </button>
                      </>
                    )}

                    {voiceTranscripts.length > 0 && (
                      <button
                        type="button"
                        onClick={() => setVoiceTranscripts([])}
                        className="ml-auto inline-flex items-center gap-1 text-xs text-slate-500 hover:text-slate-900 cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                        <span>Clear transcript</span>
                      </button>
                    )}
                  </div>

                  {voiceError && (
                    <div
                      role="alert"
                      className="p-3 text-xs text-rose-800 bg-rose-50 border border-rose-200 rounded-lg"
                    >
                      {voiceError}
                    </div>
                  )}
                </div>

                {/* Live Voice Transcript Thread */}
                <div className="flex-1 overflow-y-auto p-6 space-y-3">
                  {voiceTranscripts.length === 0 ? (
                    <div className="bg-slate-50 border border-slate-200 rounded-xl p-5 space-y-2 text-xs text-slate-600 leading-relaxed">
                      <div className="font-semibold text-slate-900 text-sm">
                        Speak naturally with FreshAir
                      </div>
                      <p>
                        Start a live voice conversation to ask hands-free questions while cooking, commuting, or checking morning air quality in {profile.city}. You can interrupt at any time just by speaking.
                      </p>
                      <p className="text-slate-500">
                        Try asking: &ldquo;Should we open the balcony windows right now, or run our purifier on medium?&rdquo;
                      </p>
                    </div>
                  ) : (
                    voiceTranscripts.map((item) => (
                      <div
                        key={item.id}
                        className={`p-3.5 rounded-xl border text-sm leading-relaxed ${
                          item.speaker === 'user'
                            ? 'bg-slate-50 border-slate-200 ml-8 text-slate-900'
                            : 'bg-white border-teal-200 mr-4 text-slate-800'
                        }`}
                      >
                        <div className="text-[11px] font-medium text-slate-500 mb-1">
                          {item.speaker === 'user'
                            ? 'You (Voice)'
                            : 'FreshAir Live Voice'}
                        </div>
                        <div>{item.text}</div>
                      </div>
                    ))
                  )}
                  <div ref={voiceEndRef} />
                </div>
              </div>
            )}
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
}
