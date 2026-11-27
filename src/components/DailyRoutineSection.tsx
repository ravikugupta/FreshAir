import { useState } from 'react';
import { Check, Plus } from 'lucide-react';
import type { RoutineStep } from '../types/airQuality.ts';
import { getCityImagery } from '../utils/cityImagery.ts';
import { ResilientImage } from './ResilientImage.tsx';

interface DailyRoutineSectionProps {
  city: string;
  routine: RoutineStep[];
  adoptedIds: Set<string>;
  onToggleAdopt: (id: string) => void;
  isGenerating: boolean;
}

type PeriodFilter = 'All Day' | 'Morning' | 'Midday' | 'Evening';
const PERIODS: PeriodFilter[] = ['All Day', 'Morning', 'Midday', 'Evening'];

export function DailyRoutineSection({
  city,
  routine,
  adoptedIds,
  onToggleAdopt,
  isGenerating,
}: DailyRoutineSectionProps) {
  const [filter, setFilter] = useState<PeriodFilter>('All Day');
  const imagery = getCityImagery(city);

  const visibleSteps =
    filter === 'All Day'
      ? routine
      : routine.filter((step) => step.period === filter);

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
      <div className="lg:col-span-4 space-y-4">
        <div>
          <h2 className="font-display text-xl font-bold tracking-tight text-slate-900">
            Low-Emission Daily Routine
          </h2>
          <p className="text-sm text-slate-600 leading-relaxed mt-1.5">
            Aligning school runs, appliance use, and brief midday ventilation with {city}’s dispersion cycle cuts inhaled PM2.5 and street-level emissions.
          </p>
        </div>

        <div className="rounded-xl overflow-hidden border border-slate-200 bg-slate-100 aspect-[4/3]">
          <ResilientImage
            src={imagery.commuteSrc}
            alt={imagery.commuteAlt}
            fallbackTitle={`${city} Low-Emission Commute`}
            className="w-full h-full object-cover"
          />
        </div>

        <div
          role="group"
          aria-label="Filter routine by time of day"
          className="inline-flex items-center gap-1 p-1 bg-slate-100 border border-slate-200 rounded-lg"
        >
          {PERIODS.map((period) => (
            <button
              key={period}
              type="button"
              onClick={() => setFilter(period)}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                filter === period
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {period}
            </button>
          ))}
        </div>
      </div>

      <div className="lg:col-span-8 space-y-3.5">
        {isGenerating ? (
          Array.from({ length: 4 }).map((_, i) => (
            <div
              key={i}
              className="bg-white border border-slate-200 rounded-xl p-5 animate-pulse"
            >
              <div className="h-4 w-40 bg-slate-200 rounded mb-2" />
              <div className="h-12 w-full bg-slate-100 rounded" />
            </div>
          ))
        ) : visibleSteps.length === 0 ? (
          <div className="bg-white border border-slate-200 rounded-xl p-8 text-center">
            <p className="text-sm text-slate-600">
              No routine items match the {filter} filter.
            </p>
            <button
              type="button"
              onClick={() => setFilter('All Day')}
              className="mt-3 px-4 py-2 text-xs font-medium text-teal-700 border border-teal-200 rounded-lg hover:bg-teal-50 cursor-pointer"
            >
              Show All Day
            </button>
          </div>
        ) : (
          visibleSteps.map((step) => {
            const adopted = adoptedIds.has(step.id);
            return (
              <article
                key={step.id}
                className={`bg-white border rounded-xl p-4 sm:p-5 transition-colors ${
                  adopted ? 'border-teal-600' : 'border-slate-200'
                }`}
              >
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500">
                      <span className="font-mono font-medium text-slate-800 tabular-nums">
                        {step.timeWindow}
                      </span>
                      <span aria-hidden="true">·</span>
                      <span>{step.period}</span>
                      <span aria-hidden="true">·</span>
                      <span className="font-mono text-teal-800 font-medium tabular-nums">
                        -{step.exposureReductionPct}% peak exposure
                      </span>
                    </div>
                    <h3 className="font-display text-base font-semibold text-slate-900 mt-0.5">
                      {step.title}
                    </h3>
                  </div>

                  <button
                    type="button"
                    onClick={() => onToggleAdopt(step.id)}
                    aria-pressed={adopted}
                    className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-medium rounded-lg border transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                      adopted
                        ? 'bg-teal-700 text-white border-teal-700 hover:bg-teal-800'
                        : 'bg-white text-slate-700 border-slate-300 hover:bg-slate-50'
                    }`}
                  >
                    {adopted ? (
                      <>
                        <Check className="w-3.5 h-3.5" aria-hidden="true" />
                        <span>Adopted</span>
                      </>
                    ) : (
                      <>
                        <Plus className="w-3.5 h-3.5" aria-hidden="true" />
                        <span>Adopt</span>
                      </>
                    )}
                  </button>
                </div>

                <p className="text-sm text-slate-700 leading-relaxed mt-2">
                  {step.action}
                </p>

                <div className="mt-3 pt-3 border-t border-slate-100 grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                  <div>
                    <span className="font-medium text-slate-500">
                      Low-Emission Habit:{' '}
                    </span>
                    <span className="text-slate-900 font-medium">
                      {step.lowEmissionHabit}
                    </span>
                  </div>
                  <div>
                    <span className="font-medium text-slate-500">
                      Direct Impact:{' '}
                    </span>
                    <span className="text-slate-700">{step.whyItMatters}</span>
                  </div>
                </div>
              </article>
            );
          })
        )}
      </div>
    </div>
  );
}
