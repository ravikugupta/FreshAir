import type { KeyboardEvent } from 'react';
import {
  ArrowLeftRight,
  Clock,
  LayoutDashboard,
  MapPin,
  MessageSquare,
  Mic,
  SlidersHorizontal,
  Users,
  Wind,
} from 'lucide-react';
import type { HouseholdProfile } from '../types/airQuality.ts';
import type { WorkspaceTab } from './TopBar.tsx';

const NAV_ITEMS: Array<{
  id: WorkspaceTab;
  label: string;
  Icon: typeof LayoutDashboard;
}> = [
  { id: 'overview', label: 'Overview', Icon: LayoutDashboard },
  { id: 'map', label: 'Air Map', Icon: MapPin },
  { id: 'routine', label: 'Daily Routine', Icon: Clock },
  { id: 'indoor', label: 'Indoor Air', Icon: Wind },
  { id: 'swaps', label: 'Impact Swaps', Icon: ArrowLeftRight },
  { id: 'community', label: 'Community', Icon: Users },
];

const HOUSEHOLD_LABELS: Record<HouseholdProfile['householdType'], string> = {
  'family-kids': 'Family with Kids',
  'multi-gen': 'Multi-Gen + Seniors',
  'couple-pets': 'Couple / Pets',
  'solo-apartment': 'Apartment Resident',
};

const HEATING_LABELS: Record<HouseholdProfile['heatingSource'], string> = {
  'gas-furnace': 'Gas Furnace',
  'wood-stove': 'Wood Stove',
  'electric-heatpump': 'Heat Pump',
  'district-radiator': 'Central Radiator',
};

const COOKING_LABELS: Record<HouseholdProfile['cookingFuel'], string> = {
  'gas-stove': 'Gas Stove',
  'electric-coil': 'Electric Coil',
  induction: 'Induction',
  'biomass-lpg': 'LPG / Solid Fuel',
};

interface SidebarProps {
  activeTab: WorkspaceTab;
  profile: HouseholdProfile;
  adoptedCount: number;
  onSelectTab: (tab: WorkspaceTab) => void;
  onEditHousehold: () => void;
  onOpenAssistant: () => void;
  onOpenVoice: () => void;
}

export function Sidebar({
  activeTab,
  profile,
  adoptedCount,
  onSelectTab,
  onEditHousehold,
  onOpenAssistant,
  onOpenVoice,
}: SidebarProps) {
  function handleKeyDown(e: KeyboardEvent<HTMLButtonElement>, index: number) {
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      onSelectTab(NAV_ITEMS[(index + 1) % NAV_ITEMS.length].id);
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      onSelectTab(
        NAV_ITEMS[(index - 1 + NAV_ITEMS.length) % NAV_ITEMS.length].id
      );
    }
  }

  return (
    <aside className="hidden lg:flex lg:w-64 lg:shrink-0 bg-white border-r border-slate-200 flex-col justify-between p-5">
      <div className="space-y-6">
        {/* Brand Wordmark */}
        <button
          type="button"
          onClick={() => onSelectTab('overview')}
          className="flex items-center gap-2.5 px-2 text-left cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-teal-700 rounded-md"
        >
          <svg
            width="28"
            height="28"
            viewBox="0 0 28 28"
            fill="none"
            aria-hidden="true"
            className="shrink-0"
          >
            <rect width="28" height="28" rx="8" fill="#0F766E" />
            <path
              d="M7 13.5C9.5 11.2 12 11.2 14 13.5C16 15.8 18.5 15.8 21 13.5"
              stroke="#FFFFFF"
              strokeWidth="2"
              strokeLinecap="round"
            />
            <path
              d="M7 18.5C9.5 16.5 12 16.5 14 18.5C16 20.5 18.5 20.5 21 18.5"
              stroke="#99F6E4"
              strokeWidth="2"
              strokeLinecap="round"
            />
            <circle cx="14" cy="8.5" r="2" fill="#CCFBF1" />
          </svg>
          <span className="font-display text-xl font-bold tracking-tight text-slate-900 whitespace-nowrap">
            FreshAir
          </span>
        </button>

        {/* Primary Workspace Navigation */}
        <nav aria-label="Workspace sections" role="tablist" className="space-y-1">
          {NAV_ITEMS.map(({ id, label, Icon }, index) => {
            const isActive = activeTab === id;
            return (
              <button
                key={id}
                role="tab"
                type="button"
                id={`tab-${id}`}
                aria-selected={isActive}
                aria-controls={`panel-${id}`}
                tabIndex={isActive ? 0 : -1}
                onClick={() => onSelectTab(id)}
                onKeyDown={(e) => handleKeyDown(e, index)}
                className={`w-full flex items-center gap-3 px-3 py-2.5 text-sm rounded-lg transition-colors whitespace-nowrap cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal-700 ${
                  isActive
                    ? 'bg-teal-50 text-teal-900 font-semibold'
                    : 'text-slate-600 hover:bg-slate-50 hover:text-slate-900 font-medium'
                }`}
              >
                <Icon
                  className={`w-4 h-4 shrink-0 ${
                    isActive ? 'text-teal-700' : 'text-slate-400'
                  }`}
                  aria-hidden="true"
                />
                <span>{label}</span>
              </button>
            );
          })}
        </nav>
      </div>

      {/* Bottom Household Context & Assistant Action */}
      <div className="space-y-4 pt-5 border-t border-slate-200">
        <div className="px-1 space-y-2">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-slate-500">
              Household Profile
            </span>
            <button
              type="button"
              onClick={onEditHousehold}
              className="inline-flex items-center gap-1 text-xs font-medium text-teal-700 hover:text-teal-900 cursor-pointer"
            >
              <SlidersHorizontal className="w-3 h-3" aria-hidden="true" />
              <span>Edit</span>
            </button>
          </div>
          <div className="text-sm font-semibold text-slate-900 truncate">
            {profile.city}
            {profile.neighborhood ? `, ${profile.neighborhood}` : ''}
          </div>
          <div className="text-xs text-slate-600 leading-relaxed">
            {HOUSEHOLD_LABELS[profile.householdType]} ·{' '}
            {HEATING_LABELS[profile.heatingSource]} ·{' '}
            {COOKING_LABELS[profile.cookingFuel]}
          </div>
          <div className="text-xs font-mono text-teal-800 tabular-nums">
            {adoptedCount} habits active
          </div>
        </div>

        <div className="space-y-2">
          <button
            type="button"
            onClick={onOpenAssistant}
            className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 text-sm font-medium text-white bg-teal-700 hover:bg-teal-800 active:bg-teal-900 rounded-lg transition-colors whitespace-nowrap cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal-700"
          >
            <MessageSquare className="w-4 h-4" aria-hidden="true" />
            <span>Ask FreshAir</span>
          </button>

          <button
            type="button"
            onClick={onOpenVoice}
            className="w-full inline-flex items-center justify-center gap-2 px-4 py-2 text-xs font-medium text-teal-900 bg-teal-50 hover:bg-teal-100 border border-teal-200 rounded-lg transition-colors whitespace-nowrap cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal-700"
          >
            <Mic className="w-3.5 h-3.5 text-teal-700" aria-hidden="true" />
            <span>Live Voice Conversation</span>
          </button>
        </div>
      </div>
    </aside>
  );
}
