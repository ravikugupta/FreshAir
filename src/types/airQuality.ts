export type HouseholdType =
  | 'family-kids'
  | 'multi-gen'
  | 'couple-pets'
  | 'solo-apartment';

export type HeatingSource =
  | 'gas-furnace'
  | 'wood-stove'
  | 'electric-heatpump'
  | 'district-radiator';

export type CookingFuel =
  | 'gas-stove'
  | 'electric-coil'
  | 'induction'
  | 'biomass-lpg';

export type CommuteMode =
  | 'solo-car'
  | 'carpool'
  | 'transit-walk'
  | 'ebike-scooter';

export type HealthSensitivity =
  | 'standard'
  | 'asthma-pediatric'
  | 'senior-cardiac';

export type SmogSeverity = 'moderate' | 'unhealthy' | 'severe-inversion';

export interface HouseholdProfile {
  city: string;
  neighborhood: string;
  householdType: HouseholdType;
  heatingSource: HeatingSource;
  cookingFuel: CookingFuel;
  commuteMode: CommuteMode;
  sensitivity: HealthSensitivity;
  smogSeverity: SmogSeverity;
}

export interface GroundingSource {
  title: string;
  uri: string;
}

export interface WeatherSummary {
  tempC: number;
  humidityPct: number;
  windKmh: number;
  condition: string;
  dispersionRisk: 'High Trap' | 'Moderate Mix' | 'Good Dispersion';
}

export interface PollutantBreakdown {
  pm25Ug: number;
  pm10Ug: number;
  no2Ppb: number;
}

export interface ActivityAdvisories {
  outdoorExercise: string;
  windowVentilation: string;
  maskGuidance: string;
}

export interface WeeklyTrendPoint {
  day: string;
  outdoorAqi: number;
  pm25Ug: number;
  windKmh: number;
}

export interface LocalBriefing {
  city: string;
  aqiEstimate: number;
  aqiCategory: string;
  pm25EstimateUg: number;
  primaryPollutants: string[];
  weather: WeatherSummary;
  pollutantBreakdown: PollutantBreakdown;
  dos: string[];
  donts: string[];
  activityAdvisories: ActivityAdvisories;
  weeklyTrend: WeeklyTrendPoint[];
  inversionMechanism: string;
  healthGuidance: string;
  peakRiskHours: string;
  cleanerWindowHours: string;
  liveSummary: string;
  sources: GroundingSource[];
}

export interface RoutineStep {
  id: string;
  timeWindow: string;
  period: 'Morning' | 'Midday' | 'Evening';
  title: string;
  action: string;
  lowEmissionHabit: string;
  exposureReductionPct: number;
  whyItMatters: string;
}

export interface IndoorHack {
  id: string;
  title: string;
  category: 'Filtration' | 'Ventilation' | 'Source Control' | 'Sealing';
  costTier: string;
  setupTime: string;
  steps: string[];
  pm25DropPct: number;
  indoorDropUg: number;
  impactExplanation: string;
}

export interface SustainableAlternative {
  id: string;
  category: 'Mobility' | 'Cooking' | 'Heating' | 'Community';
  currentHabit: string;
  alternative: string;
  personalExposureDelta: string;
  communityEmissionDelta: string;
  weeklyCo2SavedKg: number;
  weeklyPm25SavedGrams: number;
  indoorPm25DropUg: number;
  cleanHoursGained: number;
  difficulty: 'Quick Win' | 'Routine Shift' | 'Upgrade';
  directImpactExplanation: string;
}

export interface CommunityAction {
  id: string;
  title: string;
  audience: string;
  actionSteps: string[];
  collectiveImpact: string;
  shareMessage: string;
}

export interface AirQualityPlan {
  generatedAt: string;
  isBaseline: boolean;
  localBriefing: LocalBriefing;
  dailyRoutine: RoutineStep[];
  indoorHacks: IndoorHack[];
  sustainableAlternatives: SustainableAlternative[];
  communityActions: CommunityAction[];
}

export type AssistantMode = 'fast' | 'general' | 'complex' | 'deep';

export interface ChatMessage {
  id: string;
  role: 'user' | 'assistant';
  text: string;
  sources?: GroundingSource[];
  suggestedFollowUps?: string[];
  modelUsed?: string;
  modeUsed?: AssistantMode;
}
