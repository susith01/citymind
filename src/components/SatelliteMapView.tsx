import { useEffect, useMemo, useState, type FormEvent } from 'react';
import {
  APIProvider,
  AdvancedMarker,
  InfoWindow,
  Map as GoogleMap,
  Pin,
  useAdvancedMarkerRef,
  useMap,
  type MapMouseEvent,
} from '@vis.gl/react-google-maps';
import {
  Crosshair,
  LocateFixed,
  MapPin,
  Maximize2,
  Plus,
  Search,
  X,
} from 'lucide-react';
import {
  CATEGORIES,
  CATEGORY_ORDER,
  formatNumber,
  formatTimestamp,
  type CategoryKey,
  type CityAlert,
  type CityReading,
} from '../types/citymind';
import { haversineDistanceKm } from '../lib/analytics';

type MapLayerType = 'hybrid' | 'satellite' | 'terrain' | 'roadmap';

interface SatelliteMapViewProps {
  apiKey: string;
  readings: CityReading[];
  alerts: CityAlert[];
  onSaveReading: (input: {
    category: CategoryKey;
    area: string;
    value: number;
    notes: string;
    latitude?: number | null;
    longitude?: number | null;
  }) => Promise<{ reading: CityReading; alert: CityAlert | null }>;
  onUpdateLocation: (
    id: number,
    coords: { latitude: number; longitude: number }
  ) => Promise<void>;
}

interface ZoneMarkerItem {
  key: string;
  reading: CityReading;
  lat: number;
  lng: number;
  status: 'high' | 'near' | 'nominal';
  readingCount: number;
  openAlertsCount: number;
}

const DEFAULT_CENTER: { lat: number; lng: number } = {
  lat: 37.781,
  lng: -122.412,
};

const MAP_LAYERS: { id: MapLayerType; label: string }[] = [
  { id: 'hybrid', label: 'Hybrid' },
  { id: 'satellite', label: 'Satellite' },
  { id: 'terrain', label: 'Terrain' },
  { id: 'roadmap', label: 'Roadmap' },
];

function getStatusColors(status: 'high' | 'near' | 'nominal') {
  if (status === 'high') {
    return {
      background: '#B91C1C',
      borderColor: '#7F1D1D',
      glyphColor: '#FFFFFF',
      label: 'Above limit',
      textClass: 'text-red-700',
    };
  }
  if (status === 'near') {
    return {
      background: '#D97706',
      borderColor: '#92400E',
      glyphColor: '#FFFFFF',
      label: 'Near limit',
      textClass: 'text-amber-700',
    };
  }
  return {
    background: '#15803D',
    borderColor: '#14532D',
    glyphColor: '#FFFFFF',
    label: 'Nominal',
    textClass: 'text-emerald-700',
  };
}

