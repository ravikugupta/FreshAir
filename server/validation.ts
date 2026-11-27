import type {
  AssistantMode,
  CommuteMode,
  CookingFuel,
  HealthSensitivity,
  HeatingSource,
  HouseholdProfile,
  HouseholdType,
  SmogSeverity,
} from '../src/types/airQuality.ts';

const VALID_ASSISTANT_MODES = new Set<AssistantMode>([
  'fast',
  'general',
  'complex',
  'deep',
]);

const VALID_HOUSEHOLD_TYPES = new Set<HouseholdType>([
  'family-kids',
  'multi-gen',
  'couple-pets',
  'solo-apartment',
]);

const VALID_HEATING_SOURCES = new Set<HeatingSource>([
  'gas-furnace',
  'wood-stove',
  'electric-heatpump',
  'district-radiator',
]);

const VALID_COOKING_FUELS = new Set<CookingFuel>([
  'gas-stove',
  'electric-coil',
  'induction',
  'biomass-lpg',
]);

const VALID_COMMUTE_MODES = new Set<CommuteMode>([
  'solo-car',
  'carpool',
  'transit-walk',
  'ebike-scooter',
]);

const VALID_SENSITIVITIES = new Set<HealthSensitivity>([
  'standard',
  'asthma-pediatric',
  'senior-cardiac',
]);

const VALID_SMOG_SEVERITIES = new Set<SmogSeverity>([
  'moderate',
  'unhealthy',
  'severe-inversion',
]);

function stripControlChars(value: string): string {
  return value.replace(/[\u0000-\u001F\u007F]/g, '').trim();
}

export function sanitizeHouseholdProfile(
  raw: unknown
): { ok: true; profile: HouseholdProfile } | { ok: false; error: string } {
  if (!raw || typeof raw !== 'object') {
    return { ok: false, error: 'Household profile is required.' };
  }

  const input = raw as Record<string, unknown>;
  const rawCity = typeof input.city === 'string' ? stripControlChars(input.city) : '';
  if (!rawCity || rawCity.length < 2) {
    return { ok: false, error: 'Please enter a valid city name (at least 2 characters).' };
  }

  const rawNeighborhood =
    typeof input.neighborhood === 'string'
      ? stripControlChars(input.neighborhood).slice(0, 80)
      : '';

  const householdType = VALID_HOUSEHOLD_TYPES.has(
    input.householdType as HouseholdType
  )
    ? (input.householdType as HouseholdType)
    : 'family-kids';

  const heatingSource = VALID_HEATING_SOURCES.has(
    input.heatingSource as HeatingSource
  )
    ? (input.heatingSource as HeatingSource)
    : 'gas-furnace';

  const cookingFuel = VALID_COOKING_FUELS.has(input.cookingFuel as CookingFuel)
    ? (input.cookingFuel as CookingFuel)
    : 'gas-stove';

  const commuteMode = VALID_COMMUTE_MODES.has(input.commuteMode as CommuteMode)
    ? (input.commuteMode as CommuteMode)
    : 'solo-car';

  const sensitivity = VALID_SENSITIVITIES.has(
    input.sensitivity as HealthSensitivity
  )
    ? (input.sensitivity as HealthSensitivity)
    : 'standard';

  const smogSeverity = VALID_SMOG_SEVERITIES.has(
    input.smogSeverity as SmogSeverity
  )
    ? (input.smogSeverity as SmogSeverity)
    : 'unhealthy';

  return {
    ok: true,
    profile: {
      city: rawCity.slice(0, 80),
      neighborhood: rawNeighborhood,
      householdType,
      heatingSource,
      cookingFuel,
      commuteMode,
      sensitivity,
      smogSeverity,
    },
  };
}

export interface SanitizedChatInput {
  message: string;
  history: Array<{ role: 'user' | 'assistant'; text: string }>;
  adoptedSummary: string[];
  mode: AssistantMode;
}

