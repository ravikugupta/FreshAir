import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  APILoadingStatus,
  APIProvider,
  AdvancedMarker,
  InfoWindow,
  Map as GoogleMap,
  useAdvancedMarkerRef,
  useApiLoadingStatus,
  useMap,
} from '@vis.gl/react-google-maps';
import {
  AlertTriangle,
  Layers,
  Loader2,
  MapPin,
  RefreshCw,
  ShieldAlert,
} from 'lucide-react';
import { getAqiAlertMeta } from '../utils/airCalculations.ts';

export type MapViewMode = 'sensors' | 'heatmap';
export type HeatmapPalette = 'US_AQI' | 'UAQI_RED_GREEN' | 'PM25_INDIGO_PERSIAN';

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
  airQualitySource?: 'google-air-quality-api' | 'city-briefing-modeled';
  heatmapTilesAvailable?: boolean;
  stations: NeighborhoodStation[];
}

interface InteractiveMapSectionProps {
  city: string;
  neighborhood?: string;
  aqiEstimate?: number;
  pm25EstimateUg?: number;
}

const HEATMAP_OPTIONS: Array<{ id: HeatmapPalette; label: string }> = [
  { id: 'US_AQI', label: 'US AQI Spectrum' },
  { id: 'UAQI_RED_GREEN', label: 'Universal AQI' },
  { id: 'PM25_INDIGO_PERSIAN', label: 'PM2.5 Density' },
];

const AQI_LEGEND_BANDS = [
  { label: '0–50 Good', swatch: 'bg-emerald-600' },
  { label: '51–100 Moderate', swatch: 'bg-teal-600' },
  { label: '101–150 Sensitive', swatch: 'bg-amber-500' },
  { label: '151–200 Unhealthy', swatch: 'bg-orange-600' },
  { label: '201–300 Very Unhealthy', swatch: 'bg-rose-600' },
  { label: '301+ Hazardous', swatch: 'bg-rose-950' },
];

function getHeatmapRgba(
  aqi: number,
  palette: HeatmapPalette
): { inner: string; mid: string; outer: string } {
  if (palette === 'PM25_INDIGO_PERSIAN') {
    if (aqi >= 200) {
      return {
        inner: 'rgba(136, 19, 55, 0.85)',
        mid: 'rgba(190, 24, 93, 0.45)',
        outer: 'rgba(190, 24, 93, 0)',
      };
    }
    if (aqi >= 130) {
      return {
        inner: 'rgba(126, 34, 206, 0.82)',
        mid: 'rgba(168, 85, 247, 0.42)',
        outer: 'rgba(168, 85, 247, 0)',
      };
    }
    return {
      inner: 'rgba(67, 56, 202, 0.78)',
      mid: 'rgba(99, 102, 241, 0.36)',
      outer: 'rgba(99, 102, 241, 0)',
    };
  }

  if (aqi >= 300) {
    return {
      inner: 'rgba(136, 19, 55, 0.88)',
      mid: 'rgba(190, 18, 60, 0.48)',
      outer: 'rgba(190, 18, 60, 0)',
    };
  }
  if (aqi >= 200) {
    return {
      inner: 'rgba(225, 29, 72, 0.84)',
      mid: 'rgba(244, 63, 94, 0.42)',
      outer: 'rgba(244, 63, 94, 0)',
    };
  }
  if (aqi >= 150) {
    return {
      inner: 'rgba(234, 88, 12, 0.82)',
      mid: 'rgba(249, 115, 22, 0.4)',
      outer: 'rgba(249, 115, 22, 0)',
    };
  }
  if (aqi >= 100) {
    return {
      inner: 'rgba(217, 119, 6, 0.8)',
      mid: 'rgba(245, 158, 11, 0.38)',
      outer: 'rgba(245, 158, 11, 0)',
    };
  }
  if (aqi >= 51) {
    return {
      inner: 'rgba(13, 148, 136, 0.78)',
      mid: 'rgba(20, 184, 166, 0.36)',
      outer: 'rgba(20, 184, 166, 0)',
    };
  }
  return {
    inner: 'rgba(5, 150, 105, 0.75)',
    mid: 'rgba(16, 185, 129, 0.34)',
    outer: 'rgba(16, 185, 129, 0)',
  };
}

