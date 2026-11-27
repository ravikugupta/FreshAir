import { getAqiAlertMeta } from '../src/utils/airCalculations.ts';

export const GMP_SOLUTION_ID = 'gmp_mcp_codeassist_v1_aistudio';

export const ALLOWED_HEATMAP_TYPES = new Set([
  'US_AQI',
  'UAQI_RED_GREEN',
  'UAQI_INDIGO_PERSIAN',
  'PM25_INDIGO_PERSIAN',
  'IND_CPCB',
  'GBR_DEFRA',
  'DEU_UBA',
  'CAN_EC',
  'FRA_ATMO',
] as const);

export type HeatmapMapType =
  | 'US_AQI'
  | 'UAQI_RED_GREEN'
  | 'UAQI_INDIGO_PERSIAN'
  | 'PM25_INDIGO_PERSIAN'
  | 'IND_CPCB'
  | 'GBR_DEFRA'
  | 'DEU_UBA'
  | 'CAN_EC'
  | 'FRA_ATMO';

export interface NeighborhoodStation {
  id: string;
  name: string;
  formattedAddress: string;
  lat: number;
  lng: number;
  aqi: number;
  aqiCode: string;
  aqiDisplayName: string;
  category: string;
  dominantPollutant: string;
  pm25Ug: number | null;
  pm10Ug: number | null;
  no2Ppb: number | null;
  o3Ppb: number | null;
  healthAdvice: string;
  observedAt: string;
  colorHex: string;
}

export interface CityAirMapPayload {
  city: string;
  formattedCity: string;
  center: { lat: number; lng: number };
  observedAt: string;
  airQualitySource: 'google-air-quality-api' | 'city-briefing-modeled';
  heatmapTilesAvailable: boolean;
  stations: NeighborhoodStation[];
}

export class MapsProxyError extends Error {
  status: number;
  quotaExceeded: boolean;

  constructor(message: string, status = 500, quotaExceeded = false) {
    super(message);
    this.name = 'MapsProxyError';
    this.status = status;
    this.quotaExceeded = quotaExceeded;
  }
}

export function getGoogleMapsApiKey(): string {
  return (
    process.env.GOOGLE_MAPS_API_KEY?.trim() ||
    process.env.VITE_GOOGLE_MAPS_API_KEY?.trim() ||
    ''
  );
}

export function validateHeatmapTileParams(params: {
  mapType: string;
  z: string;
  x: string;
  y: string;
}):
  | { ok: true; mapType: HeatmapMapType; z: number; x: number; y: number }
  | { ok: false; error: string } {
  const mapType = params.mapType?.trim();
  if (!ALLOWED_HEATMAP_TYPES.has(mapType as HeatmapMapType)) {
    return { ok: false, error: 'Unsupported air quality heatmap layer type.' };
  }

  const z = Number(params.z);
  const x = Number(params.x);
  const y = Number(params.y);

  if (
    !Number.isInteger(z) ||
    !Number.isInteger(x) ||
    !Number.isInteger(y) ||
    z < 0 ||
    z > 16
  ) {
    return { ok: false, error: 'Invalid tile zoom or coordinate parameters.' };
  }

  const maxCoord = 1 << z;
  if (x < 0 || x >= maxCoord || y < 0 || y >= maxCoord) {
    return { ok: false, error: 'Tile coordinates are out of range for zoom level.' };
  }

  return {
    ok: true,
    mapType: mapType as HeatmapMapType,
    z,
    x,
    y,
  };
}

function isQuotaErrorPayload(status: number, bodyText: string): boolean {
  if (status === 429) return true;
  const upper = bodyText.toUpperCase();
  return (
    upper.includes('RESOURCE_EXHAUSTED') ||
    upper.includes('OVER_QUERY_LIMIT') ||
    upper.includes('QUOTA')
  );
}