export function sanitizeChatPayload(
  raw: unknown
): { ok: true; data: SanitizedChatInput; profile: HouseholdProfile } | { ok: false; error: string } {
  if (!raw || typeof raw !== 'object') {
    return { ok: false, error: 'Invalid request body.' };
  }
  const body = raw as Record<string, unknown>;
  const rawMessage =
    typeof body.message === 'string' ? stripControlChars(body.message) : '';
  if (!rawMessage) {
    return { ok: false, error: 'Please enter a question.' };
  }

  const profileResult = sanitizeHouseholdProfile(body.profile);
  if (!profileResult.ok) {
    return profileResult;
  }

  const history: Array<{ role: 'user' | 'assistant'; text: string }> = [];
  if (Array.isArray(body.history)) {
    for (const item of body.history.slice(-12)) {
      if (item && typeof item === 'object') {
        const entry = item as Record<string, unknown>;
        const role =
          entry.role === 'user' || entry.role === 'assistant'
            ? entry.role
            : null;
        const text =
          typeof entry.text === 'string' ? stripControlChars(entry.text).slice(0, 1200) : '';
        if (role && text) {
          history.push({ role, text });
        }
      }
    }
  }

  const adoptedSummary: string[] = [];
  if (Array.isArray(body.adoptedSummary)) {
    for (const label of body.adoptedSummary.slice(0, 20)) {
      if (typeof label === 'string') {
        const cleaned = stripControlChars(label).slice(0, 120);
        if (cleaned) adoptedSummary.push(cleaned);
      }
    }
  }

  const mode: AssistantMode = VALID_ASSISTANT_MODES.has(body.mode as AssistantMode)
    ? (body.mode as AssistantMode)
    : 'general';

  return {
    ok: true,
    profile: profileResult.profile,
    data: {
      message: rawMessage.slice(0, 1200),
      history,
      adoptedSummary,
      mode,
    },
  };
}

export interface SanitizedLiveContext {
  city: string;
  neighborhood: string;
  aqiEstimate: number;
  aqiCategory: string;
  pm25EstimateUg: number;
  sensitivity: HealthSensitivity;
  adoptedSummary: string[];
}

export function sanitizeLiveVoiceContext(raw: unknown): SanitizedLiveContext {
  const obj = raw && typeof raw === 'object' ? (raw as Record<string, unknown>) : {};
  const city =
    typeof obj.city === 'string' && stripControlChars(obj.city).length >= 2
      ? stripControlChars(obj.city).slice(0, 80)
      : 'Bengaluru';
  const neighborhood =
    typeof obj.neighborhood === 'string'
      ? stripControlChars(obj.neighborhood).slice(0, 80)
      : '';
  const aqiEstimate =
    typeof obj.aqiEstimate === 'number' && Number.isFinite(obj.aqiEstimate)
      ? Math.max(10, Math.min(500, Math.round(obj.aqiEstimate)))
      : 142;
  const aqiCategory =
    typeof obj.aqiCategory === 'string' && stripControlChars(obj.aqiCategory)
      ? stripControlChars(obj.aqiCategory).slice(0, 60)
      : 'Unhealthy for Sensitive Groups';
  const pm25EstimateUg =
    typeof obj.pm25EstimateUg === 'number' && Number.isFinite(obj.pm25EstimateUg)
      ? Math.max(2, Math.min(500, Number(obj.pm25EstimateUg.toFixed(1))))
      : 56.8;
  const sensitivity = VALID_SENSITIVITIES.has(obj.sensitivity as HealthSensitivity)
    ? (obj.sensitivity as HealthSensitivity)
    : 'standard';

  const adoptedSummary: string[] = [];
  if (Array.isArray(obj.adoptedSummary)) {
    for (const label of obj.adoptedSummary.slice(0, 15)) {
      if (typeof label === 'string') {
        const cleaned = stripControlChars(label).slice(0, 100);
        if (cleaned) adoptedSummary.push(cleaned);
      }
    }
  }

  return {
    city,
    neighborhood,
    aqiEstimate,
    aqiCategory,
    pm25EstimateUg,
    sensitivity,
    adoptedSummary,
  };
}
