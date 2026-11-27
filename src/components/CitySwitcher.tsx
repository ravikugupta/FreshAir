import { useEffect, useMemo, useRef, useState } from 'react';
import { ArrowRight, MapPin, Search } from 'lucide-react';
import { CITY_SCENARIOS } from '../data/presets.ts';
import type { HouseholdProfile } from '../types/airQuality.ts';

interface CityOption {
  city: string;
  neighborhood: string;
  smogSeverity: HouseholdProfile['smogSeverity'];
  presetProfile?: HouseholdProfile;
}

const CITY_DIRECTORY: CityOption[] = [
  ...CITY_SCENARIOS.map((s) => ({
    city: s.profile.city,
    neighborhood: s.profile.neighborhood,
    smogSeverity: s.profile.smogSeverity,
    presetProfile: s.profile,
  })),
  { city: 'Mumbai', neighborhood: 'Bandra', smogSeverity: 'unhealthy' },
  { city: 'Kolkata', neighborhood: 'Salt Lake', smogSeverity: 'severe-inversion' },
  { city: 'Pune', neighborhood: 'Kothrud', smogSeverity: 'moderate' },
  { city: 'Hyderabad', neighborhood: 'Jubilee Hills', smogSeverity: 'unhealthy' },
  { city: 'Chennai', neighborhood: 'Adyar', smogSeverity: 'moderate' },
  { city: 'Lahore', neighborhood: 'Gulberg', smogSeverity: 'severe-inversion' },
  { city: 'Kathmandu', neighborhood: 'Patan', smogSeverity: 'severe-inversion' },
  { city: 'Dhaka', neighborhood: 'Dhanmondi', smogSeverity: 'severe-inversion' },
  { city: 'Beijing', neighborhood: 'Chaoyang', smogSeverity: 'unhealthy' },
  { city: 'Seoul', neighborhood: 'Gangnam', smogSeverity: 'moderate' },
  { city: 'Jakarta', neighborhood: 'Menteng', smogSeverity: 'unhealthy' },
  { city: 'Milan', neighborhood: 'Porta Romana', smogSeverity: 'unhealthy' },
  { city: 'Paris', neighborhood: '11th Arr.', smogSeverity: 'moderate' },
  { city: 'Los Angeles', neighborhood: 'Pasadena', smogSeverity: 'unhealthy' },
  { city: 'Mexico City', neighborhood: 'Roma Norte', smogSeverity: 'unhealthy' },
];

interface CitySwitcherProps {
  currentCity: string;
  isGenerating: boolean;
  onSelectCity: (option: {
    city: string;
    neighborhood?: string;
    smogSeverity?: HouseholdProfile['smogSeverity'];
    presetProfile?: HouseholdProfile;
  }) => void;
}

