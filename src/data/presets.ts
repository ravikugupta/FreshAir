import type { AirQualityPlan, HouseholdProfile } from '../types/airQuality.ts';

export interface CityScenario {
  id: string;
  label: string;
  profile: HouseholdProfile;
}

export const CITY_SCENARIOS: CityScenario[] = [
  {
    id: 'blr',
    label: 'Bengaluru',
    profile: {
      city: 'Bengaluru',
      neighborhood: 'Indiranagar',
      householdType: 'family-kids',
      heatingSource: 'electric-heatpump',
      cookingFuel: 'gas-stove',
      commuteMode: 'transit-walk',
      sensitivity: 'asthma-pediatric',
      smogSeverity: 'unhealthy',
    },
  },
  {
    id: 'delhi',
    label: 'New Delhi (NCR)',
    profile: {
      city: 'New Delhi',
      neighborhood: 'South Delhi',
      householdType: 'multi-gen',
      heatingSource: 'electric-heatpump',
      cookingFuel: 'biomass-lpg',
      commuteMode: 'carpool',
      sensitivity: 'senior-cardiac',
      smogSeverity: 'severe-inversion',
    },
  },
  {
    id: 'london',
    label: 'London',
    profile: {
      city: 'London',
      neighborhood: 'Hackney',
      householdType: 'family-kids',
      heatingSource: 'district-radiator',
      cookingFuel: 'gas-stove',
      commuteMode: 'transit-walk',
      sensitivity: 'standard',
      smogSeverity: 'unhealthy',
    },
  },
  {
    id: 'slc',
    label: 'Salt Lake City',
    profile: {
      city: 'Salt Lake City',
      neighborhood: 'Sugar House',
      householdType: 'family-kids',
      heatingSource: 'gas-furnace',
      cookingFuel: 'gas-stove',
      commuteMode: 'solo-car',
      sensitivity: 'asthma-pediatric',
      smogSeverity: 'severe-inversion',
    },
  },
];

export const DEFAULT_ADOPTED_IDS = [
  'routine-1',
  'hack-1',
  'hack-3',
  'alt-1',
  'alt-2',
];

