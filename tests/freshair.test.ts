import assert from 'node:assert/strict';
import test from 'node:test';
import { ThinkingLevel } from '@google/genai';
import {
  extractGroundingSources,
  parseAssistantReply,
  resolveAssistantModeConfig,
} from '../server/geminiService.ts';
import {
  sanitizeChatPayload,
  sanitizeHouseholdProfile,
  sanitizeLiveVoiceContext,
} from '../server/validation.ts';
import {
  GMP_SOLUTION_ID,
  validateHeatmapTileParams,
} from '../server/mapsService.ts';
import { BASELINE_PLAN, DEFAULT_ADOPTED_IDS } from '../src/data/presets.ts';
import {
  buildWeeklyTrendSeries,
  calculateImpactMetrics,
  createHazardousSimulatedPlan,
  getAqiAlertMeta,
  isHazardousAqi,
  isSafeHttpUrl,
} from '../src/utils/airCalculations.ts';
import { getCityImagery } from '../src/utils/cityImagery.ts';
import {
  decodePcm16Base64ToFloat32,
  downsampleFloat32,
  encodeFloat32ToPcm16Base64,
} from '../src/utils/liveAudio.ts';

test('getCityImagery returns region-aligned assets for Bengaluru, New Delhi, and London', () => {
  const blr = getCityImagery('Bengaluru');
  const delhi = getCityImagery('New Delhi');
  const london = getCityImagery('London');

  assert.match(blr.heroSrc, /hero_bengaluru_sanctuary/);
  assert.match(blr.commuteSrc, /commute_bengaluru_metro/);
  assert.match(delhi.heroSrc, /hero_delhi_sanctuary/);
  assert.match(london.heroSrc, /hero_winter_sanctuary/);
  assert.notEqual(blr.heroSrc, london.heroSrc);
  assert.notEqual(blr.heroSrc, delhi.heroSrc);
});

test('isSafeHttpUrl allows http/https and rejects javascript/data schemes', () => {
  assert.equal(isSafeHttpUrl('https://airnow.gov/city'), true);
  assert.equal(isSafeHttpUrl('http://example.org/aqi'), true);
  assert.equal(isSafeHttpUrl('javascript:alert(1)'), false);
  assert.equal(isSafeHttpUrl('data:text/html,<script>alert(1)</script>'), false);
  assert.equal(isSafeHttpUrl('not a url'), false);
});

test('extractGroundingSources filters unsafe URLs and deduplicates', () => {
  const sources = extractGroundingSources([
    { web: { uri: 'https://epa.gov/pm25', title: 'EPA PM2.5' } },
    { web: { uri: 'https://epa.gov/pm25', title: 'Duplicate EPA' } },
    { web: { uri: 'javascript:alert(1)', title: 'Bad Link' } },
    { web: { uri: 'https://who.int/air', title: 'WHO Guidelines' } },
  ]);

  assert.equal(sources.length, 2);
  assert.deepEqual(
    sources.map((s) => s.title),
    ['EPA PM2.5', 'WHO Guidelines']
  );
});

test('sanitizeHouseholdProfile enforces allowlists and strips control characters', () => {
  const invalid = sanitizeHouseholdProfile({ city: '   ' });
  assert.equal(invalid.ok, false);

  const sanitized = sanitizeHouseholdProfile({
    city: 'Lahore\u0000\u0007',
    neighborhood: 'Gulberg',
    householdType: 'injected-role',
    heatingSource: 'wood-stove',
    cookingFuel: 'invalid-fuel',
    commuteMode: 'transit-walk',
    sensitivity: 'asthma-pediatric',
    smogSeverity: 'severe-inversion',
  });

  assert.equal(sanitized.ok, true);
  if (sanitized.ok) {
    assert.equal(sanitized.profile.city, 'Lahore');
    assert.equal(sanitized.profile.householdType, 'family-kids');
    assert.equal(sanitized.profile.heatingSource, 'wood-stove');
    assert.equal(sanitized.profile.cookingFuel, 'gas-stove');
    assert.equal(sanitized.profile.commuteMode, 'transit-walk');
    assert.equal(sanitized.profile.sensitivity, 'asthma-pediatric');
    assert.equal(sanitized.profile.smogSeverity, 'severe-inversion');
  }
});

test('sanitizeChatPayload validates message, history roles, and bounds', () => {
  const bad = sanitizeChatPayload({
    message: '',
    profile: { city: 'London' },
  });
  assert.equal(bad.ok, false);

  const good = sanitizeChatPayload({
    message: 'Is midday safe for a short walk?',
    profile: { city: 'London' },
    history: [
      { role: 'user', text: 'Hello' },
      { role: 'system', text: 'Should be ignored' },
      { role: 'assistant', text: 'Hi there' },
    ],
    adoptedSummary: ['Adopted HEPA', 123, 'Induction swap'],
  });

  assert.equal(good.ok, true);
  if (good.ok) {
    assert.equal(good.data.history.length, 2);
    assert.deepEqual(good.data.adoptedSummary, ['Adopted HEPA', 'Induction swap']);
  }
});

