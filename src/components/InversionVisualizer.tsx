import { useState } from 'react';
import { motion } from 'motion/react';
import type { LocalBriefing } from '../types/airQuality.ts';

interface InversionVisualizerProps {
  briefing: LocalBriefing;
  projectedIndoorUg: number;
  unmitigatedIndoorUg: number;
}

type TimePhase = 'morning' | 'midday' | 'evening';

const PHASE_CONFIG: Record<
  TimePhase,
  {
    label: string;
    time: string;
    outdoorMultiplier: number;
    indoorMultiplier: number;
    activeHourIndex: number;
    summary: string;
  }
> = {
  morning: {
    label: 'Morning Peak',
    time: '07:30',
    outdoorMultiplier: 1.18,
    indoorMultiplier: 1.04,
    activeHourIndex: 1,
    summary:
      'Shallow morning air traps rush-hour exhaust close to street level. Keep windows closed, run indoor filtration, and avoid main-road commutes.',
  },
  midday: {
    label: 'Midday Mixing',
    time: '14:00',
    outdoorMultiplier: 0.64,
    indoorMultiplier: 0.88,
    activeHourIndex: 4,
    summary:
      'Daytime warming lifts the inversion lid and disperses surface haze. Best window for brief cross-ventilation and essential outdoor errands.',
  },
  evening: {
    label: 'Evening Cap',
    time: '19:30',
    outdoorMultiplier: 1.08,
    indoorMultiplier: 1.02,
    activeHourIndex: 7,
    summary:
      'Cooling air locks evening traffic and cooking plumes near ground level. Use kitchen exhaust hoods and switch bedroom purifiers to night mode.',
  },
};

const HOURLY_SLOTS = [
  { label: '06:00', outdoorFactor: 1.05, indoorFactor: 0.98, isWindow: false },
  { label: '08:00', outdoorFactor: 1.22, indoorFactor: 1.05, isWindow: false },
  { label: '10:00', outdoorFactor: 0.96, indoorFactor: 0.96, isWindow: false },
  { label: '12:00', outdoorFactor: 0.72, indoorFactor: 0.9, isWindow: true },
  { label: '14:00', outdoorFactor: 0.62, indoorFactor: 0.86, isWindow: true },
  { label: '16:00', outdoorFactor: 0.74, indoorFactor: 0.9, isWindow: true },
  { label: '18:00', outdoorFactor: 1.04, indoorFactor: 1.0, isWindow: false },
  { label: '20:00', outdoorFactor: 1.16, indoorFactor: 1.04, isWindow: false },
  { label: '22:00', outdoorFactor: 1.02, indoorFactor: 0.96, isWindow: false },
];

