import { useCallback, useEffect, useState } from 'react';
import { Menu, Plus, RefreshCw } from 'lucide-react';
import {
  bulkDeleteReadings,
  bulkImportReadings,
  createReading,
  deleteReading,
  fetchCityMindState,
  fetchMapsConfig,
  generateRandomReadings,
  resetAllData,
  resolveAlert,
  resolveAllAlerts,
  seedSampleDataset,
  updateReading,
  updateReadingLocation,
} from './lib/api';
import type {
  CategoryKey,
  CityAlert,
  CityReading,
  NavSection,
} from './types/citymind';
import { Sidebar } from './components/Sidebar';
import { DashboardView } from './components/DashboardView';
import { SatelliteMapView } from './components/SatelliteMapView';
import { AddReadingView } from './components/AddReadingView';
import { AllReadingsView } from './components/AllReadingsView';
import { AlertsView } from './components/AlertsView';
import { PredictionsView } from './components/PredictionsView';
import { CsvUploadView } from './components/CsvUploadView';

const SECTION_LABELS: Record<NavSection, string> = {
  dashboard: 'Dashboard',
  'satellite-map': 'Satellite Map',
  'add-reading': 'Add Reading',
  'all-readings': 'All Readings',
  alerts: 'Alerts',
  predictions: 'Predictions',
  'csv-upload': 'Upload Data',
};