export const BASELINE_PLAN: AirQualityPlan = {
  generatedAt: '2026-11-27T09:20:00.000Z',
  isBaseline: true,
  localBriefing: {
    city: 'Bengaluru, Indiranagar',
    aqiEstimate: 142,
    aqiCategory: 'Unhealthy for Sensitive Groups',
    pm25EstimateUg: 56.8,
    primaryPollutants: ['Roadside PM2.5 & Brake Dust', 'Diesel & Two-Wheeler NO₂', 'Winter Morning Construction Dust'],
    weather: {
      tempC: 17,
      humidityPct: 72,
      windKmh: 6,
      condition: 'Cool Morning Mist',
      dispersionRisk: 'High Trap',
    },
    pollutantBreakdown: {
      pm25Ug: 56.8,
      pm10Ug: 94,
      no2Ppb: 38,
    },
    dos: [
      'Use Namma Metro or tree-lined inner lanes for school and work trips between 07:30–10:00.',
      'Open opposite windows for 12–15 minutes between 12:30–15:30 when sun lifts haze.',
      'Run the kitchen exhaust 5 minutes before cooking and keep bedroom HEPA on overnight.',
    ],
    donts: [
      'Avoid brisk outdoor runs along Indiranagar 100ft Rd or Outer Ring Rd before 09:30.',
      'Do not leave balcony windows open during the 18:30–22:00 traffic cooling cap.',
      'Avoid burning incense, mosquito coils, or dry-sweeping floor dust indoors.',
    ],
    activityAdvisories: {
      outdoorExercise: 'Move cardio indoors before 09:30; moderate walks are safest 12:30–15:30.',
      windowVentilation: 'Keep trickle vents shut in peak traffic; purge rooms briefly around 14:00.',
      maskGuidance: 'Wear a snug N95/FFP2 mask along busy junctions or on two-wheeler commutes.',
    },
    weeklyTrend: [
      { day: 'Fri', outdoorAqi: 142, pm25Ug: 56.8, windKmh: 6 },
      { day: 'Sat', outdoorAqi: 136, pm25Ug: 53.4, windKmh: 8 },
      { day: 'Sun', outdoorAqi: 121, pm25Ug: 46.2, windKmh: 11 },
      { day: 'Mon', outdoorAqi: 148, pm25Ug: 59.5, windKmh: 5 },
      { day: 'Tue', outdoorAqi: 156, pm25Ug: 64.1, windKmh: 4 },
      { day: 'Wed', outdoorAqi: 134, pm25Ug: 52.0, windKmh: 9 },
      { day: 'Thu', outdoorAqi: 118, pm25Ug: 44.5, windKmh: 12 },
    ],
    inversionMechanism:
      'Cool, calm winter plateau mornings trap arterial traffic exhaust, construction dust, and biomass smoke beneath a shallow morning boundary layer until mid-morning sun and breezes lift dispersion.',
    healthGuidance:
      'Avoid early-morning brisk runs along major junctions before 09:30; use Namma Metro or shaded inner lanes for school runs and air rooms briefly between 12:30 and 15:30.',
    peakRiskHours: '07:00 – 10:00 & 18:30 – 22:00',
    cleanerWindowHours: '12:30 – 15:30',
    liveSummary:
      'Reference Bengaluru winter haze baseline. Click Refresh AI Plan or select any neighborhood setup to tailor guidance with live Gemini intelligence.',
    sources: [],
  },
  dailyRoutine: [
    {
      id: 'routine-1',
      timeWindow: '07:15 – 08:45',
      period: 'Morning',
      title: 'Shift School Run to Metro or Shaded Inner Lanes',
      action:
        'Bypass main arterial bottlenecks by walking or cycling on tree-lined cross-streets to Namma Metro, avoiding idling traffic queues.',
      lowEmissionHabit: 'Replace <4 km solo car/scooter peak trips with Metro + walk',
      exposureReductionPct: 32,
      whyItMatters:
        'Morning winter commuters in stop-and-go junction queues inhale 2–3x higher PM2.5 and NO₂ than riders on parallel side streets or elevated transit.',
    },
    {
      id: 'routine-2',
      timeWindow: '08:30 – 12:30',
      period: 'Morning',
      title: 'Set HVAC to Recirculate & Clean-Room Mode',
      action:
        'Close exterior trickle vents during rush hour, switch forced-air fans to recirculate with a MERV-13 filter, and run bedroom purifiers on medium.',
      lowEmissionHabit: 'Lower thermostat 1.5°C and wear knit base layers',
      exposureReductionPct: 35,
      whyItMatters:
        'Cutting furnace cycling by 12% lowers natural-gas NOx emitted into your neighborhood while reducing outdoor smog infiltration into living spaces.',
    },
    {
      id: 'routine-3',
      timeWindow: '13:30 – 15:30',
      period: 'Midday',
      title: 'Timed 12-Minute Purge Ventilation',
      action:
        'Open opposite windows briefly only during midday thermal mixing if outdoor AQI dips below indoor CO₂ thresholds, then re-seal before evening cooling.',
      lowEmissionHabit: 'Passive thermal purge instead of continuous exhaust fans',
      exposureReductionPct: 18,
      whyItMatters:
        'Afternoon solar heating lifts the valley inversion lid, clearing stagnant indoor CO₂ and cooking VOCs without dragging peak morning/evening PM2.5 indoors.',
    },
    {
      id: 'routine-4',
      timeWindow: '17:30 – 19:30',
      period: 'Evening',
      title: 'Vented Low-Smoke Dinner Prep',
      action:
        'Run the range hood on high 5 minutes before cooking, cook on back burners with lids on, or plug in a portable induction burner for boiling and simmering.',
      lowEmissionHabit: 'Use electric kettle & induction instead of open gas flames',
      exposureReductionPct: 42,
      whyItMatters:
        'Unvented gas cooking during sealed winter evenings routinely drives indoor NO₂ above outdoor smog levels and spikes ultrafine particles inside kitchens.',
    },
    {
      id: 'routine-5',
      timeWindow: '20:30 – 22:00',
      period: 'Evening',
      title: 'Nighttime Bedroom Sanctuary Reset',
      action:
        'Avoid scented candles or incense, damp-mop entryway grit, and run a low-noise HEPA unit or Corsi-Rosenthal box in sleeping rooms overnight.',
      lowEmissionHabit: 'Zero indoor combustion & dry-dust resuspension',
      exposureReductionPct: 30,
      whyItMatters:
        'Sleeping 8 hours in filtered air (<12 µg/m³ PM2.5) reduces cumulative daily respiratory inflammation and allows pediatric airways to recover.',
    },
  ],
  indoorHacks: [
    {
      id: 'hack-1',
      title: '4-Filter Corsi-Rosenthal Box Fan Cube',
      category: 'Filtration',
      costTier: 'Moderate ($40-$120)',
      setupTime: '20 min',
      steps: [
        'Tape four 20x20x1-inch MERV-13 pleated furnace filters into an open cube with airflow arrows pointing inward.',
        'Seal a 20-inch box fan on top blowing upward with cardboard shroud corners and duct tape.',
        'Run on Low in the main living area continuously during inversion days.',
      ],
      pm25DropPct: 62,
      indoorDropUg: 26,
      impactExplanation:
        'Delivers 400–600 CFM of clean air delivery rate—matching or exceeding $400 commercial HEPA purifiers at one-fifth the cost while drawing only ~55 watts.',
    },
    {
      id: 'hack-2',
      title: 'Upgrade Furnace Return to MERV-13',
      category: 'Filtration',
      costTier: 'Low ($10-$40)',
      setupTime: '5 min',
      steps: [
        'Check your furnace blower manual for static-pressure compatibility (4-inch pleated filters preserve airflow best).',
        'Replace standard fiberglass MERV-4 dust filters with MERV-11 or MERV-13.',
        'Set thermostat fan to "Circulate" (15–20 min/hour) during high-smog mornings.',
      ],
      pm25DropPct: 38,
      indoorDropUg: 14,
      impactExplanation:
        'Standard fiberglass filters catch less than 10% of PM2.5 smog particles; MERV-13 captures >85% of fine combustion soot circulating through your ducts.',
    },
    {
      id: 'hack-3',
      title: 'Kitchen Door & Window Perimeter Weatherseal',
      category: 'Sealing',
      costTier: 'Low ($10-$40)',
      setupTime: '35 min',
      steps: [
        'Test window sashes and exterior doors on a windy evening with a tissue strip to spot cold drafts.',
        'Apply compressible EPDM foam tape to window frames and slide a door sweep under the main entry door.',
        'Keep entry shoes on a washable boot tray to stop tracked brake-dust particulates.',
      ],
      pm25DropPct: 24,
      indoorDropUg: 9,
      impactExplanation:
        'Cuts unconditioned outdoor smog infiltration by ~30% and simultaneously lowers winter heating gas consumption by 8–12%.',
    },
    {
      id: 'hack-4',
      title: 'Wet Microfiber Dusting & Steam-Lid Cooking',
      category: 'Source Control',
      costTier: 'Free',
      setupTime: '10 min',
      steps: [
        'Replace dry sweeping or feather dusters with damp microfiber mopping twice a week.',
        'Simmer soups and stews covered on back burners with the exhaust hood active.',
        'Swap paraffin candles and incense for warm LED lamps during inversion weeks.',
      ],
      pm25DropPct: 22,
      indoorDropUg: 8,
      impactExplanation:
        'Dry vacuuming without HEPA or sweeping kicks settled heavy-metal street dust back into the breathing zone; damp wiping removes it permanently.',
    },
  ],
  sustainableAlternatives: [
    {
      id: 'alt-1',
      category: 'Mobility',
      currentHabit: 'Daily solo 12 km winter car commute & school run',
      alternative: '3-family school carpool + transit pass on inversion alert days',
      personalExposureDelta: '-22% in-cabin PM2.5 & NO₂ peak',
      communityEmissionDelta: '-18.4 kg CO₂e & -11 g local PM2.5/wk',
      weeklyCo2SavedKg: 18.4,
      weeklyPm25SavedGrams: 11,
      indoorPm25DropUg: 2,
      cleanHoursGained: 1.5,
      difficulty: 'Routine Shift',
      directImpactExplanation:
        'Vehicle cabins in stop-and-go winter queues concentrate exhaust 2–4x above sidewalk levels; sharing or shifting just 3 trips/week removes cold-start plumes near schools.',
    },
    {
      id: 'alt-2',
      category: 'Cooking',
      currentHabit: 'Unvented natural gas stove for morning tea & boiling',
      alternative: 'Electric kettle + single countertop induction burner for daily staples',
      personalExposureDelta: '-14 µg/m³ peak kitchen PM2.5 & -55% indoor NO₂',
      communityEmissionDelta: '-4.2 kg CO₂e & -3 g NOx/wk',
      weeklyCo2SavedKg: 4.2,
      weeklyPm25SavedGrams: 3,
      indoorPm25DropUg: 14,
      cleanHoursGained: 3.0,
      difficulty: 'Quick Win',
      directImpactExplanation:
        'Gas burners release nitrogen dioxide directly into tightly sealed winter kitchens; a $60 plug-in induction plate eliminates combustion inside your home immediately.',
    },
    {
      id: 'alt-3',
      category: 'Heating',
      currentHabit: 'Keeping home at 22.5°C all day with occasional fireplace use',
      alternative: 'Zero wood burning + smart 19.5°C daytime setback with room zoning',
      personalExposureDelta: '-19 µg/m³ indoor woodsmoke infiltration',
      communityEmissionDelta: '-14.8 kg CO₂e & -28 g local PM2.5/wk',
      weeklyCo2SavedKg: 14.8,
      weeklyPm25SavedGrams: 28,
      indoorPm25DropUg: 19,
      cleanHoursGained: 4.0,
      difficulty: 'Quick Win',
      directImpactExplanation:
        'A single evening wood fire emits as much PM2.5 as driving a modern diesel car 800 km, and much of that plume re-enters neighboring bedroom windows.',
    },
    {
      id: 'alt-4',
      category: 'Community',
      currentHabit: 'Idling vehicles 5–10 min at school pickup & grocery curbs',
      alternative: 'Turn engine off after 10 seconds + advocate for school idle-free curb signs',
      personalExposureDelta: '-30% curb-zone NO₂ around kids',
      communityEmissionDelta: '-5.6 kg CO₂e & -6 g local PM2.5/wk',
      weeklyCo2SavedKg: 5.6,
      weeklyPm25SavedGrams: 6,
      indoorPm25DropUg: 3,
      cleanHoursGained: 1.0,
      difficulty: 'Quick Win',
      directImpactExplanation:
        'Restarting a warm engine uses less fuel than 10 seconds of idling and prevents dense exhaust clouds at child breathing height along school sidewalks.',
    },
  ],
  communityActions: [
    {
      id: 'community-1',
      title: 'School Gate Idle-Free & Walking Bus Week',
      audience: 'Parents & Elementary PTAs',
      actionSteps: [
        'Organize a 3-block "walking school bus" from a nearby park so cars stay off the immediate school curb.',
        'Ask school administrators to post an AQI flag and move PE indoors when PM2.5 exceeds 55 µg/m³.',
      ],
      collectiveImpact:
        'Cuts morning drop-off tailpipe concentration at school entrances by up to 45% across 40+ participating families.',
      shareMessage:
        'Hi neighbors! With winter smog building this week, let’s try an idle-free school curb and share a morning walking/carpool group from the park corner. Turning engines off at pickup cuts exhaust right where our kids breathe.',
    },
    {
      id: 'community-2',
      title: 'Neighborhood Box-Fan Purifier Workshop',
      audience: 'Apartment Buildings & Seniors',
      actionSteps: [
        'Bulk-order MERV-13 filters as a building or block group to cut per-unit filter costs by 35%.',
        'Host a 45-minute weekend assembly session in a community room for older neighbors and families with asthma.',
      ],
      collectiveImpact:
        'Equips 10–15 households with high-CADR clean-air rooms in a single afternoon for under $55 per home.',
      shareMessage:
        'Anyone interested in a quick weekend DIY clean-air purifier build? Bulk-buying MERV-13 filters brings each box-fan air cleaner down to ~$55 and drops indoor winter smog by over 60%. Reply if you want in!',
    },
    {
      id: 'community-3',
      title: 'Shared Transit & Clean-Air Check-In Thread',
      audience: 'Street & Block Associations',
      actionSteps: [
        'Share daily midday ventilation windows (13:30–16:00) and carpool seats on severe inversion days.',
        'Check in on older adults or neighbors without filtration during multi-day red-air alerts.',
      ],
      collectiveImpact:
        'Reduces solo cold-start errands and ensures vulnerable households have access to filtered indoor spaces.',
      shareMessage:
        'Winter inversion update: Peak smog today is 7–10 AM and after 5 PM, with the clearest air window between 1:30–4 PM. Let’s post spare carpool seats or errands here so fewer cars need cold starts today.',
    },
  ],
};