export function CitySwitcher({
  currentCity,
  isGenerating,
  onSelectCity,
}: CitySwitcherProps) {
  const [query, setQuery] = useState('');
  const [open, setOpen] = useState(false);
  const [activeIndex, setActiveIndex] = useState(0);
  const containerRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    function handleOutsideClick(e: MouseEvent) {
      if (
        containerRef.current &&
        !containerRef.current.contains(e.target as Node)
      ) {
        setOpen(false);
      }
    }
    document.addEventListener('mousedown', handleOutsideClick);
    return () => document.removeEventListener('mousedown', handleOutsideClick);
  }, []);

  const filteredOptions = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return CITY_DIRECTORY.slice(0, 7);
    return CITY_DIRECTORY.filter(
      (item) =>
        item.city.toLowerCase().includes(q) ||
        item.neighborhood.toLowerCase().includes(q)
    ).slice(0, 7);
  }, [query]);

  const trimmedQuery = query.trim();
  const hasExactMatch = filteredOptions.some(
    (opt) => opt.city.toLowerCase() === trimmedQuery.toLowerCase()
  );
  const showCustomOption = trimmedQuery.length >= 2 && !hasExactMatch;
  const totalSelectable = filteredOptions.length + (showCustomOption ? 1 : 0);

  function commitSelection(index: number) {
    if (isGenerating) return;
    if (showCustomOption && index === 0) {
      onSelectCity({ city: trimmedQuery });
      setQuery('');
      setOpen(false);
      inputRef.current?.blur();
      return;
    }
    const optionIndex = showCustomOption ? index - 1 : index;
    const picked = filteredOptions[optionIndex];
    if (picked) {
      onSelectCity(picked);
      setQuery('');
      setOpen(false);
      inputRef.current?.blur();
    }
  }

  return (
    <div ref={containerRef} className="relative w-56 sm:w-64">
      <div className="relative flex items-center">
        <Search
          className="w-3.5 h-3.5 text-slate-400 absolute left-3 pointer-events-none"
          aria-hidden="true"
        />
        <input
          ref={inputRef}
          type="text"
          role="combobox"
          aria-expanded={open}
          aria-controls="city-search-listbox"
          aria-autocomplete="list"
          aria-label="Search and switch city"
          disabled={isGenerating}
          value={query}
          onFocus={() => {
            setOpen(true);
            setActiveIndex(0);
          }}
          onChange={(e) => {
            setQuery(e.target.value);
            setOpen(true);
            setActiveIndex(0);
          }}
          onKeyDown={(e) => {
            if (e.key === 'ArrowDown') {
              e.preventDefault();
              setOpen(true);
              if (totalSelectable > 0) {
                setActiveIndex((prev) => (prev + 1) % totalSelectable);
              }
            } else if (e.key === 'ArrowUp') {
              e.preventDefault();
              if (totalSelectable > 0) {
                setActiveIndex(
                  (prev) => (prev - 1 + totalSelectable) % totalSelectable
                );
              }
            } else if (e.key === 'Enter') {
              if (open && totalSelectable > 0) {
                e.preventDefault();
                commitSelection(activeIndex);
              } else if (trimmedQuery.length >= 2) {
                e.preventDefault();
                onSelectCity({ city: trimmedQuery });
                setQuery('');
                setOpen(false);
              }
            } else if (e.key === 'Escape') {
              setOpen(false);
              inputRef.current?.blur();
            }
          }}
          placeholder={`Switch city (${currentCity})...`}
          className="w-full h-9 pl-8 pr-3 text-xs text-slate-900 placeholder:text-slate-500 bg-slate-50 hover:bg-white focus:bg-white border border-slate-200 focus:border-teal-700 focus:ring-1 focus:ring-teal-700 rounded-lg focus:outline-none transition-colors disabled:opacity-60"
        />
      </div>

      {open && totalSelectable > 0 && (
        <ul
          id="city-search-listbox"
          role="listbox"
          aria-label="City suggestions"
          className="absolute left-0 right-0 mt-1.5 bg-white border border-slate-200 rounded-xl shadow-lg py-1.5 z-40 max-h-72 overflow-y-auto"
        >
          {showCustomOption && (
            <li role="option" aria-selected={activeIndex === 0}>
              <button
                type="button"
                onMouseDown={(e) => {
                  e.preventDefault();
                  commitSelection(0);
                }}
                className={`w-full px-3 py-2 text-left text-xs flex items-center justify-between gap-2 cursor-pointer ${
                  activeIndex === 0
                    ? 'bg-teal-50 text-teal-900 font-semibold'
                    : 'text-slate-800 hover:bg-slate-50'
                }`}
              >
                <span className="truncate">
                  Switch to <strong className="font-semibold">"{trimmedQuery}"</strong>
                </span>
                <ArrowRight className="w-3.5 h-3.5 text-teal-700 shrink-0" aria-hidden="true" />
              </button>
            </li>
          )}

          {filteredOptions.map((item, idx) => {
            const optionIdx = showCustomOption ? idx + 1 : idx;
            const isHighlighted = activeIndex === optionIdx;
            const isCurrent =
              item.city.toLowerCase() === currentCity.toLowerCase();

            return (
              <li
                key={`${item.city}-${item.neighborhood}`}
                role="option"
                aria-selected={isHighlighted}
              >
                <button
                  type="button"
                  onMouseDown={(e) => {
                    e.preventDefault();
                    commitSelection(optionIdx);
                  }}
                  className={`w-full px-3 py-2 text-left text-xs flex items-center justify-between gap-2 cursor-pointer ${
                    isHighlighted
                      ? 'bg-teal-50 text-teal-900'
                      : 'text-slate-700 hover:bg-slate-50'
                  }`}
                >
                  <span className="inline-flex items-center gap-2 min-w-0">
                    <MapPin
                      className={`w-3.5 h-3.5 shrink-0 ${
                        isCurrent ? 'text-teal-700' : 'text-slate-400'
                      }`}
                      aria-hidden="true"
                    />
                    <span className="truncate font-medium text-slate-900">
                      {item.city}
                    </span>
                    <span className="text-slate-400 truncate">
                      {item.neighborhood}
                    </span>
                  </span>
                  {isCurrent && (
                    <span className="text-[11px] font-medium text-teal-700 shrink-0">
                      Active
                    </span>
                  )}
                </button>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
