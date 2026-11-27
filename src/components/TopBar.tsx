import {
  AlertTriangle,
  BellRing,
  CheckCircle2,
  Loader2,
  RotateCcw,
  ShieldAlert,
  SlidersHorizontal,
  Sparkles,
} from 'lucide-react';
import { motion } from 'motion/react';
import type { HouseholdProfile } from '../types/airQuality.ts';
import { getAqiAlertMeta, type AqiAlertLevel } from '../utils/airCalculations.ts';
import { CitySwitcher } from './CitySwitcher.tsx';

export type WorkspaceTab =
  | 'overview'
  | 'map'
  | 'routine'
  | 'indoor'
  | 'swaps'
  | 'community';

export const WORKSPACE_TABS: Array<{ id: WorkspaceTab; label: string }> = [
  { id: 'overview', label: 'Overview' },
  { id: 'map', label: 'Air Map' },
  { id: 'routine', label: 'Daily Routine' },
  { id: 'indoor', label: 'Indoor Air' },
  { id: 'swaps', label: 'Impact Swaps' },
  { id: 'community', label: 'Community' },
];

interface TopBarProps {
  activeTab: WorkspaceTab;
  profile: HouseholdProfile;
  aqiEstimate: number;
  aqiCategory: string;
  pm25EstimateUg: number;
  isGenerating: boolean;
  isSimulatedHazardous: boolean;
  onSelectTab: (tab: WorkspaceTab) => void;
  onSelectCity: (option: {
    city: string;
    neighborhood?: string;
    smogSeverity?: HouseholdProfile['smogSeverity'];
    presetProfile?: HouseholdProfile;
  }) => void;
  onEditHousehold: () => void;
  onGeneratePlan: () => void;
  onOpenAssistant: () => void;
  onSimulateHazardous: () => void;
  onResetSimulatedHazardous: () => void;
}

function getAlertIcon(level: AqiAlertLevel) {
  if (level === 'hazardous' || level === 'very-unhealthy') return ShieldAlert;
  if (level === 'unhealthy' || level === 'sensitive') return AlertTriangle;
  return CheckCircle2;
}