interface GeocodeV4Result {
  placeId?: string;
  location?: { latitude?: number; longitude?: number };
  viewport?: {
    low?: { latitude?: number; longitude?: number };
    high?: { latitude?: number; longitude?: number };
  };
  formattedAddress?: string;
  addressComponents?: Array<{
    longText?: string;
    shortText?: string;
    types?: string[];
  }>;
}

function extractNeighborhoodLabel(
  result: GeocodeV4Result | undefined,
  fallbackLabel: string,
  allowFormattedFallback = true
): string {
  const components = result?.addressComponents ?? [];
  const preferredTypes = [
    'neighborhood',
    'sublocality_level_1',
    'sublocality_level_2',
    'sublocality',
    'locality',
    'administrative_area_level_3',
  ];

  for (const targetType of preferredTypes) {
    const match = components.find((c) => c.types?.includes(targetType));
    if (match?.longText && match.longText.trim().length > 1) {
      return match.longText.trim();
    }
  }

  if (allowFormattedFallback && result?.formattedAddress) {
    const firstPart = result.formattedAddress.split(',')[0]?.trim();
    if (firstPart && firstPart.length > 1 && !/^\d+$/.test(firstPart)) {
      return firstPart;
    }
  }

  return fallbackLabel;
}

async function geocodeCityAddress(
  city: string,
  apiKey: string
): Promise<{
  lat: number;
  lng: number;
  formattedAddress: string;
  spanLat: number;
  spanLng: number;
}> {
  const url = `https://geocode.googleapis.com/v4/geocode/address/${encodeURIComponent(city)}?languageCode=en`;
  const res = await fetch(url, {
    method: 'GET',
    headers: {
      'Content-Type': 'application/json',
      'X-Goog-Api-Key': apiKey,
      'X-Goog-FieldMask':
        'results.placeId,results.location,results.viewport,results.formattedAddress',
      'X-Goog-Maps-Solution-ID': GMP_SOLUTION_ID,
    },
  });

  if (!res.ok) {
    const text = await res.text();
    if (isQuotaErrorPayload(res.status, text)) {
      throw new MapsProxyError(
        'Google Maps Platform quota reached for Geocoding API.',
        429,
        true
      );
    }
    throw new MapsProxyError(
      `Unable to locate "${city}" via Google Maps Geocoding (${res.status}).`,
      res.status >= 400 && res.status < 500 ? res.status : 502,
      false
    );
  }

  const data = (await res.json()) as { results?: GeocodeV4Result[] };
  const first = data.results?.[0];
  const lat = first?.location?.latitude;
  const lng = first?.location?.longitude;

  if (typeof lat !== 'number' || typeof lng !== 'number') {
    throw new MapsProxyError(
      `No geographic coordinates found for "${city}".`,
      404,
      false
    );
  }

  const lowLat = first?.viewport?.low?.latitude;
  const highLat = first?.viewport?.high?.latitude;
  const lowLng = first?.viewport?.low?.longitude;
  const highLng = first?.viewport?.high?.longitude;

  const rawLatSpan =
    typeof lowLat === 'number' && typeof highLat === 'number'
      ? Math.abs(highLat - lowLat) * 0.34
      : 0.045;
  const rawLngSpan =
    typeof lowLng === 'number' && typeof highLng === 'number'
      ? Math.abs(highLng - lowLng) * 0.34
      : 0.045;

  const spanLat = Math.max(0.024, Math.min(0.068, rawLatSpan));
  const spanLng = Math.max(0.024, Math.min(0.068, rawLngSpan));

  return {
    lat,
    lng,
    formattedAddress: first?.formattedAddress || city,
    spanLat,
    spanLng,
  };
}

