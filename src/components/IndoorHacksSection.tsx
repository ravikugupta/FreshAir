import { useState } from 'react';
import { Check, Plus } from 'lucide-react';
import type { IndoorHack } from '../types/airQuality.ts';
import { getCityImagery } from '../utils/cityImagery.ts';
import { ResilientImage } from './ResilientImage.tsx';

interface IndoorHacksSectionProps {
  city: string;
  hacks: IndoorHack[];
  adoptedIds: Set<string>;
  onToggleAdopt: (id: string) => void;
  isGenerating: boolean;
}

type HackCategory = 'All' | IndoorHack['category'];
const CATEGORIES: HackCategory[] = [
  'All',
  'Filtration',
  'Sealing',
  'Source Control',
  'Ventilation',
];

export function IndoorHacksSection({
  city,
  hacks,
  adoptedIds,
  onToggleAdopt,
  isGenerating,
}: IndoorHacksSectionProps) {
  const [category, setCategory] = useState<HackCategory>('All');
  const imagery = getCityImagery(city);

  const visibleHacks =
    category === 'All'
      ? hacks
      : hacks.filter((h) => h.category === category);

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
      <div className="lg:col-span-4 space-y-4">
        <div>
          <h2 className="font-display text-xl font-bold tracking-tight text-slate-900">
            Indoor Air Quality Hacks
          </h2>
          <p className="text-sm text-slate-600 leading-relaxed mt-1.5">
            Practical, budget-conscious steps—from DIY MERV-13 box-fan purifiers to window sealing—that turn your {city} home into a clean-air buffer.
          </p>
        </div>

        <div className="rounded-xl overflow-hidden border border-slate-200 bg-slate-100 aspect-[4/3]">
          <ResilientImage
            src={imagery.indoorSrc}
            alt={imagery.indoorAlt}
            fallbackTitle={`${city} Clean Indoor Air Space`}
            className="w-full h-full object-cover"
          />
        </div>

        <div
          role="group"
          aria-label="Filter indoor air hacks by category"
          className="flex flex-wrap items-center gap-1 p-1 bg-slate-100 border border-slate-200 rounded-lg"
        >
          {CATEGORIES.map((cat) => (
            <button
              key={cat}
              type="button"
              onClick={() => setCategory(cat)}
              className={`px-2.5 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                category === cat
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {cat}
            </button>
          ))}
        </div>
      </div>

      <div className="lg:col-span-8 grid grid-cols-1 md:grid-cols-2 gap-4">
        {isGenerating ? (
          Array.from({ length: 4 }).map((_, i) => (
            <div
              key={i}
              className="bg-white border border-slate-200 rounded-xl p-5 animate-pulse"
            >
              <div className="h-4 w-32 bg-slate-200 rounded mb-3" />
              <div className="h-24 w-full bg-slate-100 rounded" />
            </div>
          ))
        ) : visibleHacks.length === 0 ? (
          <div className="md:col-span-2 bg-white border border-slate-200 rounded-xl p-8 text-center">
            <p className="text-sm text-slate-600">
              No indoor air hacks found under {category}.
            </p>
            <button
              type="button"
              onClick={() => setCategory('All')}
              className="mt-3 px-4 py-2 text-xs font-medium text-teal-700 border border-teal-200 rounded-lg hover:bg-teal-50 cursor-pointer"
            >
              View All Hacks
            </button>
          </div>
        ) : (
          visibleHacks.map((hack) => {
            const adopted = adoptedIds.has(hack.id);
            return (
              <article
                key={hack.id}
                className={`bg-white border rounded-xl p-4 sm:p-5 flex flex-col justify-between transition-colors ${
                  adopted ? 'border-teal-600' : 'border-slate-200'
                }`}
              >
                <div>
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <div className="text-xs text-slate-500 mb-1">
                        <span>{hack.category}</span>
                        <span className="mx-1.5" aria-hidden="true">·</span>
                        <span>{hack.costTier}</span>
                        <span className="mx-1.5" aria-hidden="true">·</span>
                        <span className="font-mono tabular-nums">{hack.setupTime}</span>
                      </div>
                      <h3 className="font-display text-base font-semibold text-slate-900">
                        {hack.title}
                      </h3>
                    </div>

                    <button
                      type="button"
                      onClick={() => onToggleAdopt(hack.id)}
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
                          <span>Active</span>
                        </>
                      ) : (
                        <>
                          <Plus className="w-3.5 h-3.5" aria-hidden="true" />
                          <span>Use Hack</span>
                        </>
                      )}
                    </button>
                  </div>

                  <ol className="mt-3 space-y-1.5 text-xs text-slate-700 leading-relaxed list-decimal list-inside">
                    {hack.steps.map((stepText, idx) => (
                      <li key={idx}>{stepText}</li>
                    ))}
                  </ol>
                </div>

                <div className="mt-4 pt-3 border-t border-slate-100">
                  <div className="flex items-center justify-between text-xs font-mono font-medium text-teal-800 tabular-nums mb-1">
                    <span>Drop: -{hack.indoorDropUg} µg/m³</span>
                    <span>-{hack.pm25DropPct}% indoor PM2.5</span>
                  </div>
                  <p className="text-xs text-slate-600 leading-relaxed">
                    {hack.impactExplanation}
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
