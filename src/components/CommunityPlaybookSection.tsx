import { useState } from 'react';
import { Check, Copy } from 'lucide-react';
import type { CommunityAction } from '../types/airQuality.ts';
import { getCityImagery } from '../utils/cityImagery.ts';
import { ResilientImage } from './ResilientImage.tsx';

interface CommunityPlaybookSectionProps {
  city: string;
  actions: CommunityAction[];
  isGenerating: boolean;
}

export function CommunityPlaybookSection({
  city,
  actions,
  isGenerating,
}: CommunityPlaybookSectionProps) {
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const imagery = getCityImagery(city);

  async function handleCopyShare(action: CommunityAction) {
    try {
      await navigator.clipboard.writeText(action.shareMessage);
      setCopiedId(action.id);
      setTimeout(() => {
        setCopiedId((prev) => (prev === action.id ? null : prev));
      }, 2500);
    } catch {
      const textarea = document.createElement('textarea');
      textarea.value = action.shareMessage;
      textarea.style.position = 'fixed';
      textarea.style.opacity = '0';
      document.body.appendChild(textarea);
      textarea.select();
      document.execCommand('copy');
      document.body.removeChild(textarea);
      setCopiedId(action.id);
      setTimeout(() => {
        setCopiedId((prev) => (prev === action.id ? null : prev));
      }, 2500);
    }
  }

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
      <div className="lg:col-span-4 space-y-4">
        <div>
          <h2 className="font-display text-xl font-bold tracking-tight text-slate-900">
            Neighborhood &amp; School Playbook
          </h2>
          <p className="text-sm text-slate-600 leading-relaxed mt-1.5">
            Collective action across {city} multiplies clean-air gains—from idle-free school drop-off zones to apartment-wide purifier bulk orders.
          </p>
        </div>

        <div className="rounded-xl overflow-hidden border border-slate-200 bg-slate-100 aspect-[4/3]">
          <ResilientImage
            src={imagery.communitySrc}
            alt={imagery.communityAlt}
            fallbackTitle={`${city} Clean-Air Collective`}
            className="w-full h-full object-cover"
          />
        </div>
      </div>

      <div className="lg:col-span-8 space-y-4">
        {isGenerating ? (
          Array.from({ length: 3 }).map((_, i) => (
            <div
              key={i}
              className="bg-white border border-slate-200 rounded-xl p-5 animate-pulse"
            >
              <div className="h-5 w-60 bg-slate-200 rounded mb-3" />
              <div className="h-16 w-full bg-slate-100 rounded" />
            </div>
          ))
        ) : (
          actions.map((action) => {
            const copied = copiedId === action.id;
            return (
              <article
                key={action.id}
                className="bg-white border border-slate-200 rounded-xl p-5"
              >
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <div className="text-xs font-medium text-slate-500">
                      {action.audience}
                    </div>
                    <h3 className="font-display text-base font-semibold text-slate-900 mt-0.5">
                      {action.title}
                    </h3>
                  </div>

                  <button
                    type="button"
                    onClick={() => handleCopyShare(action)}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 bg-slate-50 hover:bg-slate-100 border border-slate-200 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    {copied ? (
                      <>
                        <Check className="w-3.5 h-3.5 text-teal-700" aria-hidden="true" />
                        <span className="text-teal-800">Copied Note</span>
                      </>
                    ) : (
                      <>
                        <Copy className="w-3.5 h-3.5" aria-hidden="true" />
                        <span>Copy Neighbor Note</span>
                      </>
                    )}
                  </button>
                </div>

                <ul className="mt-2.5 space-y-1 text-sm text-slate-700 list-disc list-inside leading-relaxed">
                  {action.actionSteps.map((step, idx) => (
                    <li key={idx}>{step}</li>
                  ))}
                </ul>

                <div className="mt-3 pt-3 border-t border-slate-100 text-xs text-slate-700">
                  <span className="font-medium text-teal-800">
                    Collective Effect:{' '}
                  </span>
                  <span>{action.collectiveImpact}</span>
                </div>
              </article>
            );
          })
        )}
      </div>
    </div>
  );
}