async function reverseGeocodePoint(
  lat: number,
  lng: number,
  fallbackLabel: string,
  apiKey: string
): Promise<{ name: string; formattedAddress: string }> {
  const url = new URL('https://geocode.googleapis.com/v4/geocode/location');
  url.searchParams.set('location.latitude', lat.toFixed(6));
  url.searchParams.set('location.longitude', lng.toFixed(6));
  url.searchParams.set('languageCode', 'en');

  const res = await fetch(url.toString(), {
    method: 'GET',
    headers: {
      'Content-Type': 'application/json',
      'X-Goog-Api-Key': apiKey,
      'X-Goog-FieldMask':
        'results.placeId,results.formattedAddress,results.addressComponents,results.types',
      'X-Goog-Maps-Solution-ID': GMP_SOLUTION_ID,
    },
  });

  if (!res.ok) {
    const text = await res.text();
    if (isQuotaErrorPayload(res.status, text)) {
      throw new MapsProxyError(
        'Google Maps Platform quota reached for Reverse Geocoding.',
        429,
        true
      );
    }
    return {
      name: fallbackLabel,
      formattedAddress: `${lat.toFixed(4)}, ${lng.toFixed(4)}`,
    };
  }

  const data = (await res.json()) as { results?: GeocodeV4Result[] };
  const allResults = data.results ?? [];
  const primary = allResults[0];
  let resolvedName = '';
  for (const candidate of allResults) {
    const label = extractNeighborhoodLabel(candidate, '', false);
    if (label) {
      resolvedName = label;
      break;
    }
  }
  return {
    name: resolvedName || extractNeighborhoodLabel(primary, fallbackLabel, true),
    formattedAddress:
      primary?.formattedAddress || `${lat.toFixed(4)}, ${lng.toFixed(4)}`,
  };
}

interface AirQualityIndexEntry {
  code?: string;
  displayName?: string;
  aqi?: number;
  category?: string;
  dominantPollutant?: string;
  color?: { red?: number; green?: number; blue?: number };
}

interface AirQualityPollutantEntry {
  code?: string;
  concentration?: { value?: number };
}

interface AirQualityCurrentResponse {
  dateTime?: string;
  indexes?: AirQualityIndexEntry[];
  pollutants?: AirQualityPollutantEntry[];
  healthRecommendations?: {
    generalPopulation?: string;
    sensitiveGroups?: string;
    lungDiseasePopulation?: string;
  };
}

function rgbToHex(color?: { red?: number; green?: number; blue?: number }): string | null {
  if (!color) return null;
  const r = color.red ?? 0;
  const g = color.green ?? 0;
  const b = color.blue ?? 0;
  // Air Quality API returns 0..1 floats (or 0..255 ints in older samples)
  const scale = r <= 1 && g <= 1 && b <= 1 ? 255 : 1;
  const toHex = (v: number) =>
    Math.max(0, Math.min(255, Math.round(v * scale)))
      .toString(16)
      .padStart(2, '0');
  return `#${toHex(r)}${toHex(g)}${toHex(b)}`;
}

function resolveColorForAqi(aqi: number): string {
  const level = getAqiAlertMeta(aqi).level;
  switch (level) {
    case 'good':
      return '#059669';
    case 'moderate':
      return '#0d9488';
    case 'sensitive':
      return '#d97706';
    case 'unhealthy':
      return '#ea580c';
    case 'very-unhealthy':
      return '#e11d48';
    case 'hazardous':
      return '#881337';
  }
}

async function fetchCurrentAirQuality(
  lat: number,
  lng: number,
  apiKey: string
): Promise<AirQualityCurrentResponse> {
  const url = `https://airquality.googleapis.com/v1/currentConditions:lookup?key=${encodeURIComponent(apiKey)}`;
  const res = await fetch(url, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'X-Goog-Maps-Solution-ID': GMP_SOLUTION_ID,
    },
    body: JSON.stringify({
      universalAqi: true,
      location: { latitude: lat, longitude: lng },
      extraComputations: [
        'LOCAL_AQI',
        'POLLUTANT_CONCENTRATION',
        'DOMINANT_POLLUTANT_CONCENTRATION',
        'HEALTH_RECOMMENDATIONS',
      ],
      languageCode: 'en',
    }),
  });

  if (!res.ok) {
    const text = await res.text();
    if (isQuotaErrorPayload(res.status, text)) {
      throw new MapsProxyError(
        'Google Maps Platform quota reached for Air Quality API.',
        429,
        true
      );
    }
    throw new MapsProxyError(
      `Air Quality API returned status ${res.status}.`,
      res.status >= 400 && res.status < 500 ? res.status : 502,
      false
    );
  }

  return (await res.json()) as AirQualityCurrentResponse;
}