test('calculateImpactMetrics computes deterministic reductions and WHO ratio', () => {
  const empty = calculateImpactMetrics(BASELINE_PLAN, new Set());
  assert.equal(empty.indoorDropUg, 0);
  assert.equal(empty.projectedIndoorUg, empty.unmitigatedIndoorUg);
  assert.equal(empty.weeklyCo2SavedKg, 0);

  const withDefaults = calculateImpactMetrics(
    BASELINE_PLAN,
    new Set(DEFAULT_ADOPTED_IDS)
  );
  assert.ok(withDefaults.indoorDropUg > 0);
  assert.ok(withDefaults.projectedIndoorUg < withDefaults.unmitigatedIndoorUg);
  assert.ok(withDefaults.weeklyCo2SavedKg > 0);
  assert.ok(withDefaults.weeklyPm25SavedGrams > 0);
  assert.equal(withDefaults.adoptedCount, DEFAULT_ADOPTED_IDS.length);
});

test('parseAssistantReply splits FOLLOWUPS cleanly', () => {
  const parsed = parseAssistantReply(
    'Keep windows closed until 13:30.\n\nFOLLOWUPS: What filter rating helps most? | Can kids walk to school?'
  );
  assert.equal(parsed.reply, 'Keep windows closed until 13:30.');
  assert.deepEqual(parsed.suggestedFollowUps, [
    'What filter rating helps most?',
    'Can kids walk to school?',
  ]);
});

test('BASELINE_PLAN defaults to Bengaluru with weather, pollutants, Do/Dont, and advisories', () => {
  const { localBriefing } = BASELINE_PLAN;
  assert.match(localBriefing.city, /Bengaluru/);
  assert.ok(Number.isFinite(localBriefing.weather.tempC));
  assert.ok(localBriefing.weather.humidityPct > 0);
  assert.ok(localBriefing.pollutantBreakdown.pm25Ug > 0);
  assert.ok(localBriefing.pollutantBreakdown.pm10Ug > 0);
  assert.ok(localBriefing.pollutantBreakdown.no2Ppb > 0);
  assert.ok(localBriefing.dos.length >= 3);
  assert.ok(localBriefing.donts.length >= 3);
  assert.ok(localBriefing.activityAdvisories.outdoorExercise.length > 0);
  assert.ok(localBriefing.activityAdvisories.windowVentilation.length > 0);
  assert.ok(localBriefing.activityAdvisories.maskGuidance.length > 0);
});

test('getAqiAlertMeta maps AQI thresholds to distinct color-coded alert levels', () => {
  const good = getAqiAlertMeta(38);
  const moderate = getAqiAlertMeta(78);
  const sensitive = getAqiAlertMeta(142);
  const unhealthy = getAqiAlertMeta(172);
  const severe = getAqiAlertMeta(235);

  assert.equal(good.level, 'good');
  assert.match(good.badgeClasses, /emerald/);
  assert.equal(moderate.level, 'moderate');
  assert.match(moderate.badgeClasses, /teal/);
  assert.equal(sensitive.level, 'sensitive');
  assert.match(sensitive.badgeClasses, /amber/);
  assert.equal(unhealthy.level, 'unhealthy');
  assert.match(unhealthy.badgeClasses, /orange/);
  assert.equal(severe.level, 'very-unhealthy');
  assert.match(severe.badgeClasses, /rose/);
});

test('buildWeeklyTrendSeries returns 7 days with indoor protected AQI below outdoor AQI', () => {
  const series = buildWeeklyTrendSeries(BASELINE_PLAN.localBriefing, 18);
  assert.equal(series.length, 7);
  for (const pt of series) {
    assert.ok(pt.day.length > 0);
    assert.ok(pt.outdoorAqi >= pt.indoorProtectedAqi);
    assert.ok(pt.windKmh > 0);
  }
});

