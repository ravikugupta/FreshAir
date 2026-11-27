import type { AirQualityPlan, LocalBriefing } from '../types/airQuality.ts';

export interface WeeklyTrendChartPoint {
  day: string;
  outdoorAqi: number;
  indoorProtectedAqi: number;
  pm25Ug: number;
  windKmh: number;
}

const DEFAULT_WEEK_OFFSETS = [0, -0.05, -0.14, 0.04, 0.09, -0.07, -0.16];
const FALLBACK_DAYS = ['Fri', 'Sat', 'Sun', 'Mon', 'Tue', 'Wed', 'Thu'];

export function buildWeeklyTrendSeries(
  briefing: LocalBriefing,
  projectedIndoorUg: number
): WeeklyTrendChartPoint[] {
  const baseOutdoorUg = Math.max(10, briefing.pm25EstimateUg);
  const protectionRatio = Math.min(
    0.95,
    Math.max(0.15, projectedIndoorUg / baseOutdoorUg)
  );

  const sourcePoints =
    Array.isArray(briefing.weeklyTrend) && briefing.weeklyTrend.length >= 7
      ? briefing.weeklyTrend.slice(0, 7)
      : FALLBACK_DAYS.map((day, idx) => {
          const factor = 1 + DEFAULT_WEEK_OFFSETS[idx];
          const outdoorAqi = Math.max(20, Math.round(briefing.aqiEstimate * factor));
          const pm25Ug = Math.max(6, Number((baseOutdoorUg * factor).toFixed(1)));
          const baseWind = briefing.weather?.windKmh ?? 6;
          const windKmh = Math.max(
            2,
            Math.round(baseWind * (1 - DEFAULT_WEEK_OFFSETS[idx] * 2.5))
          );
          return { day, outdoorAqi, pm25Ug, windKmh };
        });

  return sourcePoints.map((pt) => {
    const indoorUg = Math.max(4, pt.pm25Ug * protectionRatio);
    const indoorProtectedAqi = Math.max(
      12,
      Math.min(pt.outdoorAqi, Math.round(indoorUg * 2.2))
    );
    return {
      day: pt.day,
      outdoorAqi: pt.outdoorAqi,
      indoorProtectedAqi,
      pm25Ug: pt.pm25Ug,
      windKmh: pt.windKmh,
    };
  });
}

export interface ImpactMetrics {
  unmitigatedIndoorUg: number;
  projectedIndoorUg: number;
  indoorDropUg: number;
  cleanHoursGained: number;
  weeklyCo2SavedKg: number;
  weeklyPm25SavedGrams: number;
  adoptedCount: number;
  adoptedLabels: string[];
  whoRatioPct: number;
}

export type AqiAlertLevel =
  | 'good'
  | 'moderate'
  | 'sensitive'
  | 'unhealthy'
  | 'very-unhealthy'
  | 'hazardous';

export interface AqiAlertMeta {
  level: AqiAlertLevel;
  label: string;
  shortLabel: string;
  badgeClasses: string;
  iconClass: string;
  accentBarClass: string;
}

export function isHazardousAqi(aqi: number, category?: string): boolean {
  return (
    aqi >= 300 ||
    (category ? category.toLowerCase().includes('hazardous') : false)
  );
}

export function getAqiAlertMeta(aqi: number): AqiAlertMeta {
  if (aqi >= 300) {
    return {
      level: 'hazardous',
      label: 'Hazardous',
      shortLabel: 'Hazardous',
      badgeClasses: 'bg-rose-950 text-white border-rose-900 hover:bg-rose-900',
      iconClass: 'text-rose-300',
      accentBarClass: 'bg-rose-400',
    };
  }
  if (aqi >= 200) {
    return {
      level: 'very-unhealthy',
      label: 'Very Unhealthy',
      shortLabel: 'Severe',
      badgeClasses: 'bg-rose-50 text-rose-900 border-rose-300 hover:bg-rose-100/80',
      iconClass: 'text-rose-700',
      accentBarClass: 'bg-rose-600',
    };
  }
  if (aqi >= 150) {
    return {
      level: 'unhealthy',
      label: 'Unhealthy',
      shortLabel: 'Unhealthy',
      badgeClasses: 'bg-orange-50 text-orange-900 border-orange-300 hover:bg-orange-100/80',
      iconClass: 'text-orange-700',
      accentBarClass: 'bg-orange-600',
    };
  }
  if (aqi >= 100) {
    return {
      level: 'sensitive',
      label: 'Sensitive Groups',
      shortLabel: 'Sensitive',
      badgeClasses: 'bg-amber-50 text-amber-900 border-amber-300 hover:bg-amber-100/80',
      iconClass: 'text-amber-700',
      accentBarClass: 'bg-amber-500',
    };
  }
  if (aqi >= 51) {
    return {
      level: 'moderate',
      label: 'Moderate Haze',
      shortLabel: 'Moderate',
      badgeClasses: 'bg-teal-50 text-teal-900 border-teal-200 hover:bg-teal-100/70',
      iconClass: 'text-teal-700',
      accentBarClass: 'bg-teal-600',
    };
  }
  return {
    level: 'good',
    label: 'Good Air',
    shortLabel: 'Good',
    badgeClasses: 'bg-emerald-50 text-emerald-900 border-emerald-200 hover:bg-emerald-100/70',
    iconClass: 'text-emerald-700',
    accentBarClass: 'bg-emerald-600',
  };
}

