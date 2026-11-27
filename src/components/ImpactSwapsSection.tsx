import { ArrowRight, Check, Plus } from 'lucide-react';
import { motion } from 'motion/react';
import type { SustainableAlternative } from '../types/airQuality.ts';

interface ImpactSwapsSectionProps {
  alternatives: SustainableAlternative[];
  adoptedIds: Set<string>;
  onToggleAdopt: (id: string) => void;
  unmitigatedIndoorUg: number;
  projectedIndoorUg: number;
  isGenerating: boolean;
}

export function ImpactSwapsSection({
  alternatives,
  adoptedIds,
  onToggleAdopt,
  unmitigatedIndoorUg,
  projectedIndoorUg,
  isGenerating,
}: ImpactSwapsSectionProps) {
  const whoGuidelineUg = 15;
  const maxBarUg = Math.max(unmitigatedIndoorUg, 75);
  const unmitigatedScale = Math.min(1, unmitigatedIndoorUg / maxBarUg);
  const projectedScale = Math.min(1, projectedIndoorUg / maxBarUg);
  const whoMarkerPct = Math.min(100, Math.round((whoGuidelineUg / maxBarUg) * 100));

  return (
    <div className="space-y-5">
      {/* Animated Exposure Comparison Gauge */}
      <div className="bg-white border border-slate-200 rounded-xl p-5">
        <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
          <h2 className="font-display text-base font-semibold text-slate-900">
            Indoor PM2.5 Concentration vs. WHO 24-Hour Guideline (15 µg/m³)
          </h2>
          <span className="text-xs font-mono text-slate-500 tabular-nums">
            Baseline: {unmitigatedIndoorUg} µg/m³ → With active choices:{' '}
            <strong className="text-teal-800">{projectedIndoorUg} µg/m³</strong>
          </span>
        </div>

        <div className="space-y-3">
          <div>
            <div className="flex justify-between text-xs text-slate-600 mb-1">
              <span>Unfiltered Sealed Winter Home</span>
              <span className="font-mono tabular-nums font-medium text-slate-900">
                {unmitigatedIndoorUg} µg/m³
              </span>
            </div>
            <div className="relative h-3 bg-slate-100 rounded-full overflow-hidden">
              <motion.div
                initial={false}
                animate={{ scaleX: unmitigatedScale }}
                transition={{ duration: 0.35, ease: [0.16, 1, 0.3, 1] }}
                style={{ originX: 0 }}
                className="h-full w-full bg-amber-600 rounded-full"
              />
              <div
                className="absolute inset-y-0 w-0.5 bg-slate-900"
                style={{ left: `${whoMarkerPct}%` }}
                title="WHO 24-hour guideline: 15 µg/m³"
              />
            </div>
          </div>

          <div>
            <div className="flex justify-between text-xs text-slate-600 mb-1">
              <span>Projected Indoor Air With Your Committed Swaps &amp; Hacks</span>
              <span className="font-mono tabular-nums font-semibold text-teal-800">
                {projectedIndoorUg} µg/m³
              </span>
            </div>
            <div className="relative h-3 bg-slate-100 rounded-full overflow-hidden">
              <motion.div
                initial={false}
                animate={{ scaleX: projectedScale }}
                transition={{ duration: 0.35, ease: [0.16, 1, 0.3, 1] }}
                style={{ originX: 0 }}
                className="h-full w-full bg-teal-700 rounded-full"
              />
              <div
                className="absolute inset-y-0 w-0.5 bg-slate-900"
                style={{ left: `${whoMarkerPct}%` }}
                title="WHO 24-hour guideline: 15 µg/m³"
              />
            </div>
          </div>
        </div>
      </div>

      {/* Interactive Swaps Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        {isGenerating ? (
          Array.from({ length: 4 }).map((_, i) => (
            <div
              key={i}
              className="bg-white border border-slate-200 rounded-xl p-5 animate-pulse"
            >
              <div className="h-5 w-72 bg-slate-200 rounded mb-3" />
              <div className="h-14 w-full bg-slate-100 rounded" />
            </div>
          ))
        ) : (
          alternatives.map((alt) => {
            const adopted = adoptedIds.has(alt.id);
            return (
              <article
                key={alt.id}
                className={`bg-white border rounded-xl p-5 flex flex-col justify-between transition-colors ${
                  adopted ? 'border-teal-600' : 'border-slate-200'
                }`}
              >
                <div>
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <div className="text-xs text-slate-500">
                        <span>{alt.category}</span>
                        <span className="mx-1.5" aria-hidden="true">·</span>
                        <span>{alt.difficulty}</span>
                        <span className="mx-1.5" aria-hidden="true">·</span>
                        <span className="font-mono tabular-nums text-slate-700">
                          -{alt.weeklyCo2SavedKg} kg CO₂e/wk
                        </span>
                      </div>

                      <div className="mt-1.5 text-sm">
                        <div className="text-slate-500 line-through text-xs">
                          {alt.currentHabit}
                        </div>
                        <div className="font-display font-semibold text-slate-900 flex items-center gap-1.5 mt-0.5">
                          <ArrowRight
                            className="w-3.5 h-3.5 text-teal-700 shrink-0"
                            aria-hidden="true"
                          />
                          <span>{alt.alternative}</span>
                        </div>
                      </div>
                    </div>

                    <button
                      type="button"
                      onClick={() => onToggleAdopt(alt.id)}
                      aria-pressed={adopted}
                      className={`inline-flex items-center gap-1 px-3 py-1.5 text-xs font-medium rounded-lg border transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                        adopted
                          ? 'bg-teal-700 text-white border-teal-700 hover:bg-teal-800'
                          : 'bg-white text-slate-700 border-slate-300 hover:bg-slate-50'
                      }`}
                    >
                      {adopted ? (
                        <>
                          <Check className="w-3.5 h-3.5" aria-hidden="true" />
                          <span>Committed</span>
                        </>
                      ) : (
                        <>
                          <Plus className="w-3.5 h-3.5" aria-hidden="true" />
                          <span>Commit</span>
                        </>
                      )}
                    </button>
                  </div>
                </div>

                <div className="mt-4 pt-3 border-t border-slate-100 space-y-2 text-xs">
                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <div className="text-slate-500 font-medium">
                        Family Air Impact
                      </div>
                      <div className="font-mono text-teal-800 font-medium tabular-nums mt-0.5">
                        {alt.personalExposureDelta}
                      </div>
                    </div>
                    <div>
                      <div className="text-slate-500 font-medium">
                        Community Impact
                      </div>
                      <div className="font-mono text-slate-900 font-medium tabular-nums mt-0.5">
                        {alt.communityEmissionDelta}
                      </div>
                    </div>
                  </div>
                  <p className="text-slate-600 leading-relaxed pt-1">
                    {alt.directImpactExplanation}
                  </p>
                </div>
              </article>
            );
          })
        )}
      </div>
    </div>
  );
}