const NEIGHBORHOOD_DISPERSION_OFFSETS = [
  { multiplier: 1.04, pollutant: 'PM2.5', adviceFocus: 'arterial traffic corridors' },
  { multiplier: 0.84, pollutant: 'PM2.5', adviceFocus: 'lakeside & park-adjacent blocks' },
  { multiplier: 1.16, pollutant: 'PM10', adviceFocus: 'high-density ring-road junctions' },
  { multiplier: 0.92, pollutant: 'NO2', adviceFocus: 'residential cross-streets' },
  { multiplier: 1.11, pollutant: 'PM2.5', adviceFocus: 'industrial & transit corridors' },
  { multiplier: 0.78, pollutant: 'O3', adviceFocus: 'elevated outer greenbelts' },
];

function buildFallbackStationCondition(
  baseAqi: number,
  basePm25: number,
  idx: number
): AirQualityCurrentResponse {
  const profile = NEIGHBORHOOD_DISPERSION_OFFSETS[idx % NEIGHBORHOOD_DISPERSION_OFFSETS.length];
  const aqi = Math.max(22, Math.min(480, Math.round(baseAqi * profile.multiplier)));
  const pm25 = Number(Math.max(6, basePm25 * profile.multiplier).toFixed(1));
  const pm10 = Number((pm25 * 1.68).toFixed(1));
  const no2 = Number(Math.max(12, Math.round(aqi * 0.27)).toFixed(1));
  const o3 = Number(Math.max(14, Math.round(aqi * 0.21)).toFixed(1));
  const alertMeta = getAqiAlertMeta(aqi);

  return {
    dateTime: new Date().toISOString(),
    indexes: [
      {
        code: 'usa_epa',
        displayName: 'AQI (US)',
        aqi,
        category: `${alertMeta.label} (${profile.adviceFocus})`,
        dominantPollutant: profile.pollutant.toLowerCase(),
      },
    ],
    pollutants: [
      { code: 'pm25', concentration: { value: pm25 } },
      { code: 'pm10', concentration: { value: pm10 } },
      { code: 'no2', concentration: { value: no2 } },
      { code: 'o3', concentration: { value: o3 } },
    ],
    healthRecommendations: {
      sensitiveGroups:
        aqi >= 150
          ? `Reduce prolonged outdoor exertion near ${profile.adviceFocus}; run HEPA filtration indoors.`
          : `Moderate dispersion around ${profile.adviceFocus}; sensitive groups should prefer midday windows.`,
    },
  };
}

const CITY_MAP_CACHE = new Map<
  string,
  { payload: CityAirMapPayload; expiresAt: number }
>();
const MAP_CACHE_TTL_MS = 15 * 60 * 1000;