function ZoneMarker({
  item,
  isSelected,
  onSelect,
  onClose,
}: {
  item: ZoneMarkerItem;
  isSelected: boolean;
  onSelect: () => void;
  onClose: () => void;
}) {
  const [markerRef, marker] = useAdvancedMarkerRef();
  const colors = getStatusColors(item.status);
  const meta = CATEGORIES[item.reading.category];

  return (
    <>
      <AdvancedMarker
        ref={markerRef}
        position={{ lat: item.lat, lng: item.lng }}
        title={`${item.reading.area} — ${meta.label}: ${formatNumber(item.reading.value)} ${item.reading.unit}`}
        zIndex={isSelected ? 50 : item.status === 'high' ? 30 : 10}
        onClick={onSelect}
      >
        <Pin
          background={colors.background}
          borderColor={colors.borderColor}
          glyphColor={colors.glyphColor}
          scale={isSelected ? 1.25 : 1.0}
        />
      </AdvancedMarker>

      {isSelected && marker && (
        <InfoWindow anchor={marker} maxWidth={280} onCloseClick={onClose}>
          <div className="p-1 text-slate-900 space-y-2 font-sans">
            <div>
              <p className="text-xs text-slate-500">{meta.label}</p>
              <p className="text-sm font-semibold text-slate-900">
                {item.reading.area}
              </p>
            </div>

            <div className="flex items-baseline justify-between gap-4 border-t border-slate-100 pt-2">
              <span className="font-mono text-base font-semibold tabular-nums">
                {formatNumber(item.reading.value)}{' '}
                <span className="text-xs font-normal text-slate-500">
                  {item.reading.unit}
                </span>
              </span>
              <span className={`text-xs font-medium ${colors.textClass}`}>
                {colors.label}
              </span>
            </div>

            {item.reading.notes && (
              <p className="text-xs text-slate-600 leading-relaxed">
                {item.reading.notes}
              </p>
            )}

            <div className="text-[11px] font-mono text-slate-500 tabular-nums border-t border-slate-100 pt-1.5 space-y-0.5">
              <p>
                {item.lat.toFixed(5)}, {item.lng.toFixed(5)}
              </p>
              <p>
                {formatTimestamp(item.reading.recorded_at)} ·{' '}
                {item.readingCount} reading{item.readingCount === 1 ? '' : 's'}
                {item.openAlertsCount > 0
                  ? ` · ${item.openAlertsCount} open alert${item.openAlertsCount === 1 ? '' : 's'}`
                  : ''}
              </p>
            </div>
          </div>
        </InfoWindow>
      )}
    </>
  );
}

function CameraController({
  target,
  fitRequest,
}: {
  target: { lat: number; lng: number; zoom?: number; seq: number } | null;
  fitRequest: { points: { lat: number; lng: number }[]; seq: number } | null;
}) {
  const map = useMap();

  useEffect(() => {
    if (!map || !target) return;
    map.panTo({ lat: target.lat, lng: target.lng });
    if (target.zoom !== undefined) {
      map.setZoom(target.zoom);
    }
  }, [map, target]);

  useEffect(() => {
    if (!map || !fitRequest || fitRequest.points.length === 0) return;
    if (fitRequest.points.length === 1) {
      map.panTo(fitRequest.points[0]);
      map.setZoom(14);
      return;
    }
    const lats = fitRequest.points.map((p) => p.lat);
    const lngs = fitRequest.points.map((p) => p.lng);
    const minLat = Math.min(...lats);
    const maxLat = Math.max(...lats);
    const minLng = Math.min(...lngs);
    const maxLng = Math.max(...lngs);
    map.panTo({ lat: (minLat + maxLat) / 2, lng: (minLng + maxLng) / 2 });
    const span = Math.max(maxLat - minLat, maxLng - minLng);
    const zoom =
      span > 1 ? 8 : span > 0.2 ? 11 : span > 0.05 ? 12 : span > 0.01 ? 13 : 14;
    map.setZoom(zoom);
  }, [map, fitRequest]);

  return null;
}