test('isHazardousAqi and createHazardousSimulatedPlan trigger Hazardous level cleanly', () => {
  assert.equal(isHazardousAqi(299, 'Very Unhealthy'), false);
  assert.equal(isHazardousAqi(301, 'Very Unhealthy'), true);
  assert.equal(isHazardousAqi(240, 'Hazardous'), true);

  const hazardousMeta = getAqiAlertMeta(324);
  assert.equal(hazardousMeta.level, 'hazardous');
  assert.equal(hazardousMeta.label, 'Hazardous');

  const simulated = createHazardousSimulatedPlan(BASELINE_PLAN);
  assert.equal(simulated.localBriefing.city, BASELINE_PLAN.localBriefing.city);
  assert.ok(simulated.localBriefing.aqiEstimate >= 300);
  assert.equal(simulated.localBriefing.aqiCategory, 'Hazardous');
  assert.ok(
    simulated.localBriefing.weeklyTrend[0].outdoorAqi ===
      simulated.localBriefing.aqiEstimate
  );
});

test('resolveAssistantModeConfig assigns role instructions and free-tier Gemini models', () => {
  const fast = resolveAssistantModeConfig('fast');
  const general = resolveAssistantModeConfig('general');
  const complex = resolveAssistantModeConfig('complex');
  const deep = resolveAssistantModeConfig('deep');

  assert.equal(fast.model, 'gemini-3.1-flash-lite');
  assert.equal(fast.thinkingLevel, ThinkingLevel.MINIMAL);
  assert.equal(general.model, 'gemini-4-hydrogen');
  assert.equal(general.thinkingLevel, ThinkingLevel.LOW);
  assert.equal(complex.model, 'gemini-4-hydrogen');
  assert.equal(complex.thinkingLevel, ThinkingLevel.HIGH);
  assert.equal(deep.model, 'gemini-4-hydrogen');
  assert.equal(deep.thinkingLevel, ThinkingLevel.XHIGH);
  assert.notEqual(fast.systemInstruction, deep.systemInstruction);
});

test('sanitizeChatPayload mode allowlist and sanitizeLiveVoiceContext work cleanly', () => {
  const withDeep = sanitizeChatPayload({
    message: 'Calculate CADR needed for 35m2 room',
    profile: { city: 'Bengaluru' },
    mode: 'deep',
  });
  assert.equal(withDeep.ok, true);
  if (withDeep.ok) {
    assert.equal(withDeep.data.mode, 'deep');
  }

  const withInvalidMode = sanitizeChatPayload({
    message: 'Quick check',
    profile: { city: 'Bengaluru' },
    mode: 'unknown-mode',
  });
  assert.equal(withInvalidMode.ok, true);
  if (withInvalidMode.ok) {
    assert.equal(withInvalidMode.data.mode, 'general');
  }

  const liveCtx = sanitizeLiveVoiceContext({
    city: 'Bengaluru\u0000',
    aqiEstimate: 999,
    pm25EstimateUg: 62.45,
    sensitivity: 'asthma-pediatric',
  });
  assert.equal(liveCtx.city, 'Bengaluru');
  assert.equal(liveCtx.aqiEstimate, 500);
  assert.equal(liveCtx.pm25EstimateUg, 62.5);
  assert.equal(liveCtx.sensitivity, 'asthma-pediatric');
});

test('PCM16 audio encoding, decoding, and 48kHz->16kHz downsampling preserve signal bounds', () => {
  const input48k = new Float32Array(480);
  for (let i = 0; i < input48k.length; i += 1) {
    input48k[i] = Math.sin((2 * Math.PI * i) / 48) * 0.5;
  }
  const downsampled = downsampleFloat32(input48k, 48000, 16000);
  assert.equal(downsampled.length, 160);

  const encoded = encodeFloat32ToPcm16Base64(downsampled);
  const decoded = decodePcm16Base64ToFloat32(encoded);
  assert.equal(decoded.length, downsampled.length);
  for (let i = 0; i < decoded.length; i += 1) {
    assert.ok(Math.abs(decoded[i] - downsampled[i]) < 0.001);
  }
});

test('validateHeatmapTileParams enforces mapType allowlist and zoom/coordinate bounds', () => {
  assert.equal(GMP_SOLUTION_ID, 'gmp_mcp_codeassist_v1_aistudio');

  const valid = validateHeatmapTileParams({
    mapType: 'US_AQI',
    z: '11',
    x: '1465',
    y: '949',
  });
  assert.equal(valid.ok, true);

  const badType = validateHeatmapTileParams({
    mapType: 'UNKNOWN_LAYER',
    z: '4',
    x: '2',
    y: '3',
  });
  assert.equal(badType.ok, false);

  const outOfRangeZoom = validateHeatmapTileParams({
    mapType: 'US_AQI',
    z: '17',
    x: '0',
    y: '0',
  });
  assert.equal(outOfRangeZoom.ok, false);

  const outOfRangeCoord = validateHeatmapTileParams({
    mapType: 'UAQI_RED_GREEN',
    z: '2',
    x: '4',
    y: '1',
  });
  assert.equal(outOfRangeCoord.ok, false);
});