function latLngToWorldPixel(lat: number, lng: number, zoom: number) {
  const worldSize = 256 * Math.pow(2, zoom);
  const clampedLat = Math.max(-85, Math.min(85, lat));
  const sinLat = Math.sin((clampedLat * Math.PI) / 180);
  const x = ((lng + 180) / 360) * worldSize;
  const y =
    (0.5 - Math.log((1 + sinLat) / (1 - sinLat)) / (4 * Math.PI)) * worldSize;
  return { x, y };
}

function MapController({
  center,
  focusPosition,
  stations,
  heatmapTilesAvailable,
  showHeatmap,
  heatmapType,
  heatmapOpacity,
}: {
  center: { lat: number; lng: number };
  focusPosition: { lat: number; lng: number } | null;
  stations: NeighborhoodStation[];
  heatmapTilesAvailable: boolean;
  showHeatmap: boolean;
  heatmapType: HeatmapPalette;
  heatmapOpacity: number;
}) {
  const map = useMap();
  const apiStatus = useApiLoadingStatus();

  useEffect(() => {
    if (apiStatus === APILoadingStatus.AUTH_FAILURE) {
      window.dispatchEvent(new CustomEvent('gmp-quota-exceeded'));
    }
  }, [apiStatus]);

  useEffect(() => {
    if (!map) return;
    map.panTo(center);
    map.setZoom(11);
  }, [map, center.lat, center.lng]);

  useEffect(() => {
    if (!map || !focusPosition) return;
    map.panTo(focusPosition);
  }, [map, focusPosition]);

  useEffect(() => {
    if (!map || typeof google === 'undefined' || !google.maps) {
      return;
    }

    map.overlayMapTypes.clear();

    if (!showHeatmap) {
      return;
    }

    if (heatmapTilesAvailable && google.maps.ImageMapType) {
      const airQualityMapType = new google.maps.ImageMapType({
        getTileUrl: (coord, zoom) => {
          if (zoom < 0 || zoom > 16) {
            return null;
          }
          const numTiles = 1 << zoom;
          if (coord.y < 0 || coord.y >= numTiles) {
            return null;
          }
          const x = ((coord.x % numTiles) + numTiles) % numTiles;
          return `/api/maps/heatmap/${heatmapType}/${zoom}/${x}/${coord.y}`;
        },
        tileSize: new google.maps.Size(256, 256),
        maxZoom: 16,
        minZoom: 0,
        name: 'Air Quality Heatmap',
        opacity: heatmapOpacity,
      });

      map.overlayMapTypes.insertAt(0, airQualityMapType);
    } else {
      // Custom 256x256 Mercator Gaussian AQI MapType overlay anchored to geocoded stations
      const canvasHeatmapType: google.maps.MapType = {
        tileSize: new google.maps.Size(256, 256),
        maxZoom: 18,
        minZoom: 0,
        name: 'Neighborhood AQI Heat-Map',
        alt: 'Neighborhood AQI Heat-Map Overlay',
        projection: null,
        radius: 6378137,
        getTile: (coord, zoom, ownerDocument) => {
          const canvas = ownerDocument.createElement('canvas');
          canvas.width = 256;
          canvas.height = 256;
          canvas.style.opacity = String(heatmapOpacity);
          const ctx = canvas.getContext('2d');
          if (!ctx || !coord) return canvas;

          const tileOriginX = coord.x * 256;
          const tileOriginY = coord.y * 256;

          for (const station of stations) {
            const worldPt = latLngToWorldPixel(station.lat, station.lng, zoom);
            const px = worldPt.x - tileOriginX;
            const py = worldPt.y - tileOriginY;
            const metersPerPx =
              (156543.03392 * Math.cos((station.lat * Math.PI) / 180)) /
              Math.pow(2, zoom);
            const radiusPx = Math.max(44, Math.min(260, 4800 / metersPerPx));

            if (
              px + radiusPx < 0 ||
              px - radiusPx > 256 ||
              py + radiusPx < 0 ||
              py - radiusPx > 256
            ) {
              continue;
            }

            const colors = getHeatmapRgba(station.aqi, heatmapType);
            const gradient = ctx.createRadialGradient(px, py, 0, px, py, radiusPx);
            gradient.addColorStop(0, colors.inner);
            gradient.addColorStop(0.45, colors.mid);
            gradient.addColorStop(1, colors.outer);
            ctx.fillStyle = gradient;
            ctx.beginPath();
            ctx.arc(px, py, radiusPx, 0, Math.PI * 2);
            ctx.fill();
          }

          return canvas;
        },
        releaseTile: () => {},
      };

      map.overlayMapTypes.insertAt(0, canvasHeatmapType);
    }

    return () => {
      map.overlayMapTypes.clear();
    };
  }, [
    map,
    showHeatmap,
    heatmapTilesAvailable,
    heatmapType,
    heatmapOpacity,
    stations,
  ]);

  return null;
}