export default function App() {
  const [activeSection, setActiveSection] = useState<NavSection>('dashboard');
  const [readings, setReadings] = useState<CityReading[]>([]);
  const [alerts, setAlerts] = useState<CityAlert[]>([]);
  const [storageMode, setStorageMode] = useState<'local' | 'supabase'>('local');
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [mobileNavOpen, setMobileNavOpen] = useState(false);

  const [resolvingAlertId, setResolvingAlertId] = useState<number | null>(null);
  const [deletingReadingId, setDeletingReadingId] = useState<number | null>(
    null
  );
  const [mutatingDataset, setMutatingDataset] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [lastSyncedAt, setLastSyncedAt] = useState<string | null>(null);
  const [mapsApiKey, setMapsApiKey] = useState<string>(
    (import.meta.env.VITE_GOOGLE_MAPS_API_KEY || '').trim()
  );
  const [mapsQuotaExceeded, setMapsQuotaExceeded] = useState(false);

  const loadState = useCallback(async () => {
    setLoadError(null);
    try {
      const [data, mapsCfg] = await Promise.all([
        fetchCityMindState(),
        fetchMapsConfig().catch(() => ({ apiKey: '' })),
      ]);
      setReadings(data.readings);
      setAlerts(data.alerts);
      setStorageMode(data.storageMode);
      setLastSyncedAt(new Date().toISOString());
      if (mapsCfg.apiKey && !import.meta.env.VITE_GOOGLE_MAPS_API_KEY) {
        setMapsApiKey(mapsCfg.apiKey);
      }
    } catch (err) {
      setLoadError(
        err instanceof Error
          ? err.message
          : 'Could not communicate with CityMind backend.'
      );
    } finally {
      setLoading(false);
    }
  }, []);

  const handleRefresh = useCallback(async () => {
    setRefreshing(true);
    try {
      await loadState();
    } finally {
      setRefreshing(false);
    }
  }, [loadState]);

  useEffect(() => {
    loadState();
  }, [loadState]);

  useEffect(() => {
    const onQuotaExceeded = () => setMapsQuotaExceeded(true);
    window.addEventListener('gmp-quota-exceeded', onQuotaExceeded);
    return () => {
      window.removeEventListener('gmp-quota-exceeded', onQuotaExceeded);
    };
  }, []);

  const handleSaveReading = async (input: {
    category: CategoryKey;
    area: string;
    value: number;
    notes: string;
    latitude?: number | null;
    longitude?: number | null;
  }) => {
    const result = await createReading(input);
    setReadings((prev) => [result.reading, ...prev]);
    if (result.alert) {
      setAlerts((prev) => [result.alert!, ...prev]);
    }
    return result;
  };

  const handleUpdateReading = async (
    id: number,
    input: {
      category: CategoryKey;
      area: string;
      value: number;
      notes: string;
      latitude?: number | null;
      longitude?: number | null;
    }
  ) => {
    const result = await updateReading(id, input);
    setReadings((prev) =>
      prev.map((r) => (r.id === id ? result.reading : r))
    );
    if (result.alert) {
      setAlerts((prev) => [result.alert!, ...prev]);
    }
    return result;
  };

  const handleUpdateReadingLocation = async (
    id: number,
    coords: { latitude: number; longitude: number }
  ) => {
    const { reading } = await updateReadingLocation(id, coords);
    setReadings((prev) => prev.map((r) => (r.id === id ? reading : r)));
  };

  const handleDeleteReading = async (id: number) => {
    setDeletingReadingId(id);
    try {
      await deleteReading(id);
      setReadings((prev) => prev.filter((r) => r.id !== id));
    } finally {
      setDeletingReadingId(null);
    }
  };

  const handleBulkDeleteReadings = async (ids: number[]) => {
    await bulkDeleteReadings(ids);
    const idSet = new Set(ids);
    setReadings((prev) => prev.filter((r) => !idSet.has(r.id)));
  };

  const handleResolveAlert = async (id: number) => {
    setResolvingAlertId(id);
    try {
      await resolveAlert(id);
      setAlerts((prev) =>
        prev.map((a) => (a.id === id ? { ...a, status: 'Resolved' } : a))
      );
    } finally {
      setResolvingAlertId(null);
    }
  };

  const handleResolveAllAlerts = async () => {
    const { resolvedCount } = await resolveAllAlerts();
    setAlerts((prev) =>
      prev.map((a) => (a.status === 'Open' ? { ...a, status: 'Resolved' } : a))
    );
    return resolvedCount;
  };

  const handleBulkImport = async (
    rows: {
      category: string;
      area: string;
      value: number;
      notes: string;
      latitude?: number | null;
      longitude?: number | null;
    }[]
  ) => {
    const result = await bulkImportReadings(rows);
    setReadings(result.readings);
    setAlerts(result.alerts);
    return {
      importedCount: result.importedCount,
      skippedCount: result.skippedCount,
      alertsTriggered: result.alertsTriggered,
    };
  };

  const handleGenerateRandom = async (count = 20) => {
    setMutatingDataset(true);
    try {
      const result = await generateRandomReadings(count);
      setReadings(result.readings);
      setAlerts(result.alerts);
      return {
        generatedCount: result.generatedCount,
        alertsTriggered: result.alertsTriggered,
      };
    } finally {
      setMutatingDataset(false);
    }
  };

  const handleSeedSample = async () => {
    setMutatingDataset(true);
    try {
      const data = await seedSampleDataset();
      setReadings(data.readings);
      setAlerts(data.alerts);
    } finally {
      setMutatingDataset(false);
    }
  };

  const handleResetEmpty = async () => {
    setMutatingDataset(true);
    try {
      const data = await resetAllData();
      setReadings(data.readings);
      setAlerts(data.alerts);
    } finally {
      setMutatingDataset(false);
    }
  };

  const openAlertsCount = alerts.filter((a) => a.status === 'Open').length;

  return (
    <div className="min-h-screen flex flex-col bg-[#F8FAFC] text-slate-900">
      {mapsQuotaExceeded && (
        <div className="bg-amber-50 border-b border-amber-200 text-amber-900 px-4 py-2.5 text-xs md:text-sm text-center sticky top-0 z-50 shadow-sm">
          <span>
            Google Maps Platform quota reached. If you are the app owner, visit{' '}
            <a
              href="https://developers.google.com/maps/ai/ai-studio?utm_campaign=gmp_mcp_codeassist_v1_aistudio#quota_exceeded_errors"
              target="_blank"
              rel="noopener noreferrer"
              className="underline font-semibold text-amber-950 hover:text-amber-800"
            >
              maps developer site
            </a>{' '}
            for instructions to update your account.
          </span>
        </div>
      )}

      <div className="flex-1 flex min-w-0">
        <Sidebar
          activeSection={activeSection}
          onSelectSection={setActiveSection}
          openAlertsCount={openAlertsCount}
          readingsCount={readings.length}
          storageMode={storageMode}
          mobileOpen={mobileNavOpen}
          onCloseMobile={() => setMobileNavOpen(false)}
        />

      <div className="flex-1 min-w-0 flex flex-col">
        {/* Top bar following SaaS Dashboard Contract: Breadcrumb on left, 1 primary CTA on right */}
        <header className="sticky top-0 z-30 h-16 bg-white/95 backdrop-blur-xs border-b border-slate-200 px-4 sm:px-8 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileNavOpen(true)}
              aria-label="Open navigation menu"
              className="lg:hidden p-2 -ml-2 text-slate-600 hover:text-slate-900 rounded-md"
            >
              <Menu className="w-5 h-5" />
            </button>
            <div className="flex items-center gap-2 text-sm truncate">
              <span className="text-slate-500 whitespace-nowrap">CityMind</span>
              <span className="text-slate-300" aria-hidden="true">
                /
              </span>
              <h1 className="font-display font-semibold text-slate-900 truncate">
                {SECTION_LABELS[activeSection]}
              </h1>
            </div>
          </div>

          <div className="flex items-center gap-3 shrink-0">
            {activeSection !== 'add-reading' && (
              <button
                type="button"
                onClick={() => setActiveSection('add-reading')}
                className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium text-white bg-[#0F4C81] rounded-md hover:bg-[#0B3B65] transition-colors whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0F4C81]"
              >
                <Plus className="w-4 h-4" />
                Add Reading
              </button>
            )}
          </div>
        </header>

        {/* Main viewport */}
        <main className="flex-1 w-full max-w-[1280px] mx-auto px-4 sm:px-8 py-6 sm:py-8">
          {loading ? (
            <div className="space-y-6" aria-busy="true" aria-label="Loading CityMind data">
              <div className="grid grid-cols-1 sm:grid-cols-3 bg-white border border-slate-200 rounded-lg divide-y sm:divide-y-0 sm:divide-x divide-slate-200">
                {[0, 1, 2].map((idx) => (
                  <div key={idx} className="px-6 py-5 space-y-2.5">
                    <div className="h-3 w-24 bg-slate-200 rounded" />
                    <div className="h-8 w-20 bg-slate-200 rounded" />
                    <div className="h-3 w-36 bg-slate-100 rounded" />
                  </div>
                ))}
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-5 gap-4">
                {[0, 1, 2, 3, 4].map((idx) => (
                  <div
                    key={idx}
                    className="bg-white border border-slate-200 rounded-lg p-5 space-y-3"
                  >
                    <div className="h-3 w-24 bg-slate-200 rounded" />
                    <div className="h-7 w-16 bg-slate-200 rounded" />
                    <div className="h-3 w-28 bg-slate-100 rounded" />
                  </div>
                ))}
              </div>
              <div className="bg-white border border-slate-200 rounded-lg h-72" />
            </div>
          ) : loadError ? (
            <div className="bg-white border border-red-200 rounded-lg p-6 max-w-2xl space-y-4">
              <h2 className="text-base font-semibold text-red-900">
                Could not load CityMind data
              </h2>
              <p className="text-xs text-slate-700 font-mono bg-slate-50 border border-slate-200 rounded p-3 overflow-x-auto">
                {loadError}
              </p>
              {loadError.includes('PGRST205') && (
                <div className="space-y-2.5 text-sm text-slate-700">
                  <p>
                    CityMind is connected to your Supabase project, but the
                    required tables (<span className="font-mono">city_readings</span>{' '}
                    and <span className="font-mono">city_alerts</span>) have not
                    been created yet. Run this SQL in your Supabase Dashboard
                    &rarr; SQL Editor, then click Retry:
                  </p>
                  <pre className="p-3 bg-slate-50 border border-slate-200 rounded text-xs font-mono text-slate-800 overflow-x-auto leading-relaxed">
{`create table if not exists public.city_readings (
  id bigint generated by default as identity primary key,
  category text not null check (category in ('traffic','pollution','water','energy','waste')),
  area text not null,
  value double precision not null check (value >= 0),
  unit text not null,
  notes text default '',
  latitude double precision,
  longitude double precision,
  recorded_at timestamptz not null default now(),
  created_at timestamptz not null default now()
);

create table if not exists public.city_alerts (
  id bigint generated by default as identity primary key,
  category text not null,
  area text not null,
  message text not null,
  severity text not null default 'Medium',
  status text not null default 'Open' check (status in ('Open','Resolved')),
  created_at timestamptz not null default now()
);`}
                  </pre>
                </div>
              )}
              <button
                type="button"
                onClick={() => {
                  setLoading(true);
                  loadState();
                }}
                className="inline-flex items-center gap-2 px-4 py-2 text-xs font-medium text-white bg-[#0F4C81] rounded-md hover:bg-[#0B3B65] transition-colors whitespace-nowrap"
              >
                <RefreshCw className="w-3.5 h-3.5" />
                Retry connection
              </button>
            </div>
          ) : (
            <>
              {activeSection === 'dashboard' && (
                <DashboardView
                  readings={readings}
                  alerts={alerts}
                  onNavigate={setActiveSection}
                  onResolveAlert={handleResolveAlert}
                  resolvingAlertId={resolvingAlertId}
                  onRefresh={handleRefresh}
                  refreshing={refreshing}
                  lastSyncedAt={lastSyncedAt}
                />
              )}

              {activeSection === 'satellite-map' && (
                <SatelliteMapView
                  apiKey={mapsApiKey}
                  readings={readings}
                  alerts={alerts}
                  onSaveReading={handleSaveReading}
                  onUpdateLocation={handleUpdateReadingLocation}
                />
              )}

              {activeSection === 'add-reading' && (
                <AddReadingView onSaveReading={handleSaveReading} />
              )}

              {activeSection === 'all-readings' && (
                <AllReadingsView
                  readings={readings}
                  onDeleteReading={handleDeleteReading}
                  onBulkDeleteReadings={handleBulkDeleteReadings}
                  onUpdateReading={handleUpdateReading}
                  deletingId={deletingReadingId}
                  onNavigate={setActiveSection}
                  onGenerateRandom={handleGenerateRandom}
                  generatingRandom={mutatingDataset}
                />
              )}

              {activeSection === 'alerts' && (
                <AlertsView
                  alerts={alerts}
                  onResolveAlert={handleResolveAlert}
                  onResolveAllAlerts={handleResolveAllAlerts}
                  resolvingAlertId={resolvingAlertId}
                />
              )}

              {activeSection === 'predictions' && (
                <PredictionsView readings={readings} />
              )}

              {activeSection === 'csv-upload' && (
                <CsvUploadView onImportRows={handleBulkImport} />
              )}
            </>
          )}
        </main>

        {/* Quiet academic footer with real dataset controls */}
        <footer className="border-t border-slate-200 bg-white px-4 sm:px-8 py-4">
          <div className="max-w-[1280px] mx-auto flex flex-wrap items-center justify-between gap-4 text-xs text-slate-500">
            <p>
              CityMind is an academic prototype. Use verified datasets for
              analysis; do not interpret sample readings as live city
              measurements.
            </p>
            <div className="flex items-center gap-4 shrink-0">
              <button
                type="button"
                disabled={mutatingDataset}
                onClick={() => handleGenerateRandom(20)}
                className="text-slate-600 hover:text-slate-900 underline-offset-2 hover:underline disabled:opacity-50 whitespace-nowrap"
              >
                {mutatingDataset ? 'Generating...' : 'Generate random data'}
              </button>
              {storageMode === 'local' && (
                <>
                  <span aria-hidden="true" className="text-slate-300">
                    ·
                  </span>
                  <button
                    type="button"
                    disabled={mutatingDataset}
                    onClick={handleSeedSample}
                    className="text-slate-600 hover:text-slate-900 underline-offset-2 hover:underline disabled:opacity-50 whitespace-nowrap"
                  >
                    Restore sample dataset
                  </button>
                  <span aria-hidden="true" className="text-slate-300">
                    ·
                  </span>
                  <button
                    type="button"
                    disabled={mutatingDataset}
                    onClick={handleResetEmpty}
                    className="text-slate-600 hover:text-red-700 underline-offset-2 hover:underline disabled:opacity-50 whitespace-nowrap"
                  >
                    Clear all data
                  </button>
                </>
              )}
            </div>
          </div>
        </footer>
      </div>
      </div>
    </div>
  );
}