export function InversionVisualizer({
  briefing,
  projectedIndoorUg,
  unmitigatedIndoorUg,
}: InversionVisualizerProps) {
  const [phase, setPhase] = useState<TimePhase>('morning');
  const active = PHASE_CONFIG[phase];

  const outdoorPhaseUg = Math.round(
    briefing.pm25EstimateUg * active.outdoorMultiplier
  );
  const indoorPhaseUg = Math.max(
    4,
    Math.round(projectedIndoorUg * active.indoorMultiplier)
  );
  const reductionPct = Math.max(
    0,
    Math.round(((outdoorPhaseUg - indoorPhaseUg) / Math.max(1, outdoorPhaseUg)) * 100)
  );

  const maxScaleUg = Math.max(
    90,
    Math.round(briefing.pm25EstimateUg * 1.3)
  );
  const whoLineBottomPct = Math.min(90, Math.round((15 / maxScaleUg) * 100));

  return (
    <div className="bg-white border border-slate-200 rounded-xl p-5 sm:p-6 flex flex-col justify-between h-full">
      <div>
        {/* Header + Segmented Time-of-Day Selector */}
        <div className="flex flex-wrap items-start justify-between gap-3 mb-5">
          <div>
            <h2 className="font-display text-lg font-semibold text-slate-900">
              Daily Smog Curve &amp; Protected Indoor Window
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Compare street-level PM2.5 cycles against your active indoor protection across the day.
            </p>
          </div>

          <div
            role="group"
            aria-label="Time of day air comparison"
            className="inline-flex items-center gap-1 p-1 bg-slate-100 border border-slate-200 rounded-lg"
          >
            {(Object.keys(PHASE_CONFIG) as TimePhase[]).map((key) => {
              const selected = phase === key;
              return (
                <button
                  key={key}
                  type="button"
                  onClick={() => setPhase(key)}
                  className={`relative px-2.5 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    selected
                      ? 'text-slate-900'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {selected && (
                    <motion.span
                      layoutId="freshair-phase-pill"
                      transition={{ duration: 0.18, ease: [0.16, 1, 0.3, 1] }}
                      className="absolute inset-0 bg-white rounded-md shadow-xs"
                    />
                  )}
                  <span className="relative z-10">{PHASE_CONFIG[key].label}</span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Clean Diurnal Bar Comparison Chart */}
        <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-4 sm:p-5">
          <div className="flex flex-wrap items-center justify-between gap-3 text-xs mb-4">
            <div className="flex items-center gap-4">
              <span className="inline-flex items-center gap-1.5 text-slate-700 font-medium">
                <span className="w-2.5 h-2.5 rounded-xs bg-amber-500" aria-hidden="true" />
                Outdoor street PM2.5
              </span>
              <span className="inline-flex items-center gap-1.5 text-slate-700 font-medium">
                <span className="w-2.5 h-2.5 rounded-xs bg-teal-700" aria-hidden="true" />
                Protected indoor PM2.5
              </span>
            </div>
            <span className="font-mono text-slate-500 tabular-nums">
              WHO 24h limit: 15 µg/m³
            </span>
          </div>

          <div className="relative h-40 flex items-end gap-2 sm:gap-3 pt-4">
            {/* WHO 15 µg/m³ Reference Line */}
            <div
              className="absolute inset-x-0 border-t border-dashed border-slate-400 pointer-events-none z-10"
              style={{ bottom: `${whoLineBottomPct}%` }}
            />

            {HOURLY_SLOTS.map((slot, idx) => {
              const outUg = Math.round(briefing.pm25EstimateUg * slot.outdoorFactor);
              const inUg = Math.max(4, Math.round(projectedIndoorUg * slot.indoorFactor));
              const outScale = Math.min(1, Math.max(0.08, outUg / maxScaleUg));
              const inScale = Math.min(1, Math.max(0.06, inUg / maxScaleUg));
              const isSelectedSlot = idx === active.activeHourIndex;

              return (
                <div
                  key={slot.label}
                  className={`flex-1 h-full flex flex-col justify-end items-center rounded-lg px-1 transition-colors ${
                    isSelectedSlot
                      ? 'bg-white ring-1 ring-slate-300'
                      : slot.isWindow
                        ? 'bg-teal-50/60'
                        : ''
                  }`}
                >
                  <div className="w-full h-32 flex items-end justify-center gap-1 pb-1">
                    <motion.div
                      initial={{ scaleY: 0 }}
                      animate={{ scaleY: outScale }}
                      transition={{
                        duration: 0.32,
                        delay: idx * 0.025,
                        ease: [0.16, 1, 0.3, 1],
                      }}
                      style={{ originY: 1 }}
                      title={`Outdoor at ${slot.label}: ~${outUg} µg/m³`}
                      className={`w-2.5 sm:w-3 h-full rounded-t-sm ${
                        isSelectedSlot ? 'bg-amber-600' : 'bg-amber-400/85'
                      }`}
                    />
                    <motion.div
                      initial={{ scaleY: 0 }}
                      animate={{ scaleY: inScale }}
                      transition={{
                        duration: 0.32,
                        delay: idx * 0.025 + 0.05,
                        ease: [0.16, 1, 0.3, 1],
                      }}
                      style={{ originY: 1 }}
                      title={`Indoor at ${slot.label}: ~${inUg} µg/m³`}
                      className={`w-2.5 sm:w-3 h-full rounded-t-sm ${
                        isSelectedSlot ? 'bg-teal-800' : 'bg-teal-700/85'
                      }`}
                    />
                  </div>
                </div>
              );
            })}
          </div>

          <div className="grid grid-cols-9 gap-2 sm:gap-3 mt-2 text-center">
            {HOURLY_SLOTS.map((slot, idx) => (
              <span
                key={slot.label}
                className={`font-mono text-[11px] tabular-nums ${
                  idx === active.activeHourIndex
                    ? 'font-semibold text-slate-900'
                    : slot.isWindow
                      ? 'text-teal-800 font-medium'
                      : 'text-slate-500'
                }`}
              >
                {slot.label}
              </span>
            ))}
          </div>
        </div>
      </div>

      {/* Live Phase Readout + Mechanism Summary */}
      <div className="mt-4 pt-4 border-t border-slate-100 space-y-3">
        <div className="grid grid-cols-3 gap-3 text-xs">
          <div className="p-2.5 rounded-lg bg-slate-50 border border-slate-200/80">
            <div className="text-slate-500">Street ({active.time})</div>
            <div className="font-mono text-sm font-semibold text-slate-900 tabular-nums mt-0.5">
              ~{outdoorPhaseUg} µg/m³
            </div>
          </div>
          <div className="p-2.5 rounded-lg bg-teal-50/70 border border-teal-200/80">
            <div className="text-teal-800">Indoor ({active.time})</div>
            <div className="font-mono text-sm font-semibold text-teal-900 tabular-nums mt-0.5">
              ~{indoorPhaseUg} µg/m³
            </div>
          </div>
          <div className="p-2.5 rounded-lg bg-slate-50 border border-slate-200/80">
            <div className="text-slate-500">Exposure Shield</div>
            <div className="font-mono text-sm font-semibold text-teal-800 tabular-nums mt-0.5">
              -{reductionPct}% indoors
            </div>
          </div>
        </div>

        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs text-slate-600">
          <p className="leading-relaxed">{active.summary}</p>
          <span className="font-mono tabular-nums text-slate-500 shrink-0">
            Unfiltered home: {unmitigatedIndoorUg} µg/m³
          </span>
        </div>
      </div>
    </div>
  );
}