export function createHazardousSimulatedPlan(
  basePlan: AirQualityPlan
): AirQualityPlan {
  const { localBriefing } = basePlan;
  const simulatedAqi = Math.min(
    450,
    Math.max(324, localBriefing.aqiEstimate + 165)
  );
  const simulatedPm25 = Number(
    Math.max(274.5, localBriefing.pm25EstimateUg * 4.2).toFixed(1)
  );
  const currentPollutants = localBriefing.pollutantBreakdown ?? {
    pm25Ug: localBriefing.pm25EstimateUg,
    pm10Ug: Math.round(localBriefing.pm25EstimateUg * 1.65),
    no2Ppb: 38,
  };
  const baseTrend =
    Array.isArray(localBriefing.weeklyTrend) && localBriefing.weeklyTrend.length > 0
      ? localBriefing.weeklyTrend
      : buildWeeklyTrendSeries(localBriefing, 24).map((pt) => ({
          day: pt.day,
          outdoorAqi: pt.outdoorAqi,
          pm25Ug: pt.pm25Ug,
          windKmh: pt.windKmh,
        }));

  const updatedTrend = baseTrend.map((pt, idx) =>
    idx === 0
      ? {
          ...pt,
          outdoorAqi: simulatedAqi,
          pm25Ug: simulatedPm25,
          windKmh: Math.min(pt.windKmh, 3),
        }
      : pt
  );

  return {
    ...basePlan,
    localBriefing: {
      ...localBriefing,
      aqiEstimate: simulatedAqi,
      aqiCategory: 'Hazardous',
      pm25EstimateUg: simulatedPm25,
      weather: {
        ...(localBriefing.weather ?? {
          tempC: 16,
          humidityPct: 78,
          windKmh: 3,
          condition: 'Severe Stagnant Inversion',
          dispersionRisk: 'High Trap',
        }),
        windKmh: 3,
        condition: 'Dense Hazardous Inversion',
        dispersionRisk: 'High Trap',
      },
      pollutantBreakdown: {
        pm25Ug: simulatedPm25,
        pm10Ug: Math.max(390, Math.round(currentPollutants.pm10Ug * 3.4)),
        no2Ppb: Math.max(82, Math.round(currentPollutants.no2Ppb * 2.1)),
      },
      dos: [
        'Seal all exterior windows and door gaps immediately; switch HVAC to Recirculate.',
        'Run HEPA purifiers and Corsi-Rosenthal units on High in occupied bedrooms.',
        'Wear a fit-checked N95/FFP2 respirator for any unavoidable outdoor step.',
      ],
      donts: [
        'Cancel all outdoor exercise, sports, and unnecessary commutes immediately.',
        'Do not open windows for midday airing until AQI drops below 200.',
        'Avoid gas stove simmering without high exhaust, candles, or incense.',
      ],
      activityAdvisories: {
        outdoorExercise: 'Hazardous alert: Move all physical activity indoors with active filtration.',
        windowVentilation: 'Keep all windows and trickle vents tightly sealed continuously.',
        maskGuidance: 'N95/FFP2 respirator required outdoors; protect children and seniors indoors.',
      },
      weeklyTrend: updatedTrend,
      healthGuidance:
        'Emergency Hazardous AQI simulation active: everyone may experience respiratory strain—keep indoor spaces sealed and filtered.',
    },
  };
}

export function isSafeHttpUrl(rawUrl: string): boolean {
  try {
    const parsed = new URL(rawUrl);
    return parsed.protocol === 'http:' || parsed.protocol === 'https:';
  } catch {
    return false;
  }
}

export function calculateImpactMetrics(
  plan: AirQualityPlan,
  adoptedIds: Set<string>
): ImpactMetrics {
  const unmitigatedIndoorUg = Math.max(
    18,
    Math.round(plan.localBriefing.pm25EstimateUg * 0.62)
  );

  let hackDropUg = 0;
  let swapDropUg = 0;
  let cleanHoursGained = 0;
  let weeklyCo2SavedKg = 0;
  let weeklyPm25SavedGrams = 0;
  const adoptedLabels: string[] = [];

  for (const step of plan.dailyRoutine) {
    if (adoptedIds.has(step.id)) {
      cleanHoursGained += 1.2;
      adoptedLabels.push(step.title);
    }
  }

  for (const hack of plan.indoorHacks) {
    if (adoptedIds.has(hack.id)) {
      hackDropUg += hack.indoorDropUg;
      cleanHoursGained += 2.0;
      adoptedLabels.push(hack.title);
    }
  }

  for (const alt of plan.sustainableAlternatives) {
    if (adoptedIds.has(alt.id)) {
      swapDropUg += alt.indoorPm25DropUg;
      cleanHoursGained += alt.cleanHoursGained;
      weeklyCo2SavedKg += alt.weeklyCo2SavedKg;
      weeklyPm25SavedGrams += alt.weeklyPm25SavedGrams;
      adoptedLabels.push(alt.alternative);
    }
  }

  const maxPossibleDrop = Math.max(0, unmitigatedIndoorUg - 5);
  const totalDropUg = Math.min(
    maxPossibleDrop,
    Math.round((hackDropUg + swapDropUg) * 0.85)
  );
  const projectedIndoorUg = Math.max(4, unmitigatedIndoorUg - totalDropUg);
  const whoRatioPct = Math.round((projectedIndoorUg / 15) * 100);

  return {
    unmitigatedIndoorUg,
    projectedIndoorUg,
    indoorDropUg: totalDropUg,
    cleanHoursGained: Math.min(20, Number(cleanHoursGained.toFixed(1))),
    weeklyCo2SavedKg: Number(weeklyCo2SavedKg.toFixed(1)),
    weeklyPm25SavedGrams: Math.round(weeklyPm25SavedGrams),
    adoptedCount: adoptedLabels.length,
    adoptedLabels,
    whoRatioPct,
  };
}