function NeighborhoodMarker({
  station,
  isSelected,
  baseZIndex,
  onRegisterMarker,
  onSelect,
}: {
  station: NeighborhoodStation;
  isSelected: boolean;
  baseZIndex: number;
  onRegisterMarker: (
    id: string,
    marker: google.maps.marker.AdvancedMarkerElement | null
  ) => void;
  onSelect: (
    station: NeighborhoodStation,
    marker: google.maps.marker.AdvancedMarkerElement | null
  ) => void;
}) {
  const [markerRef, marker] = useAdvancedMarkerRef();
  const alertMeta = getAqiAlertMeta(station.aqi);

  const combinedRef = useCallback(
    (node: google.maps.marker.AdvancedMarkerElement | null) => {
      markerRef(node);
      onRegisterMarker(station.id, node);
    },
    [markerRef, onRegisterMarker, station.id]
  );

  return (
    <AdvancedMarker
      ref={combinedRef}
      position={{ lat: station.lat, lng: station.lng }}
      zIndex={isSelected ? 1000 : baseZIndex}
      title={`${station.name}: AQI ${station.aqi} (${station.category})`}
      onClick={() => onSelect(station, marker)}
    >
      <div
        className={`flex items-center gap-1.5 px-2.5 py-1 rounded-lg border shadow-md text-xs transition-transform ${
          isSelected
            ? 'scale-110 ring-2 ring-slate-900 bg-slate-900 text-white border-white'
            : 'bg-white text-slate-900 border-slate-300 hover:scale-105'
        }`}
      >
        <span
          className={`w-2 h-2 rounded-xs shrink-0 ${alertMeta.accentBarClass}`}
          aria-hidden="true"
        />
        <span className="font-mono font-bold tabular-nums">{station.aqi}</span>
        <span
          className={`max-w-[96px] truncate font-medium ${
            isSelected ? 'text-slate-100' : 'text-slate-700'
          }`}
        >
          {station.name}
        </span>
      </div>
    </AdvancedMarker>
  );
}

