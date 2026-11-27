import {
  Activity,
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  Clock,
  Droplets,
  MapPin,
  Shield,
  ShieldAlert,
  Thermometer,
  Wind,
  XCircle,
} from 'lucide-react';
import { motion } from 'motion/react';
import type { AirQualityPlan, WeatherSummary } from '../types/airQuality.ts';
import type { ImpactMetrics } from '../utils/airCalculations.ts';
import { getCityImagery } from '../utils/cityImagery.ts';
import { InversionVisualizer } from './InversionVisualizer.tsx';
import { ResilientImage } from './ResilientImage.tsx';
import type { WorkspaceTab } from './TopBar.tsx';
import { WeeklyTrendChart } from './WeeklyTrendChart.tsx';

interface OverviewTabProps {
  plan: AirQualityPlan;
  impactMetrics: ImpactMetrics;
  isGenerating: boolean;
  onNavigateTab: (tab: WorkspaceTab) => void;
}

function getAqiStatusMeta(aqi: number) {
  if (aqi >= 200) {
    return {
      label: 'Very Unhealthy',
      textClass: 'text-rose-700',
      Icon: ShieldAlert,
    };
  }
  if (aqi >= 150) {
    return {
      label: 'Unhealthy',
      textClass: 'text-amber-700',
      Icon: AlertTriangle,
    };
  }
  if (aqi >= 100) {
    return {
      label: 'Sensitive Groups',
      textClass: 'text-amber-700',
      Icon: AlertTriangle,
    };
  }
  return {
    label: 'Moderate Haze',
    textClass: 'text-teal-700',
    Icon: CheckCircle2,
  };
}

function getDispersionClass(risk: WeatherSummary['dispersionRisk']): string {
  if (risk === 'High Trap') return 'text-amber-700';
  if (risk === 'Good Dispersion') return 'text-teal-700';
  return 'text-slate-700';
}