export function SatelliteMapView({
  apiKey,
  readings,
  alerts,
  onSaveReading,
  onUpdateLocation,
}: SatelliteMapViewProps) {
  const [mapType, setMapType] = useState<MapLayerType>('hybrid');
  const [categoryFilter, setCategoryFilter] = useState<'All' | CategoryKey>(
    'All'
  );
  const [alertsOnly, setAlertsOnly] = useState(false);
  const [zoneSearch, setZoneSearch] = useState('');
  const [selectedMarkerKey, setSelectedMarkerKey] = useState<string | null>(
    null
  );
  const [cameraTarget, setCameraTarget] = useState<{
    lat: number;
    lng: number;
    zoom?: number;
    seq: number;
  } | null>(null);
  const [fitRequest, setFitRequest] = useState<{
    points: { lat: number; lng: number }[];
    seq: number;
  } | null>(null);

  // Click-to-pin state (log new reading or pin an unmapped reading)
  const [pickedCoords, setPickedCoords] = useState<{
    lat: number;
    lng: number;
  } | null>(null);
  const [pinningReadingId, setPinningReadingId] = useState<number | null>(null);

  // Quick-log form for clicked map coordinates
  const [quickCategory, setQuickCategory] = useState<CategoryKey>('traffic');
  const [quickArea, setQuickArea] = useState('');
  const [quickValue, setQuickValue] = useState('');
  const [quickNotes, setQuickNotes] = useState('');
  const [savingQuick, setSavingQuick] = useState(false);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [locating, setLocating] = useState(false);

  // Group latest reading per area+category that has coordinates
  const { markers, unmappedReadings } = useMemo(() => {
    const sorted = [...readings].sort(
      (a, b) =>
        new Date(b.recorded_at).getTime() - new Date(a.recorded_at).getTime()
    );

    const openAlertsByAreaCat: Record<string, number> = {};
    for (const a of alerts) {
      if (a.status === 'Open') {
        const k = `${a.area}__${a.category}`;
        openAlertsByAreaCat[k] = (openAlertsByAreaCat[k] || 0) + 1;
      }
    }

    const grouped: Record<string, ZoneMarkerItem> = {};
    const unmapped: CityReading[] = [];

    for (const row of sorted) {
      const hasCoords =
        typeof row.latitude === 'number' &&
        typeof row.longitude === 'number' &&
        Number.isFinite(row.latitude) &&
        Number.isFinite(row.longitude);

      if (!hasCoords) {
        unmapped.push(row);
        continue;
      }

      const key = `${row.area}__${row.category}`;
      if (!grouped[key]) {
        const meta = CATEGORIES[row.category];
        const status: 'high' | 'near' | 'nominal' =
          row.value > meta.highLimit
            ? 'high'
            : row.value >= meta.highLimit * 0.8
            ? 'near'
            : 'nominal';

        grouped[key] = {
          key,
          reading: row,
          lat: row.latitude as number,
          lng: row.longitude as number,
          status,
          readingCount: 1,
          openAlertsCount: openAlertsByAreaCat[key] || 0,
        };
      } else {
        grouped[key].readingCount += 1;
      }
    }

    const q = zoneSearch.trim().toLowerCase();
    const list = Object.values(grouped).filter((item) => {
      if (categoryFilter !== 'All' && item.reading.category !== categoryFilter) {
        return false;
      }
      if (alertsOnly && item.status !== 'high' && item.openAlertsCount === 0) {
        return false;
      }
      if (
        q &&
        !item.reading.area.toLowerCase().includes(q) &&
        !CATEGORIES[item.reading.category].label.toLowerCase().includes(q)
      ) {
        return false;
      }
      return true;
    });

    return { markers: list, unmappedReadings: unmapped };
  }, [readings, alerts, categoryFilter, alertsOnly, zoneSearch]);

  const activeAnchor = useMemo(() => {
    if (pickedCoords) return { lat: pickedCoords.lat, lng: pickedCoords.lng, label: 'Selected pin' };
    if (selectedMarkerKey) {
      const m = markers.find((item) => item.key === selectedMarkerKey);
      if (m) return { lat: m.lat, lng: m.lng, label: m.reading.area, key: m.key };
    }
    return null;
  }, [pickedCoords, selectedMarkerKey, markers]);

  const nearestZones = useMemo(() => {
    if (!activeAnchor) return [];
    return markers
      .filter((m) => m.key !== activeAnchor.key)
      .map((m) => ({
        item: m,
        distanceKm: haversineDistanceKm(
          activeAnchor.lat,
          activeAnchor.lng,
          m.lat,
          m.lng
        ),
      }))
      .sort((a, b) => a.distanceKm - b.distanceKm)
      .slice(0, 4);
  }, [activeAnchor, markers]);

  const handleMapClick = async (event: MapMouseEvent) => {
    const latLng = event.detail.latLng;
    if (!latLng) return;

    const coords = {
      lat: Math.round(latLng.lat * 100000) / 100000,
      lng: Math.round(latLng.lng * 100000) / 100000,
    };

    setErrorMessage(null);
    setStatusMessage(null);

    if (pinningReadingId !== null) {
      try {
        await onUpdateLocation(pinningReadingId, {
          latitude: coords.lat,
          longitude: coords.lng,
        });
        setStatusMessage(
          `Pinned reading #${pinningReadingId} to ${coords.lat.toFixed(5)}, ${coords.lng.toFixed(5)}.`
        );
        setPinningReadingId(null);
      } catch (err) {
        setErrorMessage(
          err instanceof Error ? err.message : 'Could not update reading location.'
        );
      }
      return;
    }

    setSelectedMarkerKey(null);
    setPickedCoords(coords);
  };

  const handleQuickSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!pickedCoords) return;

    setErrorMessage(null);
    const trimmedArea = quickArea.trim();
    const numericValue = Number(quickValue);

    if (!trimmedArea) {
      setErrorMessage('Enter an area or sensor label for this pin.');
      return;
    }
    if (
      quickValue.trim() === '' ||
      !Number.isFinite(numericValue) ||
      numericValue < 0
    ) {
      setErrorMessage('Measured value must be a number >= 0.');
      return;
    }

    setSavingQuick(true);
    try {
      const result = await onSaveReading({
        category: quickCategory,
        area: trimmedArea,
        value: numericValue,
        notes: quickNotes.trim(),
        latitude: pickedCoords.lat,
        longitude: pickedCoords.lng,
      });
      setStatusMessage(
        result.alert
          ? `Saved reading #${result.reading.id} and generated alert: ${result.alert.message}`
          : `Saved geotagged reading #${result.reading.id} at ${trimmedArea}.`
      );
      setPickedCoords(null);
      setQuickArea('');
      setQuickValue('');
      setQuickNotes('');
      setSelectedMarkerKey(`${result.reading.area}__${result.reading.category}`);
    } catch (err) {
      setErrorMessage(
        err instanceof Error ? err.message : 'Failed to save pinned reading.'
      );
    } finally {
      setSavingQuick(false);
    }
  };

  const handleFocusMarker = (item: ZoneMarkerItem) => {
    setPickedCoords(null);
    setSelectedMarkerKey(item.key);
    setCameraTarget({
      lat: item.lat,
      lng: item.lng,
      zoom: 15,
      seq: Date.now(),
    });
  };

  const handleCenterOnUser = () => {
    if (!navigator.geolocation) {
      setErrorMessage('Browser geolocation is not available in this context.');
      return;
    }
    setLocating(true);
    setErrorMessage(null);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setLocating(false);
        setCameraTarget({
          lat: pos.coords.latitude,
          lng: pos.coords.longitude,
          zoom: 14,
          seq: Date.now(),
        });
      },
      () => {
        setLocating(false);
        setErrorMessage(
          'Location access was denied or unavailable. Click anywhere on the map to inspect coordinates.'
        );
      },
      { timeout: 8000 }
    );
  };

  const initialCenter = useMemo(() => {
    if (markers.length > 0) {
      return { lat: markers[0].lat, lng: markers[0].lng };
    }
    return DEFAULT_CENTER;
  }, [markers]);

  return (
    <div className="space-y-6">
      {/* Map toolbar: imagery layer switcher + category filter + geolocation */}
      <div className="bg-white border border-slate-200 rounded-lg p-4 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h2 className="text-lg font-semibold text-slate-900">
              Satellite monitoring map
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              High-resolution satellite view of city monitoring zones. Click
              anywhere on the map to drop a pin and log a geotagged reading.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            {/* Imagery layer selector */}
            <div
              className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg"
              role="tablist"
              aria-label="Map imagery layer"
            >
              {MAP_LAYERS.map((layer) => (
                <button
                  key={layer.id}
                  type="button"
                  role="tab"
                  aria-selected={mapType === layer.id}
                  onClick={() => setMapType(layer.id)}
                  className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                    mapType === layer.id
                      ? 'bg-white text-slate-900 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {layer.label}
                </button>
              ))}
            </div>

            <button
              type="button"
              disabled={markers.length === 0}
              onClick={() =>
                setFitRequest({
                  points: markers.map((m) => ({ lat: m.lat, lng: m.lng })),
                  seq: Date.now(),
                })
              }
              className="inline-flex items-center gap-1.5 h-9 px-3.5 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-md hover:bg-slate-50 disabled:opacity-50 transition-colors whitespace-nowrap shrink-0"
            >
              <Maximize2 className="w-3.5 h-3.5" />
              Fit all pins
            </button>

            <button
              type="button"
              disabled={locating}
              onClick={handleCenterOnUser}
              className="inline-flex items-center gap-1.5 h-9 px-3.5 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-md hover:bg-slate-50 disabled:opacity-50 transition-colors whitespace-nowrap shrink-0"
            >
              <LocateFixed className="w-3.5 h-3.5" />
              {locating ? 'Locating...' : 'My location'}
            </button>
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 pt-3 border-t border-slate-100">
          <div
            className="flex flex-wrap items-center gap-1 p-1 bg-slate-100 rounded-lg"
            role="tablist"
            aria-label="Filter map pins by category"
          >
            <button
              type="button"
              role="tab"
              aria-selected={categoryFilter === 'All'}
              onClick={() => setCategoryFilter('All')}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                categoryFilter === 'All'
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              All zones
            </button>
            {CATEGORY_ORDER.map((key) => (
              <button
                key={key}
                type="button"
                role="tab"
                aria-selected={categoryFilter === key}
                onClick={() => setCategoryFilter(key)}
                className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                  categoryFilter === key
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {CATEGORIES[key].shortLabel}
              </button>
            ))}
          </div>

          <div className="flex flex-wrap items-center gap-4 text-xs">
            <label className="inline-flex items-center gap-2 text-slate-700 cursor-pointer select-none">
              <input
                type="checkbox"
                checked={alertsOnly}
                onChange={(e) => setAlertsOnly(e.target.checked)}
                className="rounded border-slate-300 text-[#0F4C81] focus:ring-[#0F4C81]"
              />
              <span>Alerts only</span>
            </label>
            <span className="text-slate-300" aria-hidden="true">
              |
            </span>
            <span className="text-emerald-700 font-medium">Nominal</span>
            <span className="text-amber-700 font-medium">Near limit</span>
            <span className="text-red-700 font-medium">Above limit</span>
          </div>
        </div>
      </div>

      {pinningReadingId !== null && (
        <div
          role="status"
          className="px-4 py-3 text-sm text-[#0F4C81] bg-blue-50 border border-blue-200 rounded-lg flex flex-wrap items-center justify-between gap-3"
        >
          <span className="flex items-center gap-2">
            <Crosshair className="w-4 h-4 shrink-0" />
            Click anywhere on the satellite map to assign coordinates to reading
            #{pinningReadingId}.
          </span>
          <button
            type="button"
            onClick={() => setPinningReadingId(null)}
            className="text-xs font-medium text-slate-700 hover:text-slate-900 underline"
          >
            Cancel pinning
          </button>
        </div>
      )}

      {statusMessage && (
        <div
          role="status"
          className="px-4 py-3 text-sm text-emerald-900 bg-emerald-50 border border-emerald-200 rounded-lg flex items-center justify-between gap-3"
        >
          <span>{statusMessage}</span>
          <button
            type="button"
            onClick={() => setStatusMessage(null)}
            aria-label="Dismiss message"
            className="text-emerald-700 hover:text-emerald-900"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {errorMessage && (
        <div
          role="alert"
          className="px-4 py-3 text-sm text-red-800 bg-red-50 border border-red-200 rounded-lg flex items-center justify-between gap-3"
        >
          <span>{errorMessage}</span>
          <button
            type="button"
            onClick={() => setErrorMessage(null)}
            aria-label="Dismiss error"
            className="text-red-700 hover:text-red-900"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Main 2-column split: Satellite Map Canvas + Zone Inspector / Pin Form */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
        <div className="xl:col-span-8 bg-white border border-slate-200 rounded-lg overflow-hidden">
          {!apiKey ? (
            <div className="h-[560px] flex flex-col items-center justify-center p-8 text-center space-y-3 bg-slate-50">
              <MapPin className="w-7 h-7 text-slate-400" />
              <p className="text-sm font-semibold text-slate-900">
                Google Maps API key not detected
              </p>
              <p className="text-xs text-slate-600 max-w-md leading-relaxed">
                Ensure <span className="font-mono">VITE_GOOGLE_MAPS_API_KEY</span>{' '}
                or <span className="font-mono">GOOGLE_MAPS_API_KEY</span> is
                configured in your environment and reload the page to render live
                satellite imagery.
              </p>
            </div>
          ) : (
            <div className="h-[560px] w-full relative">
              <APIProvider
                apiKey={apiKey}
                libraries={['marker']}
                language="en"
                region="US"
              >
                <GoogleMap
                  className="w-full h-full"
                  defaultCenter={initialCenter}
                  defaultZoom={13}
                  mapId="DEMO_MAP_ID"
                  mapTypeId={mapType}
                  gestureHandling="greedy"
                  mapTypeControl={false}
                  streetViewControl={true}
                  fullscreenControl={true}
                  onClick={handleMapClick}
                  internalUsageAttributionIds={[
                    'gmp_mcp_codeassist_v1_aistudio',
                  ]}
                >
                  <CameraController
                    target={cameraTarget}
                    fitRequest={fitRequest}
                  />

                  {markers.map((item) => (
                    <ZoneMarker
                      key={item.key}
                      item={item}
                      isSelected={selectedMarkerKey === item.key}
                      onSelect={() => {
                        setPickedCoords(null);
                        setSelectedMarkerKey(item.key);
                      }}
                      onClose={() => setSelectedMarkerKey(null)}
                    />
                  ))}

                  {pickedCoords && (
                    <AdvancedMarker
                      position={pickedCoords}
                      title="Selected coordinates for new reading"
                      zIndex={60}
                    >
                      <Pin
                        background="#0F4C81"
                        borderColor="#092E4F"
                        glyphColor="#FFFFFF"
                        scale={1.2}
                      />
                    </AdvancedMarker>
                  )}
                </GoogleMap>
              </APIProvider>
            </div>
          )}
        </div>

        {/* Right panel: Quick-log pinned reading OR active zone list */}
        <div className="xl:col-span-4 space-y-4">
          {pickedCoords ? (
            <div className="bg-white border border-slate-200 rounded-lg p-5 space-y-4">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <h3 className="text-sm font-semibold text-slate-900">
                    Log reading at pin
                  </h3>
                  <p className="text-xs font-mono text-slate-500 tabular-nums mt-0.5">
                    {pickedCoords.lat.toFixed(5)}, {pickedCoords.lng.toFixed(5)}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setPickedCoords(null)}
                  aria-label="Close pin form"
                  className="p-1 text-slate-400 hover:text-slate-700"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <form onSubmit={handleQuickSubmit} className="space-y-3.5">
                <div>
                  <label
                    htmlFor="pin-category"
                    className="block text-xs font-medium text-slate-700 mb-1"
                  >
                    Category
                  </label>
                  <select
                    id="pin-category"
                    value={quickCategory}
                    onChange={(e) =>
                      setQuickCategory(e.target.value as CategoryKey)
                    }
                    className="w-full h-9 px-2.5 text-sm bg-white border border-slate-300 rounded-md text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#0F4C81]/25 focus:border-[#0F4C81]"
                  >
                    {CATEGORY_ORDER.map((key) => (
                      <option key={key} value={key}>
                        {CATEGORIES[key].label} ({CATEGORIES[key].unit})
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label
                    htmlFor="pin-area"
                    className="block text-xs font-medium text-slate-700 mb-1"
                  >
                    Area / location name
                  </label>
                  <input
                    id="pin-area"
                    type="text"
                    value={quickArea}
                    onChange={(e) => setQuickArea(e.target.value)}
                    placeholder={`Example: ${CATEGORIES[quickCategory].placeholderArea}`}
                    className="w-full h-9 px-2.5 text-sm bg-white border border-slate-300 rounded-md text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#0F4C81]/25 focus:border-[#0F4C81]"
                  />
                </div>

                <div>
                  <div className="flex items-baseline justify-between mb-1">
                    <label
                      htmlFor="pin-value"
                      className="block text-xs font-medium text-slate-700"
                    >
                      Value ({CATEGORIES[quickCategory].unit})
                    </label>
                    <span className="text-[11px] font-mono text-slate-500 tabular-nums">
                      Limit &gt; {formatNumber(CATEGORIES[quickCategory].highLimit)}
                    </span>
                  </div>
                  <input
                    id="pin-value"
                    type="number"
                    min="0"
                    step="any"
                    value={quickValue}
                    onChange={(e) => setQuickValue(e.target.value)}
                    placeholder={String(CATEGORIES[quickCategory].sampleValue)}
                    className="w-full h-9 px-2.5 text-sm font-mono tabular-nums bg-white border border-slate-300 rounded-md text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#0F4C81]/25 focus:border-[#0F4C81]"
                  />
                </div>

                <div>
                  <label
                    htmlFor="pin-notes"
                    className="block text-xs font-medium text-slate-700 mb-1"
                  >
                    Notes (optional)
                  </label>
                  <input
                    id="pin-notes"
                    type="text"
                    value={quickNotes}
                    onChange={(e) => setQuickNotes(e.target.value)}
                    placeholder="Field observation"
                    className="w-full h-9 px-2.5 text-sm bg-white border border-slate-300 rounded-md text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#0F4C81]/25 focus:border-[#0F4C81]"
                  />
                </div>

                <div className="flex items-center justify-end gap-2 pt-2">
                  <button
                    type="button"
                    onClick={() => setPickedCoords(null)}
                    className="px-3 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-md hover:bg-slate-50 whitespace-nowrap"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={savingQuick}
                    className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium text-white bg-[#0F4C81] rounded-md hover:bg-[#0B3B65] disabled:opacity-50 whitespace-nowrap"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    {savingQuick ? 'Saving...' : 'Save pinned reading'}
                  </button>
                </div>
              </form>
            </div>
          ) : (
            <div className="bg-white border border-slate-200 rounded-lg overflow-hidden">
              <div className="px-4 py-3.5 border-b border-slate-200 space-y-2.5">
                <div className="flex items-baseline justify-between gap-2">
                  <h3 className="text-sm font-semibold text-slate-900">
                    Mapped zones
                  </h3>
                  <span className="text-xs font-mono text-slate-500 tabular-nums">
                    {markers.length} active
                  </span>
                </div>
                <div className="relative">
                  <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    type="text"
                    value={zoneSearch}
                    onChange={(e) => setZoneSearch(e.target.value)}
                    placeholder="Filter zones..."
                    aria-label="Filter mapped zones"
                    className="h-8 pl-8 pr-7 w-full text-xs bg-slate-50 border border-slate-200 rounded-md text-slate-900 placeholder:text-slate-400 focus:outline-none focus:bg-white focus:ring-2 focus:ring-[#0F4C81]/25 focus:border-[#0F4C81]"
                  />
                  {zoneSearch && (
                    <button
                      type="button"
                      onClick={() => setZoneSearch('')}
                      aria-label="Clear zone filter"
                      className="absolute right-2 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700"
                    >
                      <X className="w-3 h-3" />
                    </button>
                  )}
                </div>
              </div>

              {markers.length === 0 ? (
                <div className="p-6 text-center text-xs text-slate-500 space-y-1">
                  <p className="font-medium text-slate-700">
                    No mapped zones match this filter
                  </p>
                  <p>Click on the satellite map to log a geotagged reading.</p>
                </div>
              ) : (
                <ul className="divide-y divide-slate-100 max-h-[380px] overflow-y-auto">
                  {markers.map((item) => {
                    const meta = CATEGORIES[item.reading.category];
                    const colors = getStatusColors(item.status);
                    const isSelected = selectedMarkerKey === item.key;

                    return (
                      <li key={item.key}>
                        <button
                          type="button"
                          onClick={() => handleFocusMarker(item)}
                          className={`w-full text-left px-4 py-3 transition-colors hover:bg-slate-50 ${
                            isSelected ? 'bg-blue-50/60' : ''
                          }`}
                        >
                          <div className="flex items-baseline justify-between gap-2">
                            <span className="text-sm font-medium text-slate-900 truncate">
                              {item.reading.area}
                            </span>
                            <span className="font-mono text-sm font-semibold text-slate-900 tabular-nums whitespace-nowrap">
                              {formatNumber(item.reading.value)}{' '}
                              <span className="text-[11px] font-normal text-slate-500">
                                {item.reading.unit}
                              </span>
                            </span>
                          </div>
                          <div className="mt-1 flex items-center justify-between gap-2 text-xs">
                            <span className="text-slate-500 truncate">
                              {meta.shortLabel} ·{' '}
                              <span className={`font-medium ${colors.textClass}`}>
                                {colors.label}
                              </span>
                            </span>
                            <span className="font-mono text-[11px] text-slate-400 tabular-nums whitespace-nowrap">
                              {item.lat.toFixed(3)}, {item.lng.toFixed(3)}
                            </span>
                          </div>
                        </button>
                      </li>
                    );
                  })}
                </ul>
              )}
            </div>
          )}

          {/* Spatial proximity (Haversine km) when inspecting a pin or zone */}
          {activeAnchor && nearestZones.length > 0 && (
            <div className="bg-white border border-slate-200 rounded-lg overflow-hidden">
              <div className="px-4 py-3 border-b border-slate-200 flex items-baseline justify-between gap-2">
                <h3 className="text-xs font-semibold text-slate-900">
                  Nearest zones to {activeAnchor.label}
                </h3>
                <span className="text-[11px] font-mono text-slate-500">
                  Haversine km
                </span>
              </div>
              <ul className="divide-y divide-slate-100">
                {nearestZones.map(({ item, distanceKm }) => (
                  <li key={item.key}>
                    <button
                      type="button"
                      onClick={() => handleFocusMarker(item)}
                      className="w-full text-left px-4 py-2.5 flex items-center justify-between gap-2 text-xs hover:bg-slate-50 transition-colors"
                    >
                      <span className="text-slate-800 font-medium truncate">
                        {item.reading.area} · {CATEGORIES[item.reading.category].shortLabel}
                      </span>
                      <span className="font-mono text-[#0F4C81] tabular-nums whitespace-nowrap shrink-0">
                        {distanceKm.toFixed(2)} km
                      </span>
                    </button>
                  </li>
                ))}
              </ul>
            </div>
          )}

          {/* Unmapped readings quick-pin list */}
          {unmappedReadings.length > 0 && (
            <div className="bg-white border border-slate-200 rounded-lg overflow-hidden">
              <div className="px-4 py-3 border-b border-slate-200 flex items-baseline justify-between gap-2">
                <h3 className="text-xs font-semibold text-slate-900">
                  Unmapped readings
                </h3>
                <span className="text-xs font-mono text-slate-500 tabular-nums">
                  {unmappedReadings.length}
                </span>
              </div>
              <ul className="divide-y divide-slate-100 max-h-[180px] overflow-y-auto">
                {unmappedReadings.slice(0, 8).map((row) => (
                  <li
                    key={row.id}
                    className="px-4 py-2.5 flex items-center justify-between gap-3 text-xs"
                  >
                    <div className="min-w-0">
                      <p className="font-medium text-slate-800 truncate">
                        #{row.id} · {row.area}
                      </p>
                      <p className="text-slate-500 font-mono tabular-nums">
                        {CATEGORIES[row.category].shortLabel} ·{' '}
                        {formatNumber(row.value)} {row.unit}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        setPickedCoords(null);
                        setPinningReadingId(row.id);
                      }}
                      className="px-2.5 py-1.5 text-xs font-medium text-[#0F4C81] bg-white border border-slate-300 rounded-md hover:bg-slate-50 whitespace-nowrap shrink-0"
                    >
                      Pin on map
                    </button>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