export function TopBar({
  activeTab,
  profile,
  aqiEstimate,
  aqiCategory,
  pm25EstimateUg,
  isGenerating,
  isSimulatedHazardous,
  onSelectTab,
  onSelectCity,
  onEditHousehold,
  onGeneratePlan,
  onOpenAssistant,
  onSimulateHazardous,
  onResetSimulatedHazardous,
}: TopBarProps) {
  const activeTabLabel =
    WORKSPACE_TABS.find((t) => t.id === activeTab)?.label ?? 'Overview';
  const alertMeta = getAqiAlertMeta(aqiEstimate);
  const AlertIcon = getAlertIcon(alertMeta.level);

  return (
    <header className="bg-white border-b border-slate-200 shrink-0">
      <div className="px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-3 sm:gap-4">
        {/* Left: Mobile Brand + Desktop Breadcrumb */}
        <div className="flex items-center gap-3 min-w-0">
          <span className="lg:hidden font-display text-lg font-bold tracking-tight text-slate-900 whitespace-nowrap">
            FreshAir
          </span>
          <div className="hidden lg:flex items-center gap-2 text-sm min-w-0">
            <span className="text-slate-400">FreshAir</span>
            <span className="text-slate-300" aria-hidden="true">/</span>
            <span className="font-medium text-slate-600 truncate">
              {profile.city}
              {profile.neighborhood ? ` · ${profile.neighborhood}` : ''}
            </span>
            <span className="text-slate-300" aria-hidden="true">/</span>
            <span className="font-semibold text-slate-900 whitespace-nowrap">
              {activeTabLabel}
            </span>
          </div>
        </div>

        {/* Right: AQI Alert Badge + Push Simulator + City Switcher + Household Setup + Refresh Plan */}
        <div className="flex items-center gap-2 shrink-0">
          <motion.button
            key={`${alertMeta.level}-${aqiEstimate}`}
            type="button"
            initial={{ opacity: 0.7, scale: 0.97 }}
            animate={{ opacity: 1, scale: 1 }}
            transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
            onClick={() => onSelectTab('overview')}
            title={`${profile.city}: AQI ${aqiEstimate} (${aqiCategory} · ${pm25EstimateUg} µg/m³ PM2.5)`}
            aria-label={`Air quality status for ${profile.city}: AQI ${aqiEstimate}, ${alertMeta.label}`}
            className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium border rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer ${alertMeta.badgeClasses}`}
          >
            <span
              className={`w-1.5 h-3.5 rounded-xs shrink-0 ${alertMeta.accentBarClass}`}
              aria-hidden="true"
            />
            <AlertIcon
              className={`w-3.5 h-3.5 shrink-0 ${alertMeta.iconClass}`}
              aria-hidden="true"
            />
            <span className="font-mono font-semibold tabular-nums">
              AQI {aqiEstimate}
            </span>
            <span className="hidden xl:inline text-current/80">
              · {alertMeta.shortLabel}
            </span>
          </motion.button>

          {isSimulatedHazardous ? (
            <button
              type="button"
              onClick={onResetSimulatedHazardous}
              title={`Restore normal AQI for ${profile.city}`}
              aria-label={`Restore normal AQI for ${profile.city}`}
              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium text-rose-800 bg-rose-50 hover:bg-rose-100 border border-rose-300 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
              <span className="hidden md:inline">Reset AQI</span>
            </button>
          ) : (
            <button
              type="button"
              disabled={isGenerating}
              onClick={onSimulateHazardous}
              title={`Simulate a Hazardous AQI push alert for ${profile.city}`}
              aria-label={`Simulate Hazardous AQI push alert for ${profile.city}`}
              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium text-slate-700 bg-white hover:bg-slate-50 disabled:opacity-60 border border-slate-300 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <BellRing className="w-3.5 h-3.5 text-rose-700" aria-hidden="true" />
              <span className="hidden md:inline">Test Alert</span>
            </button>
          )}

          <CitySwitcher
            currentCity={profile.city}
            isGenerating={isGenerating}
            onSelectCity={onSelectCity}
          />

          <button
            type="button"
            onClick={onEditHousehold}
            className="hidden sm:inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-700 bg-white hover:bg-slate-50 border border-slate-300 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <SlidersHorizontal className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Household</span>
          </button>

          <button
            type="button"
            disabled={isGenerating}
            onClick={onGeneratePlan}
            className="hidden sm:inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-white bg-slate-900 hover:bg-slate-800 disabled:bg-slate-600 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            {isGenerating ? (
              <>
                <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />
                <span>Updating...</span>
              </>
            ) : (
              <>
                <Sparkles className="w-3.5 h-3.5 text-teal-300" aria-hidden="true" />
                <span>Refresh AI Plan</span>
              </>
            )}
          </button>

          <button
            type="button"
            onClick={onOpenAssistant}
            className="lg:hidden px-3 py-2 text-xs font-medium text-white bg-teal-700 hover:bg-teal-800 rounded-lg whitespace-nowrap shrink-0 cursor-pointer"
          >
            Ask AI
          </button>
        </div>
      </div>

      {/* Mobile Tab Strip */}
      <div
        role="tablist"
        aria-label="Mobile workspace views"
        className="lg:hidden flex items-center gap-1 px-4 py-2 border-t border-slate-100 overflow-x-auto bg-slate-50"
      >
        {WORKSPACE_TABS.map((tab) => {
          const isActive = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              role="tab"
              aria-selected={isActive}
              onClick={() => onSelectTab(tab.id)}
              className={`px-3 py-1.5 text-xs font-medium rounded-md whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
                isActive
                  ? 'bg-white text-teal-800 border border-slate-200'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {tab.label}
            </button>
          );
        })}
      </div>
    </header>
  );
}