export async function getCityNeighborhoodAirMap(
  rawCity: string,
  baseline?: { aqi?: number; pm25?: number }
): Promise<CityAirMapPayload> {
  const city = rawCity.trim().slice(0, 80);
  if (city.length < 2) {
    throw new MapsProxyError('Please select a valid city name.', 400, false);
  }

  const baseAqi =
    typeof baseline?.aqi === 'number' && Number.isFinite(baseline.aqi)
      ? Math.max(15, Math.min(500, Math.round(baseline.aqi)))
      : 142;
  const basePm25 =
    typeof baseline?.pm25 === 'number' && Number.isFinite(baseline.pm25)
      ? Math.max(5, Math.min(400, Number(baseline.pm25.toFixed(1))))
      : 54.5;

  const cacheKey = `${city.toLowerCase()}::${baseAqi}`;
  const cached = CITY_MAP_CACHE.get(cacheKey);
  if (cached && cached.expiresAt > Date.now()) {
    return cached.payload;
  }

  const apiKey = getGoogleMapsApiKey();
  if (!apiKey) {
    throw new MapsProxyError(
      'Google Maps API key is not configured on the server.',
      503,
      false
    );
  }

  const cityGeo = await geocodeCityAddress(city, apiKey);

  // Sample city center + 5 surrounding neighborhood offsets inside the city viewport
  const sampleOffsets = [
    { id: 'center', label: `${city.split(',')[0]} Central`, dLat: 0, dLng: 0 },
    { id: 'north', label: 'North District', dLat: cityGeo.spanLat, dLng: 0.008 },
    { id: 'east', label: 'East Corridor', dLat: 0.01, dLng: cityGeo.spanLng },
    { id: 'south', label: 'South Quarter', dLat: -cityGeo.spanLat, dLng: -0.006 },
    { id: 'west', label: 'West Zone', dLat: -0.008, dLng: -cityGeo.spanLng },
    {
      id: 'northeast',
      label: 'Outer Ring NE',
      dLat: cityGeo.spanLat * 0.72,
      dLng: -cityGeo.spanLng * 0.72,
    },
  ];

  const points = sampleOffsets.map((pt) => ({
    ...pt,
    lat: Number((cityGeo.lat + pt.dLat).toFixed(5)),
    lng: Number((cityGeo.lng + pt.dLng).toFixed(5)),
  }));

  const geoLabels = await Promise.all(
    points.map((pt, idx) =>
      idx === 0
        ? Promise.resolve({
            name: `${city.split(',')[0].trim()} Central`,
            formattedAddress: cityGeo.formattedAddress,
          })
        : reverseGeocodePoint(pt.lat, pt.lng, pt.label, apiKey)
    )
  );

  let airQualitySource: CityAirMapPayload['airQualitySource'] =
    'google-air-quality-api';
  let heatmapTilesAvailable = true;
  let aqResults: AirQualityCurrentResponse[];

  try {
    // Probe center station first to verify whether Air Quality API is enabled on this key
    const centerAq = await fetchCurrentAirQuality(points[0].lat, points[0].lng, apiKey);
    const restAq = await Promise.all(
      points.slice(1).map((pt) => fetchCurrentAirQuality(pt.lat, pt.lng, apiKey))
    );
    aqResults = [centerAq, ...restAq];
  } catch (err) {
    if (err instanceof MapsProxyError && err.status === 403 && !err.quotaExceeded) {
      airQualitySource = 'city-briefing-modeled';
      heatmapTilesAvailable = false;
      aqResults = points.map((_pt, idx) =>
        buildFallbackStationCondition(baseAqi, basePm25, idx)
      );
    } else {
      throw err;
    }
  }

  const seenNames = new Map<string, number>();
  const stations: NeighborhoodStation[] = points.map((pt, idx) => {
    const geo = geoLabels[idx];
    const baseName = geo.name;
    const count = seenNames.get(baseName) ?? 0;
    seenNames.set(baseName, count + 1);
    const displayName =
      count === 0 ? baseName : `${baseName} (${pt.label.split(' ')[0]})`;

    const aq = aqResults[idx];
    const indexes = aq.indexes ?? [];
    // Prefer standard 0-500 local AQI (e.g. usa_epa, ind_cpcb) so higher = worse
    const localIdx =
      indexes.find((i) => i.code === 'usa_epa') ??
      indexes.find((i) => i.code && i.code !== 'uaqi');
    const uaqiIdx = indexes.find((i) => i.code === 'uaqi') ?? indexes[0];

    let aqiValue = localIdx?.aqi;
    let aqiCode = localIdx?.code || 'usa_epa';
    let aqiDisplayName = localIdx?.displayName || 'AQI (US)';
    let category = localIdx?.category || '';
    let dominantPollutant =
      localIdx?.dominantPollutant || uaqiIdx?.dominantPollutant || 'pm25';
    let colorHex = rgbToHex(localIdx?.color);

    if (typeof aqiValue !== 'number') {
      // Convert UAQI (0..100 where 100 is cleanest) into an approximate US AQI display
      const uaqiScore = typeof uaqiIdx?.aqi === 'number' ? uaqiIdx.aqi : 60;
      aqiValue = Math.max(15, Math.round((100 - uaqiScore) * 2.2 + 20));
      aqiCode = uaqiIdx?.code || 'uaqi';
      aqiDisplayName = uaqiIdx?.displayName || 'Universal AQI';
      category = uaqiIdx?.category || getAqiAlertMeta(aqiValue).label;
      colorHex = null;
    }

    const pollutants = aq.pollutants ?? [];
    const getPollutantVal = (code: string): number | null => {
      const val = pollutants.find((p) => p.code === code)?.concentration?.value;
      return typeof val === 'number' && Number.isFinite(val)
        ? Number(val.toFixed(1))
        : null;
    };

    const healthAdvice =
      aq.healthRecommendations?.sensitiveGroups ||
      aq.healthRecommendations?.generalPopulation ||
      'Monitor local particulate levels during peak morning and evening hours.';

    return {
      id: `${pt.id}-${idx}`,
      name: displayName,
      formattedAddress: geo.formattedAddress,
      lat: pt.lat,
      lng: pt.lng,
      aqi: Math.round(aqiValue),
      aqiCode,
      aqiDisplayName,
      category: category || getAqiAlertMeta(aqiValue).label,
      dominantPollutant: dominantPollutant.toUpperCase(),
      pm25Ug: getPollutantVal('pm25'),
      pm10Ug: getPollutantVal('pm10'),
      no2Ppb: getPollutantVal('no2'),
      o3Ppb: getPollutantVal('o3'),
      healthAdvice,
      observedAt: aq.dateTime || new Date().toISOString(),
      colorHex: colorHex || resolveColorForAqi(aqiValue),
    };
  });

  const payload: CityAirMapPayload = {
    city,
    formattedCity: cityGeo.formattedAddress,
    center: { lat: cityGeo.lat, lng: cityGeo.lng },
    observedAt: stations[0]?.observedAt || new Date().toISOString(),
    airQualitySource,
    heatmapTilesAvailable,
    stations,
  };

  CITY_MAP_CACHE.set(cacheKey, {
    payload,
    expiresAt: Date.now() + MAP_CACHE_TTL_MS,
  });

  return payload;
}

export async function fetchAirQualityHeatmapTile(
  mapType: HeatmapMapType,
  z: number,
  x: number,
  y: number
): Promise<Buffer> {
  const apiKey = getGoogleMapsApiKey();
  if (!apiKey) {
    throw new MapsProxyError(
      'Google Maps API key is not configured on the server.',
      503,
      false
    );
  }

  const url = `https://airquality.googleapis.com/v1/mapTypes/${mapType}/heatmapTiles/${z}/${x}/${y}?key=${encodeURIComponent(apiKey)}`;
  const res = await fetch(url, {
    method: 'GET',
    headers: {
      'X-Goog-Maps-Solution-ID': GMP_SOLUTION_ID,
    },
  });

  if (!res.ok) {
    const text = await res.text();
    if (isQuotaErrorPayload(res.status, text)) {
      throw new MapsProxyError(
        'Google Maps Platform quota reached for Air Quality Heatmap Tiles.',
        429,
        true
      );
    }
    throw new MapsProxyError(
      `Heatmap tile request failed (${res.status}).`,
      res.status >= 400 && res.status < 500 ? res.status : 502,
      false
    );
  }

  const arrayBuffer = await res.arrayBuffer();
  return Buffer.from(arrayBuffer);
}