export function OverviewTab({
  plan,
  impactMetrics,
  isGenerating,
  onNavigateTab,
}: OverviewTabProps) {
  const { localBriefing } = plan;
  const imagery = getCityImagery(localBriefing.city);
  const statusMeta = getAqiStatusMeta(localBriefing.aqiEstimate);
  const StatusIcon = statusMeta.Icon;

  const weather: WeatherSummary = localBriefing.weather ?? {
    tempC: 17,
    humidityPct: 70,
    windKmh: 6,
    condition: 'Cool Winter Haze',
    dispersionRisk: 'High Trap',
  };

  const pollutants = localBriefing.pollutantBreakdown ?? {
    pm25Ug: localBriefing.pm25EstimateUg,
    pm10Ug: Math.round(localBriefing.pm25EstimateUg * 1.65),
    no2Ppb: 36,
  };

  const dos =
    localBriefing.dos?.length > 0
      ? localBriefing.dos
      : [
          `Use protected transit or side streets during ${localBriefing.peakRiskHours}.`,
          `Air rooms briefly during ${localBriefing.cleanerWindowHours}.`,
          'Run bedroom HEPA filtration continuously overnight.',
        ];

  const donts =
    localBriefing.donts?.length > 0
      ? localBriefing.donts
      : [
          `Avoid roadside cardio during ${localBriefing.peakRiskHours}.`,
          'Avoid indoor incense, candles, or unvented cooking.',
          'Do not leave windows open overnight in stagnant air.',
        ];

  const advisories = localBriefing.activityAdvisories ?? {
    outdoorExercise: `Shift vigorous runs indoors before peak clearing; safest ${localBriefing.cleanerWindowHours}.`,
    windowVentilation: `Keep sealed during ${localBriefing.peakRiskHours}; cross-ventilate 12 min midday.`,
    maskGuidance: 'Wear a snug N95/FFP2 respirator along busy arterial roads.',
  };

  const outdoorMarkerPct = Math.min(
    96,
    Math.max(6, Math.round((localBriefing.aqiEstimate / 300) * 100))
  );
  const indoorApproxAqi = Math.round(impactMetrics.projectedIndoorUg * 2.2);
  const indoorMarkerPct = Math.min(
    96,
    Math.max(4, Math.round((indoorApproxAqi / 300) * 100))
  );

  if (isGenerating) {
    return (
      <div className="space-y-4">
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
          {Array.from({ length: 4 }).map((_, i) => (
            <div
              key={i}
              className="bg-white border border-slate-200 rounded-xl p-4 h-20 animate-pulse"
            >
              <div className="h-3 w-24 bg-slate-200 rounded mb-2" />
              <div className="h-6 w-20 bg-slate-100 rounded" />
            </div>
          ))}
        </div>
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
          <div className="lg:col-span-7 bg-white border border-slate-200 rounded-xl p-6 h-80 animate-pulse" />
          <div className="lg:col-span-5 bg-white border border-slate-200 rounded-xl p-6 h-80 animate-pulse" />
        </div>
      </div>
    );
  }

  const topRoutine = plan.dailyRoutine[0];
  const topHack = plan.indoorHacks[0];
  const topSwap = plan.sustainableAlternatives[0];

  return (
    <div className="space-y-4">
      {/* 4-Column Live Impact KPI Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 bg-white border border-slate-200 rounded-xl divide-y lg:divide-y-0 lg:divide-x divide-slate-200">
        <div className="p-4">
          <div className="text-xs font-medium text-slate-500">
            Projected Indoor PM2.5
          </div>
          <div className="flex items-baseline gap-2 mt-1">
            <span className="font-mono text-2xl font-semibold text-slate-900 tabular-nums">
              {impactMetrics.projectedIndoorUg} µg/m³
            </span>
            <span className="font-mono text-xs font-medium text-teal-800 tabular-nums">
              (-{impactMetrics.indoorDropUg})
            </span>
          </div>
        </div>

        <div className="p-4">
          <div className="text-xs font-medium text-slate-500">
            Clean-Air Hours Gained
          </div>
          <div className="font-mono text-2xl font-semibold text-teal-800 tabular-nums mt-1">
            +{impactMetrics.cleanHoursGained.toFixed(1)} hrs/day
          </div>
        </div>

        <div className="p-4">
          <div className="text-xs font-medium text-slate-500">
            Weekly CO₂e Avoided
          </div>
          <div className="font-mono text-2xl font-semibold text-slate-900 tabular-nums mt-1">
            {impactMetrics.weeklyCo2SavedKg.toFixed(1)} kg
          </div>
        </div>

        <div className="p-4">
          <div className="text-xs font-medium text-slate-500">
            Local PM2.5 Prevented
          </div>
          <div className="font-mono text-2xl font-semibold text-slate-900 tabular-nums mt-1">
            {impactMetrics.weeklyPm25SavedGrams} g/wk
          </div>
        </div>
      </div>

      {/* Main Split: Animated Smog Curve + Location Weather & Air Quality Card */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-stretch">
        <div className="lg:col-span-7">
          <InversionVisualizer
            briefing={localBriefing}
            projectedIndoorUg={impactMetrics.projectedIndoorUg}
            unmitigatedIndoorUg={impactMetrics.unmitigatedIndoorUg}
          />
        </div>

        <div className="lg:col-span-5 flex flex-col">
          <div className="bg-white border border-slate-200 rounded-xl overflow-hidden flex-1 flex flex-col justify-between">
            <div className="relative h-36 bg-slate-900">
              <ResilientImage
                src={imagery.heroSrc}
                alt={imagery.heroAlt}
                fallbackTitle={`${localBriefing.city} Clean-Air Sanctuary`}
                className="w-full h-full object-cover"
              />
              <div
                className="absolute inset-0 bg-gradient-to-t from-slate-950/90 via-slate-950/35 to-transparent"
                aria-hidden="true"
              />
              <div className="absolute inset-x-0 bottom-0 p-4 text-white flex items-end justify-between gap-2">
                <div className="min-w-0">
                  <div className="text-xs text-slate-200 truncate">
                    {localBriefing.city}
                  </div>
                  <div className="font-mono text-xs font-medium text-teal-200 tabular-nums flex items-center gap-1.5 mt-0.5">
                    <Clock className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                    <span>Best window: {localBriefing.cleanerWindowHours}</span>
                  </div>
                </div>
                <div className="text-right shrink-0">
                  <div className="font-mono text-2xl font-bold tabular-nums leading-none">
                    {localBriefing.aqiEstimate}
                  </div>
                  <div className="text-[11px] text-slate-300 mt-0.5">Est. AQI</div>
                </div>
              </div>
            </div>

            <div className="p-4 sm:p-5 space-y-3.5 flex-1 flex flex-col justify-between">
              {/* Weather & Atmospheric Dispersion Strip */}
              <div className="grid grid-cols-3 divide-x divide-slate-200 border-b border-slate-100 pb-3 text-xs">
                <div className="pr-2">
                  <div className="flex items-center gap-1 text-slate-500">
                    <Thermometer className="w-3.5 h-3.5 text-slate-400" aria-hidden="true" />
                    <span>Weather</span>
                  </div>
                  <div className="font-mono font-semibold text-slate-900 tabular-nums mt-0.5">
                    {weather.tempC}°C
                  </div>
                  <div className="text-[11px] text-slate-500 truncate">
                    {weather.condition}
                  </div>
                </div>

                <div className="px-3">
                  <div className="flex items-center gap-1 text-slate-500">
                    <Wind className="w-3.5 h-3.5 text-slate-400" aria-hidden="true" />
                    <span>Wind</span>
                  </div>
                  <div className="font-mono font-semibold text-slate-900 tabular-nums mt-0.5">
                    {weather.windKmh} km/h
                  </div>
                  <div className={`text-[11px] font-medium ${getDispersionClass(weather.dispersionRisk)}`}>
                    {weather.dispersionRisk}
                  </div>
                </div>

                <div className="pl-3">
                  <div className="flex items-center gap-1 text-slate-500">
                    <Droplets className="w-3.5 h-3.5 text-slate-400" aria-hidden="true" />
                    <span>Humidity</span>
                  </div>
                  <div className="font-mono font-semibold text-slate-900 tabular-nums mt-0.5">
                    {weather.humidityPct}%
                  </div>
                  <div className="text-[11px] text-slate-500 truncate">
                    Peak {localBriefing.peakRiskHours.split('&')[0].trim()}
                  </div>
                </div>
              </div>

              {/* Pollutant Breakdown Row */}
              <div className="grid grid-cols-3 gap-2 text-xs">
                <div className="rounded-lg bg-slate-50 px-2.5 py-2">
                  <div className="text-[11px] text-slate-500">PM2.5</div>
                  <div className="font-mono text-sm font-semibold text-slate-900 tabular-nums">
                    {pollutants.pm25Ug} <span className="text-[11px] font-normal text-slate-500">µg/m³</span>
                  </div>
                </div>
                <div className="rounded-lg bg-slate-50 px-2.5 py-2">
                  <div className="text-[11px] text-slate-500">PM10</div>
                  <div className="font-mono text-sm font-semibold text-slate-900 tabular-nums">
                    {pollutants.pm10Ug} <span className="text-[11px] font-normal text-slate-500">µg/m³</span>
                  </div>
                </div>
                <div className="rounded-lg bg-slate-50 px-2.5 py-2">
                  <div className="text-[11px] text-slate-500">NO₂</div>
                  <div className="font-mono text-sm font-semibold text-slate-900 tabular-nums">
                    {pollutants.no2Ppb} <span className="text-[11px] font-normal text-slate-500">ppb</span>
                  </div>
                </div>
              </div>

              {/* Animated Outdoor vs Indoor AQI Spectrum */}
              <div>
                <div className="flex items-center justify-between text-xs mb-1.5">
                  <span className="inline-flex items-center gap-1.5 font-medium text-slate-800">
                    <StatusIcon className={`w-3.5 h-3.5 ${statusMeta.textClass}`} aria-hidden="true" />
                    <span>{statusMeta.label}</span>
                  </span>
                  <span className="font-mono text-teal-800 font-medium tabular-nums">
                    Indoor ~{impactMetrics.projectedIndoorUg} µg/m³
                  </span>
                </div>

                <div className="relative h-2.5 rounded-full bg-gradient-to-r from-teal-600 via-amber-400 to-rose-600">
                  <motion.div
                    initial={false}
                    animate={{ left: `${indoorMarkerPct}%` }}
                    transition={{ duration: 0.35, ease: [0.16, 1, 0.3, 1] }}
                    title="Projected indoor air"
                    className="absolute -top-1 w-4 h-4 -ml-2 rounded-full bg-white border-2 border-teal-800 shadow-xs"
                  />
                  <motion.div
                    initial={false}
                    animate={{ left: `${outdoorMarkerPct}%` }}
                    transition={{ duration: 0.35, ease: [0.16, 1, 0.3, 1] }}
                    title="Outdoor urban air"
                    className="absolute -top-1 w-4 h-4 -ml-2 rounded-full bg-slate-900 border-2 border-white shadow-xs"
                  />
                </div>
                <div className="flex justify-between text-[11px] text-slate-500 mt-1">
                  <span>White ring: Protected indoor</span>
                  <span>Dark dot: Outdoor peak</span>
                </div>
              </div>

              <div className="text-xs text-slate-600 leading-relaxed border-t border-slate-100 pt-2.5">
                <strong className="text-slate-900 font-medium">Local Mechanism: </strong>
                {localBriefing.inversionMechanism}
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* 7-Day Predicted Air Quality Trend (Recharts LineChart) */}
      <WeeklyTrendChart
        briefing={localBriefing}
        projectedIndoorUg={impactMetrics.projectedIndoorUg}
      />

      {/* Location Do's & Don'ts + Practical Activity Suggestions */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-stretch">
        <div className="lg:col-span-7 bg-white border border-slate-200 rounded-xl grid grid-cols-1 md:grid-cols-2 divide-y md:divide-y-0 md:divide-x divide-slate-200">
          <div className="p-4 sm:p-5">
            <div className="flex items-center gap-2 mb-3">
              <CheckCircle2 className="w-4 h-4 text-teal-700 shrink-0" aria-hidden="true" />
              <h3 className="font-display text-sm font-semibold text-slate-900">
                Do Today in {localBriefing.city.split(',')[0]}
              </h3>
            </div>
            <ul className="space-y-2.5">
              {dos.map((item, idx) => (
                <li key={idx} className="flex items-start gap-2 text-xs text-slate-700 leading-relaxed">
                  <span className="font-mono text-teal-700 font-semibold mt-0.5">+</span>
                  <span>{item}</span>
                </li>
              ))}
            </ul>
          </div>

          <div className="p-4 sm:p-5">
            <div className="flex items-center gap-2 mb-3">
              <XCircle className="w-4 h-4 text-amber-700 shrink-0" aria-hidden="true" />
              <h3 className="font-display text-sm font-semibold text-slate-900">
                Avoid Today
              </h3>
            </div>
            <ul className="space-y-2.5">
              {donts.map((item, idx) => (
                <li key={idx} className="flex items-start gap-2 text-xs text-slate-700 leading-relaxed">
                  <span className="font-mono text-amber-700 font-semibold mt-0.5">−</span>
                  <span>{item}</span>
                </li>
              ))}
            </ul>
          </div>
        </div>

        <div className="lg:col-span-5 bg-white border border-slate-200 rounded-xl p-4 sm:p-5 flex flex-col justify-between">
          <div>
            <h3 className="font-display text-sm font-semibold text-slate-900 mb-3">
              Suggested Daily Precautions
            </h3>
            <div className="space-y-3 text-xs">
              <div className="flex items-start gap-2.5">
                <Activity className="w-4 h-4 text-teal-700 shrink-0 mt-0.5" aria-hidden="true" />
                <div>
                  <span className="font-medium text-slate-900">Outdoor Exercise: </span>
                  <span className="text-slate-600">{advisories.outdoorExercise}</span>
                </div>
              </div>

              <div className="flex items-start gap-2.5">
                <Wind className="w-4 h-4 text-teal-700 shrink-0 mt-0.5" aria-hidden="true" />
                <div>
                  <span className="font-medium text-slate-900">Window Airing: </span>
                  <span className="text-slate-600">{advisories.windowVentilation}</span>
                </div>
              </div>

              <div className="flex items-start gap-2.5">
                <Shield className="w-4 h-4 text-teal-700 shrink-0 mt-0.5" aria-hidden="true" />
                <div>
                  <span className="font-medium text-slate-900">Mask &amp; Commute: </span>
                  <span className="text-slate-600">{advisories.maskGuidance}</span>
                </div>
              </div>
            </div>
          </div>

          <div className="text-[11px] text-slate-500 border-t border-slate-100 pt-2.5 mt-3 flex items-center justify-between gap-2">
            <span className="truncate">
              Primary triggers: {localBriefing.primaryPollutants.slice(0, 3).join(' · ')}
            </span>
            <button
              type="button"
              onClick={() => onNavigateTab('map')}
              className="inline-flex items-center gap-1 text-xs font-medium text-teal-700 hover:text-teal-900 shrink-0 cursor-pointer"
            >
              <MapPin className="w-3.5 h-3.5" aria-hidden="true" />
              <span>View AQI Map</span>
            </button>
          </div>
        </div>
      </div>

      {/* Bottom 3-Column Action Jump Strip */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        {topRoutine && (
          <button
            type="button"
            onClick={() => onNavigateTab('routine')}
            className="text-left bg-white border border-slate-200 hover:border-teal-600 rounded-xl p-3.5 transition-colors cursor-pointer group"
          >
            <div className="flex items-center justify-between text-xs text-slate-500 mb-1">
              <span>Top Routine · {topRoutine.timeWindow}</span>
              <ArrowRight className="w-3.5 h-3.5 text-teal-700 group-hover:translate-x-0.5 transition-transform" aria-hidden="true" />
            </div>
            <div className="font-display text-sm font-semibold text-slate-900 truncate">
              {topRoutine.title}
            </div>
            <div className="text-xs text-teal-800 font-mono mt-0.5 tabular-nums">
              -{topRoutine.exposureReductionPct}% peak exposure
            </div>
          </button>
        )}

        {topHack && (
          <button
            type="button"
            onClick={() => onNavigateTab('indoor')}
            className="text-left bg-white border border-slate-200 hover:border-teal-600 rounded-xl p-3.5 transition-colors cursor-pointer group"
          >
            <div className="flex items-center justify-between text-xs text-slate-500 mb-1">
              <span>Top Indoor Hack · {topHack.costTier}</span>
              <ArrowRight className="w-3.5 h-3.5 text-teal-700 group-hover:translate-x-0.5 transition-transform" aria-hidden="true" />
            </div>
            <div className="font-display text-sm font-semibold text-slate-900 truncate">
              {topHack.title}
            </div>
            <div className="text-xs text-teal-800 font-mono mt-0.5 tabular-nums">
              -{topHack.indoorDropUg} µg/m³ indoor PM2.5
            </div>
          </button>
        )}

        {topSwap && (
          <button
            type="button"
            onClick={() => onNavigateTab('swaps')}
            className="text-left bg-white border border-slate-200 hover:border-teal-600 rounded-xl p-3.5 transition-colors cursor-pointer group"
          >
            <div className="flex items-center justify-between text-xs text-slate-500 mb-1">
              <span>Highest Impact Swap · {topSwap.category}</span>
              <ArrowRight className="w-3.5 h-3.5 text-teal-700 group-hover:translate-x-0.5 transition-transform" aria-hidden="true" />
            </div>
            <div className="font-display text-sm font-semibold text-slate-900 truncate">
              {topSwap.alternative}
            </div>
            <div className="text-xs text-teal-800 font-mono mt-0.5 tabular-nums">
              -{topSwap.weeklyCo2SavedKg} kg CO₂e/wk
            </div>
          </button>
        )}
      </div>
    </div>
  );
}