export function InteractiveMapSection({
  city,
  neighborhood,
  aqiEstimate,
  pm25EstimateUg,
}: InteractiveMapSectionProps) {
  const envKey = (import.meta.env.VITE_GOOGLE_MAPS_API_KEY as string | undefined)?.trim() || '';
  const [apiKey, setApiKey] = useState<string>(envKey);
  const [keyLoading, setKeyLoading] = useState<boolean>(!envKey);

  const [viewMode, setViewMode] = useState<MapViewMode>('sensors');
  const [overlayPinsOnHeatmap, setOverlayPinsOnHeatmap] = useState<boolean>(false);
  const [heatmapType, setHeatmapType] = useState<HeatmapPalette>('US_AQI');
  const [heatmapOpacity, setHeatmapOpacity] = useState<number>(0.68);

  const [mapData, setMapData] = useState<CityAirMapPayload | null>(null);
  const [isLoading, setIsLoading] = useState<boolean>(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const [selectedStationId, setSelectedStationId] = useState<string | null>(null);
  const [selectedMarker, setSelectedMarker] =
    useState<google.maps.marker.AdvancedMarkerElement | null>(null);
  const [focusPosition, setFocusPosition] = useState<{ lat: number; lng: number } | null>(
    null
  );

  // Use plain object dictionary to avoid any global Map constructor shadowing
  const markerInstancesRef = useRef<
    Record<string, google.maps.marker.AdvancedMarkerElement | null>
  >({});

  const registerMarker = useCallback(
    (id: string, node: google.maps.marker.AdvancedMarkerElement | null) => {
      markerInstancesRef.current[id] = node;
    },
    []
  );

  useEffect(() => {
    if (envKey) {
      setApiKey(envKey);
      setKeyLoading(false);
      return;
    }

    let cancelled = false;
    setKeyLoading(true);

    fetch('/api/maps/config')
      .then(async (res) => {
        if (res.status === 429) {
          window.dispatchEvent(new CustomEvent('gmp-quota-exceeded'));
        }
        return res.json();
      })
      .then((data: { apiKey?: string }) => {
        if (!cancelled && typeof data.apiKey === 'string') {
          setApiKey(data.apiKey.trim());
        }
      })
      .catch(() => {
        // Handled by empty apiKey UI state
      })
      .finally(() => {
        if (!cancelled) setKeyLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [envKey]);

  const loadCityAirMap = useCallback(
    async (targetCity: string, baseAqi?: number, basePm25?: number) => {
      setIsLoading(true);
      setErrorMessage(null);
      setSelectedStationId(null);
      setSelectedMarker(null);
      setFocusPosition(null);

      try {
        const params = new URLSearchParams({ city: targetCity });
        if (typeof baseAqi === 'number') params.set('aqi', String(baseAqi));
        if (typeof basePm25 === 'number') params.set('pm25', String(basePm25));

        const res = await fetch(`/api/maps/neighborhoods?${params.toString()}`);
        const data = (await res.json()) as {
          mapData?: CityAirMapPayload;
          error?: string;
          quotaExceeded?: boolean;
        };

        if (
          res.status === 429 ||
          data.quotaExceeded ||
          (typeof data.error === 'string' &&
            (data.error.includes('RESOURCE_EXHAUSTED') ||
              data.error.includes('OVER_QUERY_LIMIT')))
        ) {
          window.dispatchEvent(new CustomEvent('gmp-quota-exceeded'));
        }

        if (!res.ok || !data.mapData) {
          throw new Error(
            data.error ||
              `Unable to load neighborhood air quality sensors for ${targetCity}.`
          );
        }

        setMapData(data.mapData);
        const firstStation = data.mapData.stations?.[0];
        if (firstStation) {
          setSelectedStationId(firstStation.id);
        }
      } catch (err) {
        setErrorMessage(
          err instanceof Error
            ? err.message
            : 'Unable to fetch neighborhood air quality readings.'
        );
      } finally {
        setIsLoading(false);
      }
    },
    []
  );

  useEffect(() => {
    void loadCityAirMap(city, aqiEstimate, pm25EstimateUg);
  }, [city, aqiEstimate, pm25EstimateUg, loadCityAirMap]);

  const stationsSorted = useMemo(() => {
    const list = mapData?.stations ?? [];
    // Sort highest latitude first so southern markers render cleanly in front
    return [...list].sort((a, b) => b.lat - a.lat);
  }, [mapData]);

  const selectedStation = useMemo(
    () =>
      (mapData?.stations ?? []).find((s) => s.id === selectedStationId) ?? null,
    [mapData, selectedStationId]
  );

  const handleSelectStation = useCallback(
    (
      station: NeighborhoodStation,
      marker?: google.maps.marker.AdvancedMarkerElement | null
    ) => {
      setSelectedStationId(station.id);
      setFocusPosition({ lat: station.lat, lng: station.lng });
      const resolvedMarker =
        marker ?? markerInstancesRef.current[station.id] ?? null;
      setSelectedMarker(resolvedMarker);
      if (viewMode === 'heatmap' && !overlayPinsOnHeatmap) {
        setOverlayPinsOnHeatmap(true);
      }
    },
    [viewMode, overlayPinsOnHeatmap]
  );

  const showSensorMarkers =
    viewMode === 'sensors' || (viewMode === 'heatmap' && overlayPinsOnHeatmap);
  const showHeatmapLayer = viewMode === 'heatmap';

  const summaryStats = useMemo(() => {
    const list = mapData?.stations ?? [];
    if (list.length === 0) return null;
    const aqis = list.map((s) => s.aqi);
    const highest = list.reduce((a, b) => (b.aqi > a.aqi ? b : a), list[0]);
    const cleanest = list.reduce((a, b) => (b.aqi < a.aqi ? b : a), list[0]);
    const avg = Math.round(aqis.reduce((sum, v) => sum + v, 0) / aqis.length);
    return { highest, cleanest, avg };
  }, [mapData]);

  return (
    <div className="space-y-4">
      {/* Header & View Mode Controls */}
      <div className="bg-white border border-slate-200 rounded-xl p-4 sm:p-5 flex flex-col gap-4">
        <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-3">
          <div>
            <h2 className="font-display text-lg font-semibold text-slate-900">
              Neighborhood AQI Map · {city}
              {neighborhood ? ` (${neighborhood})` : ''}
            </h2>
            <p className="text-xs text-slate-600 mt-0.5">
              Compare real-time air quality sensors across {city} districts or overlay live Air Quality heatmap tiles.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {/* View Mode Toggle: Sensor Locations vs Heat-Map View */}
            <div
              role="group"
              aria-label="Map visualization mode"
              className="inline-flex bg-slate-100 p-1 rounded-lg border border-slate-200"
            >
              <button
                type="button"
                onClick={() => setViewMode('sensors')}
                aria-pressed={viewMode === 'sensors'}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-md transition-colors cursor-pointer ${
                  viewMode === 'sensors'
                    ? 'bg-white text-teal-900 shadow-xs border border-slate-200'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <MapPin className="w-3.5 h-3.5 text-teal-700" aria-hidden="true" />
                <span>Sensor Locations</span>
              </button>
              <button
                type="button"
                onClick={() => setViewMode('heatmap')}
                aria-pressed={viewMode === 'heatmap'}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-md transition-colors cursor-pointer ${
                  viewMode === 'heatmap'
                    ? 'bg-white text-teal-900 shadow-xs border border-slate-200'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <Layers className="w-3.5 h-3.5 text-teal-700" aria-hidden="true" />
                <span>Heat-Map View</span>
              </button>
            </div>

            <button
              type="button"
              disabled={isLoading}
              onClick={() => void loadCityAirMap(city, aqiEstimate, pm25EstimateUg)}
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-700 bg-white hover:bg-slate-50 disabled:opacity-60 border border-slate-300 rounded-lg transition-colors cursor-pointer"
            >
              <RefreshCw
                className={`w-3.5 h-3.5 ${isLoading ? 'animate-spin' : ''}`}
                aria-hidden="true"
              />
              <span>Refresh Sensors</span>
            </button>
          </div>
        </div>

        {/* Heat-Map Specific Toolbar */}
        {showHeatmapLayer && (
          <div className="flex flex-wrap items-center justify-between gap-3 pt-3 border-t border-slate-100 text-xs">
            <div className="flex flex-wrap items-center gap-2">
              <span className="font-medium text-slate-700">Heatmap Layer:</span>
              {HEATMAP_OPTIONS.map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setHeatmapType(opt.id)}
                  className={`px-2.5 py-1 rounded-md font-medium border transition-colors cursor-pointer ${
                    heatmapType === opt.id
                      ? 'bg-teal-50 text-teal-900 border-teal-300'
                      : 'bg-white text-slate-600 border-slate-200 hover:text-slate-900'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>

            <div className="flex flex-wrap items-center gap-4">
              <label className="inline-flex items-center gap-2 text-slate-700">
                <span>Opacity</span>
                <input
                  type="range"
                  min={0.35}
                  max={0.85}
                  step={0.05}
                  value={heatmapOpacity}
                  onChange={(e) => setHeatmapOpacity(Number(e.target.value))}
                  className="w-24 accent-teal-700 cursor-pointer"
                />
                <span className="font-mono tabular-nums text-slate-600 w-9">
                  {Math.round(heatmapOpacity * 100)}%
                </span>
              </label>

              <label className="inline-flex items-center gap-1.5 text-slate-700 cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={overlayPinsOnHeatmap}
                  onChange={(e) => setOverlayPinsOnHeatmap(e.target.checked)}
                  className="rounded border-slate-300 accent-teal-700"
                />
                <span>Overlay sensor pins</span>
              </label>
            </div>
          </div>
        )}

        {/* Metro AQI Spread Summary */}
        {summaryStats && (
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-3 border-t border-slate-100 text-xs">
            <div className="bg-slate-50 rounded-lg px-3 py-2 flex items-center justify-between">
              <span className="text-slate-600">Metro Average</span>
              <span className="font-mono font-semibold text-slate-900 tabular-nums">
                AQI {summaryStats.avg}
              </span>
            </div>
            <div className="bg-slate-50 rounded-lg px-3 py-2 flex items-center justify-between">
              <span className="text-slate-600 truncate pr-2">
                Highest ({summaryStats.highest.name})
              </span>
              <span className="font-mono font-semibold text-rose-800 tabular-nums shrink-0">
                AQI {summaryStats.highest.aqi}
              </span>
            </div>
            <div className="bg-slate-50 rounded-lg px-3 py-2 flex items-center justify-between">
              <span className="text-slate-600 truncate pr-2">
                Cleanest ({summaryStats.cleanest.name})
              </span>
              <span className="font-mono font-semibold text-teal-800 tabular-nums shrink-0">
                AQI {summaryStats.cleanest.aqi}
              </span>
            </div>
          </div>
        )}
      </div>

      {errorMessage && (
        <div
          role="alert"
          className="p-3.5 text-sm text-rose-800 bg-rose-50 border border-rose-200 rounded-xl flex flex-wrap items-center justify-between gap-3"
        >
          <div className="flex items-start gap-2.5">
            <AlertTriangle className="w-4 h-4 text-rose-700 shrink-0 mt-0.5" aria-hidden="true" />
            <span>{errorMessage}</span>
          </div>
          <button
            type="button"
            onClick={() => void loadCityAirMap(city, aqiEstimate, pm25EstimateUg)}
            className="px-3 py-1.5 text-xs font-medium text-rose-900 bg-white border border-rose-300 hover:bg-rose-100 rounded-lg cursor-pointer"
          >
            Retry
          </button>
        </div>
      )}

      {/* Main Map + Neighborhood Sensors Split */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-stretch">
        <div className="lg:col-span-8 bg-white border border-slate-200 rounded-xl overflow-hidden flex flex-col">
          {/* Explicit height parent container prevents 0x0 collapse (CF2) */}
          <div className="relative h-[440px] sm:h-[500px] w-full bg-slate-100">
            {keyLoading || (isLoading && !mapData) ? (
              <div className="absolute inset-0 flex flex-col items-center justify-center gap-2 text-sm text-slate-600">
                <Loader2 className="w-6 h-6 text-teal-700 animate-spin" aria-hidden="true" />
                <span>Loading neighborhood air quality map for {city}...</span>
              </div>
            ) : !apiKey ? (
              <div className="absolute inset-0 flex flex-col items-center justify-center p-6 text-center text-sm text-slate-600">
                <ShieldAlert className="w-7 h-7 text-amber-600 mb-2" aria-hidden="true" />
                <p className="font-medium text-slate-900">
                  Google Maps API key unavailable
                </p>
                <p className="text-xs text-slate-500 mt-1 max-w-md">
                  Configure your Google Maps Platform API key in project secrets to display interactive neighborhood tiles and sensors.
                </p>
              </div>
            ) : mapData ? (
              <APIProvider apiKey={apiKey} libraries={['marker']} language="en">
                <GoogleMap
                  mapId="DEMO_MAP_ID"
                  defaultCenter={mapData.center}
                  defaultZoom={11}
                  gestureHandling="greedy"
                  mapTypeControl={false}
                  streetViewControl={false}
                  fullscreenControl={true}
                  internalUsageAttributionIds={['gmp_mcp_codeassist_v1_aistudio']}
                  style={{ width: '100%', height: '100%' }}
                >
                  <MapController
                    center={mapData.center}
                    focusPosition={focusPosition}
                    stations={mapData.stations}
                    heatmapTilesAvailable={Boolean(mapData.heatmapTilesAvailable)}
                    showHeatmap={showHeatmapLayer}
                    heatmapType={heatmapType}
                    heatmapOpacity={heatmapOpacity}
                  />

                  {showSensorMarkers &&
                    stationsSorted.map((station, index) => (
                      <NeighborhoodMarker
                        key={station.id}
                        station={station}
                        isSelected={selectedStationId === station.id}
                        baseZIndex={index + 1}
                        onRegisterMarker={registerMarker}
                        onSelect={handleSelectStation}
                      />
                    ))}

                  {showSensorMarkers && selectedStation && (
                    <InfoWindow
                      anchor={selectedMarker ?? undefined}
                      position={
                        selectedMarker
                          ? undefined
                          : { lat: selectedStation.lat, lng: selectedStation.lng }
                      }
                      maxWidth={280}
                      onCloseClick={() => {
                        setSelectedStationId(null);
                        setSelectedMarker(null);
                      }}
                    >
                      <div className="p-1 text-slate-900 space-y-2">
                        <div className="flex items-start justify-between gap-2">
                          <div>
                            <div className="text-xs font-semibold text-slate-900">
                              {selectedStation.name}
                            </div>
                            <div className="text-[11px] text-slate-500">
                              {selectedStation.category}
                            </div>
                          </div>
                          <div className="font-mono text-sm font-bold tabular-nums px-2 py-0.5 rounded bg-slate-100 text-slate-900">
                            AQI {selectedStation.aqi}
                          </div>
                        </div>

                        <div className="grid grid-cols-3 gap-1.5 text-[11px] border-t border-slate-100 pt-1.5">
                          <div>
                            <span className="text-slate-500 block">Dominant</span>
                            <span className="font-mono font-semibold">
                              {selectedStation.dominantPollutant}
                            </span>
                          </div>
                          <div>
                            <span className="text-slate-500 block">PM2.5</span>
                            <span className="font-mono font-semibold tabular-nums">
                              {selectedStation.pm25Ug !== null
                                ? `${selectedStation.pm25Ug} µg`
                                : '—'}
                            </span>
                          </div>
                          <div>
                            <span className="text-slate-500 block">NO₂</span>
                            <span className="font-mono font-semibold tabular-nums">
                              {selectedStation.no2Ppb !== null
                                ? `${selectedStation.no2Ppb} ppb`
                                : '—'}
                            </span>
                          </div>
                        </div>

                        <p className="text-[11px] text-slate-600 leading-snug border-t border-slate-100 pt-1.5">
                          {selectedStation.healthAdvice}
                        </p>
                      </div>
                    </InfoWindow>
                  )}
                </GoogleMap>
              </APIProvider>
            ) : null}
          </div>

          {/* AQI Color Scale Legend Bar */}
          <div className="px-4 py-2.5 border-t border-slate-200 bg-slate-50 flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-600">
            <div className="flex flex-wrap items-center gap-3">
              {AQI_LEGEND_BANDS.map((band) => (
                <span key={band.label} className="inline-flex items-center gap-1.5">
                  <span
                    className={`w-2.5 h-2.5 rounded-xs ${band.swatch}`}
                    aria-hidden="true"
                  />
                  <span>{band.label}</span>
                </span>
              ))}
            </div>
            <span className="font-mono text-[11px] text-slate-500">
              {showHeatmapLayer
                ? `Tile layer: ${heatmapType}`
                : `${mapData?.stations.length ?? 0} active sensors`}
            </span>
          </div>
        </div>

        {/* Right Column: Neighborhood Sensor Stations List */}
        <div className="lg:col-span-4 bg-white border border-slate-200 rounded-xl p-4 flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between mb-3">
              <h3 className="font-display text-sm font-semibold text-slate-900">
                Neighborhood Sensors
              </h3>
              <span className="text-[11px] font-mono text-slate-500">
                Click to inspect
              </span>
            </div>

            {isLoading && !mapData ? (
              <div className="space-y-2.5">
                {Array.from({ length: 5 }).map((_, idx) => (
                  <div
                    key={idx}
                    className="h-16 rounded-lg bg-slate-100 animate-pulse"
                  />
                ))}
              </div>
            ) : (
              <div className="space-y-2 max-h-[440px] overflow-y-auto pr-0.5">
                {(mapData?.stations ?? []).map((station) => {
                  const alertMeta = getAqiAlertMeta(station.aqi);
                  const isSelected = selectedStationId === station.id;
                  return (
                    <button
                      key={station.id}
                      type="button"
                      onClick={() => handleSelectStation(station)}
                      className={`w-full text-left p-3 rounded-lg border transition-colors cursor-pointer ${
                        isSelected
                          ? 'bg-teal-50/70 border-teal-500'
                          : 'bg-white border-slate-200 hover:border-slate-300 hover:bg-slate-50'
                      }`}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <div className="text-sm font-semibold text-slate-900 truncate">
                            {station.name}
                          </div>
                          <div className="text-[11px] text-slate-500 truncate mt-0.5">
                            {station.category} · Dominant {station.dominantPollutant}
                          </div>
                        </div>

                        <div
                          className={`inline-flex items-center gap-1 px-2 py-0.5 rounded border text-xs font-mono font-semibold tabular-nums shrink-0 ${alertMeta.badgeClasses}`}
                        >
                          <span
                            className={`w-1.5 h-3 rounded-xs ${alertMeta.accentBarClass}`}
                            aria-hidden="true"
                          />
                          <span>{station.aqi}</span>
                        </div>
                      </div>

                      <div className="flex items-center gap-3 mt-2 text-[11px] font-mono text-slate-600 tabular-nums">
                        <span>
                          PM2.5: {station.pm25Ug !== null ? `${station.pm25Ug} µg/m³` : '—'}
                        </span>
                        <span>
                          PM10: {station.pm10Ug !== null ? `${station.pm10Ug} µg/m³` : '—'}
                        </span>
                      </div>
                    </button>
                  );
                })}
              </div>
            )}
          </div>

          {selectedStation && (
            <div className="mt-4 pt-3 border-t border-slate-100 text-xs text-slate-600 leading-relaxed">
              <div className="font-medium text-slate-900 mb-1">
                Advisory · {selectedStation.name}
              </div>
              <p>{selectedStation.healthAdvice}</p>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
