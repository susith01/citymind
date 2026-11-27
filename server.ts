import dotenv from 'dotenv';
import express from 'express';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

dotenv.config();

type CategoryKey = 'traffic' | 'pollution' | 'water' | 'energy' | 'waste';

interface CityReading {
  id: number;
  category: CategoryKey;
  area: string;
  value: number;
  unit: string;
  notes: string;
  latitude?: number | null;
  longitude?: number | null;
  recorded_at: string;
  created_at: string;
}

interface CityAlert {
  id: number;
  category: CategoryKey;
  area: string;
  message: string;
  severity: 'High' | 'Medium';
  status: 'Open' | 'Resolved';
  created_at: string;
}

interface StoreFile {
  nextReadingId: number;
  nextAlertId: number;
  readings: CityReading[];
  alerts: CityAlert[];
}

const CATEGORIES: Record<CategoryKey, { label: string; unit: string }> = {
  traffic: { label: 'Traffic', unit: 'vehicles/hour' },
  pollution: { label: 'Air pollution (AQI)', unit: 'AQI' },
  water: { label: 'Water usage', unit: 'litres' },
  energy: { label: 'Energy usage', unit: 'kWh' },
  waste: { label: 'Waste level', unit: '%' },
};

// Exact demonstration thresholds from citymind_logic.py
const LIMITS: Record<CategoryKey, { high: number; description: string }> = {
  traffic: { high: 800, description: 'Heavy traffic level' },
  pollution: { high: 150, description: 'High AQI reading' },
  water: { high: 20000, description: 'Unusually high water usage' },
  energy: { high: 12000, description: 'High energy consumption' },
  waste: { high: 85, description: 'Waste container nearing capacity' },
};

const VALID_CATEGORIES = new Set<string>(Object.keys(CATEGORIES));

function isCategoryKey(value: string): value is CategoryKey {
  return VALID_CATEGORIES.has(value);
}

function checkReading(reading: {
  category: CategoryKey;
  area: string;
  value: number;
  unit: string;
}): Omit<CityAlert, 'id' | 'created_at'> | null {
  const limit = LIMITS[reading.category];
  if (!limit) return null;

  const numericValue = Number(reading.value);
  if (numericValue <= limit.high) return null;

  return {
    category: reading.category,
    area: reading.area || 'Unknown',
    message: `${limit.description}: ${numericValue} ${reading.unit} in ${reading.area || 'Unknown'}.`,
    severity: 'High',
    status: 'Open',
  };
}

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const DATA_DIR = path.resolve(__dirname, '.data');
const STORE_PATH = path.resolve(DATA_DIR, 'citymind-store.json');

const SUPABASE_URL = (process.env.SUPABASE_URL || '').trim().replace(/\/$/, '');
const SUPABASE_KEY = (process.env.SUPABASE_SERVICE_ROLE_KEY || '').trim();
const USE_SUPABASE = Boolean(
  SUPABASE_URL &&
    SUPABASE_KEY &&
    !SUPABASE_URL.includes('YOUR-PROJECT-REF') &&
    !SUPABASE_KEY.includes('YOUR_SERVER_SIDE_SERVICE_ROLE_KEY')
);

// Synthetic grid coordinates for the academic prototype's demo zone names
const DEMO_ZONE_COORDS: Record<string, { lat: number; lng: number }> = {
  'Central Road': { lat: 37.7793, lng: -122.4193 },
  'East Ring': { lat: 37.7818, lng: -122.3982 },
  'North Zone': { lat: 37.7985, lng: -122.4165 },
  'Harbor District': { lat: 37.8044, lng: -122.4052 },
  'Zone A': { lat: 37.7685, lng: -122.4355 },
  'Zone B': { lat: 37.7595, lng: -122.4268 },
  'Central Ward': { lat: 37.7742, lng: -122.4112 },
  'Tech Park': { lat: 37.7676, lng: -122.3935 },
  'Market Area': { lat: 37.7852, lng: -122.4084 },
  'Transit Plaza': { lat: 37.7897, lng: -122.3968 },
};

function createSeedStore(): StoreFile {
  const now = Date.now();
  const hour = 60 * 60 * 1000;

  const rawSamples: {
    category: CategoryKey;
    area: string;
    value: number;
    notes: string;
    hoursAgo: number;
  }[] = [
    // Traffic readings across Central Road & East Ring
    { category: 'traffic', area: 'Central Road', value: 520, notes: 'Morning flow baseline', hoursAgo: 18 },
    { category: 'traffic', area: 'East Ring', value: 490, notes: 'Steady arterial movement', hoursAgo: 15 },
    { category: 'traffic', area: 'Central Road', value: 650, notes: 'Afternoon sample', hoursAgo: 11 },
    { category: 'traffic', area: 'East Ring', value: 730, notes: 'Pre-peak buildup', hoursAgo: 7 },
    { category: 'traffic', area: 'Central Road', value: 865, notes: 'Evening rush congestion', hoursAgo: 3 },

    // Pollution readings across North Zone & Harbor District
    { category: 'pollution', area: 'North Zone', value: 88, notes: 'Early morning air quality', hoursAgo: 17 },
    { category: 'pollution', area: 'Harbor District', value: 102, notes: 'Moderate port activity', hoursAgo: 13 },
    { category: 'pollution', area: 'North Zone', value: 110, notes: 'Demo AQI midday check', hoursAgo: 9 },
    { category: 'pollution', area: 'Harbor District', value: 138, notes: 'Low wind dispersion', hoursAgo: 5 },
    { category: 'pollution', area: 'North Zone', value: 162, notes: 'High particulate reading', hoursAgo: 2 },

    // Water readings across Zone A & Zone B
    { category: 'water', area: 'Zone A', value: 12000, notes: 'Daily usage baseline', hoursAgo: 16 },
    { category: 'water', area: 'Zone B', value: 14800, notes: 'Residential morning peak', hoursAgo: 12 },
    { category: 'water', area: 'Zone A', value: 16900, notes: 'Midday municipal demand', hoursAgo: 8 },
    { category: 'water', area: 'Zone B', value: 18400, notes: 'Irrigation schedule active', hoursAgo: 4 },

    // Energy readings across Central Ward & Tech Park
    { category: 'energy', area: 'Central Ward', value: 7500, notes: 'Sample usage baseline', hoursAgo: 16 },
    { category: 'energy', area: 'Tech Park', value: 9200, notes: 'Commercial HVAC load', hoursAgo: 11 },
    { category: 'energy', area: 'Central Ward', value: 10400, notes: 'Afternoon grid draw', hoursAgo: 6 },
    { category: 'energy', area: 'Tech Park', value: 12650, notes: 'Peak cooling demand', hoursAgo: 2 },

    // Waste readings across Market Area & Transit Plaza
    { category: 'waste', area: 'Market Area', value: 48, notes: 'Post-collection level', hoursAgo: 14 },
    { category: 'waste', area: 'Transit Plaza', value: 60, notes: 'Container level midday', hoursAgo: 9 },
    { category: 'waste', area: 'Market Area', value: 74, notes: 'Afternoon vendor volume', hoursAgo: 5 },
    { category: 'waste', area: 'Market Area', value: 89, notes: 'Nearing container capacity', hoursAgo: 1 },
  ];

  const readings: CityReading[] = [];
  const alerts: CityAlert[] = [];
  let nextReadingId = 1;
  let nextAlertId = 1;

  const chronological = [...rawSamples].sort((a, b) => b.hoursAgo - a.hoursAgo);

  for (const sample of chronological) {
    const ts = new Date(now - sample.hoursAgo * hour).toISOString();
    const coords = DEMO_ZONE_COORDS[sample.area];
    const reading: CityReading = {
      id: nextReadingId++,
      category: sample.category,
      area: sample.area,
      value: sample.value,
      unit: CATEGORIES[sample.category].unit,
      notes: sample.notes,
      latitude: coords ? coords.lat : null,
      longitude: coords ? coords.lng : null,
      recorded_at: ts,
      created_at: ts,
    };
    readings.push(reading);

    const triggered = checkReading(reading);
    if (triggered) {
      alerts.push({
        id: nextAlertId++,
        ...triggered,
        // Mark the oldest alert as Resolved to demonstrate both states
        status: alerts.length === 0 ? 'Resolved' : 'Open',
        created_at: ts,
      });
    }
  }

  return {
    nextReadingId,
    nextAlertId,
    readings,
    alerts,
  };
}

function readLocalStore(): StoreFile {
  try {
    if (!fs.existsSync(STORE_PATH)) {
      const seed = createSeedStore();
      writeLocalStore(seed);
      return seed;
    }
    const raw = fs.readFileSync(STORE_PATH, 'utf-8');
    const parsed = JSON.parse(raw) as StoreFile;
    if (!Array.isArray(parsed.readings) || !Array.isArray(parsed.alerts)) {
      const seed = createSeedStore();
      writeLocalStore(seed);
      return seed;
    }
    // Backfill demo zone coordinates for pre-existing local seed rows
    let migrated = false;
    for (const r of parsed.readings) {
      if (
        (r.latitude === undefined || r.latitude === null) &&
        (r.longitude === undefined || r.longitude === null) &&
        DEMO_ZONE_COORDS[r.area]
      ) {
        r.latitude = DEMO_ZONE_COORDS[r.area].lat;
        r.longitude = DEMO_ZONE_COORDS[r.area].lng;
        migrated = true;
      }
    }
    if (migrated) {
      writeLocalStore(parsed);
    }
    return parsed;
  } catch {
    const seed = createSeedStore();
    writeLocalStore(seed);
    return seed;
  }
}

function writeLocalStore(store: StoreFile): void {
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
  fs.writeFileSync(STORE_PATH, JSON.stringify(store, null, 2), 'utf-8');
}

async function supabaseRequest<T>(
  table: string,
  options: {
    method?: string;
    query?: string;
    body?: unknown;
  } = {}
): Promise<T> {
  const { method = 'GET', query = '', body } = options;
  const url = `${SUPABASE_URL}/rest/v1/${table}${query ? `?${query}` : ''}`;
  const res = await fetch(url, {
    method,
    headers: {
      apikey: SUPABASE_KEY,
      Authorization: `Bearer ${SUPABASE_KEY}`,
      'Content-Type': 'application/json',
      Prefer: 'return=representation',
    },
    body: body !== undefined ? JSON.stringify(body) : undefined,
  });

  if (!res.ok) {
    const text = await res.text();
    throw new Error(`Supabase error (${res.status}): ${text}`);
  }

  const contentType = res.headers.get('content-type') || '';
  if (!contentType.includes('application/json')) {
    return [] as unknown as T;
  }
  return (await res.json()) as T;
}

async function fetchAllState(): Promise<{
  readings: CityReading[];
  alerts: CityAlert[];
  storageMode: 'local' | 'supabase';
}> {
  if (USE_SUPABASE) {
    const [readings, alerts] = await Promise.all([
      supabaseRequest<CityReading[]>('city_readings', {
        query: 'select=*&order=recorded_at.desc&limit=1000',
      }),
      supabaseRequest<CityAlert[]>('city_alerts', {
        query: 'select=*&order=created_at.desc&limit=500',
      }),
    ]);
    return { readings, alerts, storageMode: 'supabase' };
  }

  const store = readLocalStore();
  const readings = [...store.readings].sort(
    (a, b) => new Date(b.recorded_at).getTime() - new Date(a.recorded_at).getTime()
  );
  const alerts = [...store.alerts].sort(
    (a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime()
  );
  return { readings, alerts, storageMode: 'local' };
}

function parseOptionalCoord(
  value: unknown,
  min: number,
  max: number
): number | null {
  if (value === undefined || value === null || value === '') return null;
  const num = Number(value);
  if (!Number.isFinite(num) || num < min || num > max) return null;
  return Math.round(num * 1000000) / 1000000;
}

async function insertReading(input: {
  category: CategoryKey;
  area: string;
  value: number;
  notes: string;
  latitude?: number | null;
  longitude?: number | null;
  recorded_at?: string | null;
}): Promise<{ reading: CityReading; alert: CityAlert | null }> {
  const payload: {
    category: CategoryKey;
    area: string;
    value: number;
    unit: string;
    notes: string;
    recorded_at?: string;
  } = {
    category: input.category,
    area: input.area.trim(),
    value: Number(input.value),
    unit: CATEGORIES[input.category].unit,
    notes: input.notes.trim(),
  };

  if (input.recorded_at) {
    payload.recorded_at = input.recorded_at;
  }

  const latitude = parseOptionalCoord(input.latitude, -90, 90);
  const longitude = parseOptionalCoord(input.longitude, -180, 180);

  if (USE_SUPABASE) {
    const supabaseBody =
      latitude !== null && longitude !== null
        ? { ...payload, latitude, longitude }
        : payload;

    let insertedReadings: CityReading[];
    try {
      insertedReadings = await supabaseRequest<CityReading[]>('city_readings', {
        method: 'POST',
        body: supabaseBody,
      });
    } catch (err) {
      // Fallback if latitude/longitude columns were not added to Supabase yet
      if (
        latitude !== null &&
        longitude !== null &&
        err instanceof Error &&
        err.message.includes('PGRST204')
      ) {
        insertedReadings = await supabaseRequest<CityReading[]>('city_readings', {
          method: 'POST',
          body: payload,
        });
      } else {
        throw err;
      }
    }

    const saved = insertedReadings[0];
    const alertCandidate = checkReading(saved);
    let createdAlert: CityAlert | null = null;
    if (alertCandidate) {
      const insertedAlerts = await supabaseRequest<CityAlert[]>('city_alerts', {
        method: 'POST',
        body: alertCandidate,
      });
      createdAlert = insertedAlerts[0] || null;
    }
    return { reading: saved, alert: createdAlert };
  }

  const store = readLocalStore();
  const timestampIso = input.recorded_at || new Date().toISOString();
  const saved: CityReading = {
    id: store.nextReadingId++,
    category: payload.category,
    area: payload.area,
    value: payload.value,
    unit: payload.unit,
    notes: payload.notes,
    latitude: latitude !== null && longitude !== null ? latitude : null,
    longitude: latitude !== null && longitude !== null ? longitude : null,
    recorded_at: timestampIso,
    created_at: timestampIso,
  };
  store.readings.push(saved);

  const alertCandidate = checkReading(saved);
  let createdAlert: CityAlert | null = null;
  if (alertCandidate) {
    createdAlert = {
      id: store.nextAlertId++,
      ...alertCandidate,
      created_at: timestampIso,
    };
    store.alerts.push(createdAlert);
  }

  writeLocalStore(store);
  return { reading: saved, alert: createdAlert };
}

interface RandomZonePreset {
  area: string;
  dLat: number;
  dLng: number;
}

const RANDOM_ZONES_BY_CATEGORY: Record<CategoryKey, RandomZonePreset[]> = {
  traffic: [
    { area: 'Main Road', dLat: 0.0, dLng: 0.0 },
    { area: 'East Ring', dLat: 0.0085, dLng: 0.0155 },
    { area: 'Central Junction', dLat: -0.0062, dLng: 0.0094 },
  ],
  pollution: [
    { area: 'North Industrial Park', dLat: 0.0192, dLng: -0.0078 },
    { area: 'Central Junction', dLat: -0.0062, dLng: 0.0094 },
    { area: 'Harbor Road', dLat: 0.0145, dLng: 0.0182 },
  ],
  water: [
    { area: 'Zone A', dLat: -0.0124, dLng: -0.0142 },
    { area: 'Zone B', dLat: -0.0185, dLng: -0.0046 },
    { area: 'Riverside Ward', dLat: 0.0054, dLng: -0.0168 },
  ],
  energy: [
    { area: 'Tech Park', dLat: -0.0098, dLng: 0.0215 },
    { area: 'Central Ward', dLat: 0.0038, dLng: 0.0062 },
    { area: 'South Residential', dLat: -0.0162, dLng: 0.0074 },
  ],
  waste: [
    { area: 'Market Area', dLat: 0.0112, dLng: -0.0034 },
    { area: 'Transit Plaza', dLat: 0.0042, dLng: 0.0138 },
    { area: 'Civic Square', dLat: -0.0036, dLng: -0.0096 },
  ],
};

const RANDOM_NOTES: Record<CategoryKey, string[]> = {
  traffic: [
    'Automated intersection count',
    'Arterial corridor check',
    'Commuter flow snapshot',
    'Peak lane sensor log',
  ],
  pollution: [
    'Ambient particulate sample',
    'Roadside AQI monitor',
    'Midday air quality check',
    'Low wind dispersion log',
  ],
  water: [
    'Municipal main meter log',
    'Distribution zone demand',
    'Scheduled pump check',
    'Residential supply sample',
  ],
  energy: [
    'Substation feeder reading',
    'Commercial HVAC load log',
    'District grid demand check',
    'Peak transformer sample',
  ],
  waste: [
    'Smart bin fill sensor',
    'Pre-collection check',
    'Public plaza container log',
    'Transfer point audit',
  ],
};

function randomBetween(min: number, max: number): number {
  return min + Math.random() * (max - min);
}

function generateRandomValue(category: CategoryKey, forceHigh: boolean): number {
  const highLimit = LIMITS[category].high;
  if (forceHigh) {
    const raw = randomBetween(highLimit * 1.04, highLimit * 1.24);
    if (category === 'waste') return Math.min(99, Math.round(raw));
    if (category === 'water' || category === 'energy') return Math.round(raw / 50) * 50;
    return Math.round(raw);
  }

  switch (category) {
    case 'traffic':
      return Math.round(randomBetween(260, 780));
    case 'pollution':
      return Math.round(randomBetween(45, 146));
    case 'water':
      return Math.round(randomBetween(8500, 19400) / 50) * 50;
    case 'energy':
      return Math.round(randomBetween(5200, 11600) / 50) * 50;
    case 'waste':
      return Math.round(randomBetween(28, 82));
  }
}

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '2mb' }));

  app.get('/api/supabase-status', async (_req, res) => {
    if (!USE_SUPABASE) {
      res.json({
        configured: false,
        storageMode: 'local',
        tables: { city_readings: false, city_alerts: false },
      });
      return;
    }

    const checkTable = async (name: string) => {
      try {
        await supabaseRequest(name, { query: 'select=id&limit=1' });
        return { ok: true, error: null as string | null };
      } catch (err) {
        return {
          ok: false,
          error: err instanceof Error ? err.message : 'Unknown error',
        };
      }
    };

    const [readingsStatus, alertsStatus] = await Promise.all([
      checkTable('city_readings'),
      checkTable('city_alerts'),
    ]);

    res.json({
      configured: true,
      storageMode: 'supabase',
      tables: {
        city_readings: readingsStatus.ok,
        city_alerts: alertsStatus.ok,
      },
      errors: {
        city_readings: readingsStatus.error,
        city_alerts: alertsStatus.error,
      },
    });
  });

  app.get('/api/maps-config', (_req, res) => {
    const apiKey = (
      process.env.VITE_GOOGLE_MAPS_API_KEY ||
      process.env.GOOGLE_MAPS_API_KEY ||
      ''
    ).trim();
    res.json({ apiKey });
  });

  app.get('/api/state', async (_req, res) => {
    try {
      const state = await fetchAllState();
      res.json(state);
    } catch (error) {
      res.status(500).json({
        error: error instanceof Error ? error.message : 'Failed to load data.',
      });
    }
  });

  app.post('/api/readings', async (req, res) => {
    try {
      const rawCategory = String(req.body?.category ?? '').trim().toLowerCase();
      const area = String(req.body?.area ?? '').trim();
      const value = Number(req.body?.value);
      const notes = String(req.body?.notes ?? '');
      const latitude = parseOptionalCoord(req.body?.latitude, -90, 90);
      const longitude = parseOptionalCoord(req.body?.longitude, -180, 180);

      if (!isCategoryKey(rawCategory)) {
        res.status(400).json({ error: 'Invalid monitoring category.' });
        return;
      }
      if (!area) {
        res.status(400).json({ error: 'Please enter an area or location.' });
        return;
      }
      if (!Number.isFinite(value) || value < 0) {
        res.status(400).json({ error: 'Measured value must be a number >= 0.' });
        return;
      }

      const result = await insertReading({
        category: rawCategory,
        area,
        value,
        notes,
        latitude,
        longitude,
      });
      res.status(201).json(result);
    } catch (error) {
      res.status(500).json({
        error: error instanceof Error ? error.message : 'Failed to save reading.',
      });
    }
  });

  app.patch('/api/readings/:id/location', async (req, res) => {
    try {
      const id = Number(req.params.id);
      const latitude = parseOptionalCoord(req.body?.latitude, -90, 90);
      const longitude = parseOptionalCoord(req.body?.longitude, -180, 180);

      if (!Number.isInteger(id)) {
        res.status(400).json({ error: 'Invalid reading ID.' });
        return;
      }
      if (latitude === null || longitude === null) {
        res.status(400).json({ error: 'Valid latitude and longitude are required.' });
        return;
      }

      if (USE_SUPABASE) {
        const updated = await supabaseRequest<CityReading[]>('city_readings', {
          method: 'PATCH',
          query: `id=eq.${id}`,
          body: { latitude, longitude },
        });
        res.json({ reading: updated[0] || null });
        return;
      }

      const store = readLocalStore();
      const target = store.readings.find((r) => r.id === id);
      if (!target) {
        res.status(404).json({ error: 'Reading not found.' });
        return;
      }
      target.latitude = latitude;
      target.longitude = longitude;
      writeLocalStore(store);
      res.json({ reading: target });
    } catch (error) {
      res.status(500).json({
        error: error instanceof Error ? error.message : 'Failed to update location.',
      });
    }
  });

  app.post('/api/readings/bulk', async (req, res) => {
    try {
      const rows = Array.isArray(req.body?.rows) ? req.body.rows : [];
      if (rows.length === 0) {
        res.status(400).json({ error: 'No rows provided for import.' });
        return;
      }

      let importedCount = 0;
      let skippedCount = 0;
      let alertsTriggered = 0;

      for (const row of rows) {
        const rawCategory = String(row?.category ?? '').trim().toLowerCase();
        const area = String(row?.area ?? '').trim();
        const value = Number(row?.value);
        const notes = String(row?.notes ?? '');
        const latitude = parseOptionalCoord(row?.latitude, -90, 90);
        const longitude = parseOptionalCoord(row?.longitude, -180, 180);

        if (!isCategoryKey(rawCategory) || !area || !Number.isFinite(value) || value < 0) {
          skippedCount++;
          continue;
        }

        const { alert } = await insertReading({
          category: rawCategory,
          area,
          value,
          notes,
          latitude,
          longitude,
        });
        importedCount++;
        if (alert) {
          alertsTriggered++;
        }
      }

      const state = await fetchAllState();
      res.status(201).json({
        importedCount,
        skippedCount,
        alertsTriggered,
        ...state,
      });
    } catch (error) {
      res.status(500).json({
        error: error instanceof Error ? error.message : 'Bulk CSV import failed.',
      });
    }
  });

  app.patch('/api/readings/:id', async (req, res) => {
    try {
      const id = Number(req.params.id);
      if (!Number.isInteger(id)) {
        res.status(400).json({ error: 'Invalid reading ID.' });
        return;
      }

      const rawCategory = String(req.body?.category ?? '').trim().toLowerCase();
      const area = String(req.body?.area ?? '').trim();
      const value = Number(req.body?.value);
      const notes = String(req.body?.notes ?? '').trim();
      const hasLatInput = req.body?.latitude !== undefined;
      const hasLngInput = req.body?.longitude !== undefined;
      const latitude = parseOptionalCoord(req.body?.latitude, -90, 90);
      const longitude = parseOptionalCoord(req.body?.longitude, -180, 180);

      if (!isCategoryKey(rawCategory)) {
        res.status(400).json({ error: 'Invalid monitoring category.' });
        return;
      }
      if (!area) {
        res.status(400).json({ error: 'Please enter an area or location.' });
        return;
      }
      if (!Number.isFinite(value) || value < 0) {
        res.status(400).json({ error: 'Measured value must be a number >= 0.' });
        return;
      }

      const unit = CATEGORIES[rawCategory].unit;
      const baseUpdate: Record<string, unknown> = {
        category: rawCategory,
        area,
        value,
        unit,
        notes,
      };

      if (hasLatInput || hasLngInput) {
        if (latitude !== null && longitude !== null) {
          baseUpdate.latitude = latitude;
          baseUpdate.longitude = longitude;
        } else if (
          (req.body?.latitude === null || req.body?.latitude === '') &&
          (req.body?.longitude === null || req.body?.longitude === '')
        ) {
          baseUpdate.latitude = null;
          baseUpdate.longitude = null;
        }
      }

      if (USE_SUPABASE) {
        let updated: CityReading[];
        try {
          updated = await supabaseRequest<CityReading[]>('city_readings', {
            method: 'PATCH',
            query: `id=eq.${id}`,
            body: baseUpdate,
          });
        } catch (err) {
          if (err instanceof Error && err.message.includes('PGRST204')) {
            const { latitude: _lat, longitude: _lng, ...withoutCoords } = baseUpdate;
            updated = await supabaseRequest<CityReading[]>('city_readings', {
              method: 'PATCH',
              query: `id=eq.${id}`,
              body: withoutCoords,
            });
          } else {
            throw err;
          }
        }

        const saved = updated[0];
        if (!saved) {
          res.status(404).json({ error: 'Reading not found.' });
          return;
        }

        const alertCandidate = checkReading(saved);
        let createdAlert: CityAlert | null = null;
        if (alertCandidate) {
          const insertedAlerts = await supabaseRequest<CityAlert[]>('city_alerts', {
            method: 'POST',
            body: alertCandidate,
          });
          createdAlert = insertedAlerts[0] || null;
        }
        res.json({ reading: saved, alert: createdAlert });
        return;
      }

      const store = readLocalStore();
      const target = store.readings.find((r) => r.id === id);
      if (!target) {
        res.status(404).json({ error: 'Reading not found.' });
        return;
      }
      target.category = rawCategory;
      target.area = area;
      target.value = value;
      target.unit = unit;
      target.notes = notes;
      if (hasLatInput || hasLngInput) {
        if (latitude !== null && longitude !== null) {
          target.latitude = latitude;
          target.longitude = longitude;
        } else if (
          (req.body?.latitude === null || req.body?.latitude === '') &&
          (req.body?.longitude === null || req.body?.longitude === '')
        ) {
          target.latitude = null;
          target.longitude = null;
        }
      }

      const alertCandidate = checkReading(target);
      let createdAlert: CityAlert | null = null;
      if (alertCandidate) {
        createdAlert = {
          id: store.nextAlertId++,
          ...alertCandidate,
          created_at: new Date().toISOString(),
        };
        store.alerts.push(createdAlert);
      }

      writeLocalStore(store);
      res.json({ reading: target, alert: createdAlert });
    } catch (error) {
      res.status(500).json({
        error: error instanceof Error ? error.message : 'Failed to update reading.',
      });
    }
  });

  app.post('/api/readings/bulk-delete', async (req, res) => {
    try {
      const rawIds = Array.isArray(req.body?.ids) ? req.body.ids : [];
      const ids = Array.from(
        new Set(rawIds.map((v: unknown) => Number(v)).filter((n: number) => Number.isInteger(n)))
      );
      if (ids.length === 0) {
        res.status(400).json({ error: 'No valid reading IDs provided.' });
        return;
      }

      if (USE_SUPABASE) {
        await supabaseRequest('city_readings', {
          method: 'DELETE',
          query: `id=in.(${ids.join(',')})`,
        });
        res.json({ deletedIds: ids });
        return;
      }

      const idSet = new Set(ids);
      const store = readLocalStore();
      store.readings = store.readings.filter((r) => !idSet.has(r.id));
      writeLocalStore(store);
      res.json({ deletedIds: ids });
    } catch (error) {
      res.status(500).json({
        error:
          error instanceof Error ? error.message : 'Failed to delete readings.',
      });
    }
  });

  app.post('/api/readings/random', async (req, res) => {
    try {
      const requested = Number(req.body?.count);
      const count = Number.isFinite(requested)
        ? Math.max(5, Math.min(50, Math.round(requested)))
        : 20;

      const existingState = await fetchAllState();
      const geotagged = existingState.readings.find(
        (r) =>
          typeof r.latitude === 'number' &&
          Number.isFinite(r.latitude) &&
          typeof r.longitude === 'number' &&
          Number.isFinite(r.longitude)
      );
      const anchorLat = geotagged?.latitude ?? 37.7793;
      const anchorLng = geotagged?.longitude ?? -122.4193;

      const categoryList: CategoryKey[] = [
        'traffic',
        'pollution',
        'water',
        'energy',
        'waste',
      ];
      const now = Date.now();
      const stepMs = Math.max(15, Math.floor((24 * 60) / count)) * 60 * 1000;

      let generatedCount = 0;
      let alertsTriggered = 0;

      for (let i = 0; i < count; i++) {
        const category = categoryList[i % categoryList.length];
        const zones = RANDOM_ZONES_BY_CATEGORY[category];
        // Pick from first 2 zones most frequently so area-level regression has >= 3 readings
        const zone = zones[Math.floor(i / categoryList.length) % 2 === 0 ? 0 : Math.min(1, zones.length - 1)];
        const notesPool = RANDOM_NOTES[category];
        const note = notesPool[Math.floor(Math.random() * notesPool.length)];

        // Trigger roughly 1 high alert per category on the most recent wave
        const isLastWave = i >= count - categoryList.length;
        const forceHigh = (isLastWave && Math.random() < 0.7) || Math.random() < 0.14;
        const value = generateRandomValue(category, forceHigh);

        const jitterLat = (Math.random() - 0.5) * 0.0018;
        const jitterLng = (Math.random() - 0.5) * 0.0018;
        const latitude = Math.round((anchorLat + zone.dLat + jitterLat) * 100000) / 100000;
        const longitude = Math.round((anchorLng + zone.dLng + jitterLng) * 100000) / 100000;
        const recordedAt = new Date(now - (count - 1 - i) * stepMs).toISOString();

        const { alert } = await insertReading({
          category,
          area: zone.area,
          value,
          notes: note,
          latitude,
          longitude,
          recorded_at: recordedAt,
        });

        generatedCount++;
        if (alert) {
          alertsTriggered++;
        }
      }

      const state = await fetchAllState();
      res.status(201).json({
        generatedCount,
        alertsTriggered,
        ...state,
      });
    } catch (error) {
      res.status(500).json({
        error:
          error instanceof Error
            ? error.message
            : 'Failed to generate random readings.',
      });
    }
  });

  app.delete('/api/readings/:id', async (req, res) => {
    try {
      const id = Number(req.params.id);
      if (!Number.isInteger(id)) {
        res.status(400).json({ error: 'Invalid reading ID.' });
        return;
      }

      if (USE_SUPABASE) {
        await supabaseRequest('city_readings', {
          method: 'DELETE',
          query: `id=eq.${id}`,
        });
        res.json({ deletedId: id });
        return;
      }

      const store = readLocalStore();
      const before = store.readings.length;
      store.readings = store.readings.filter((r) => r.id !== id);
      if (store.readings.length === before) {
        res.status(404).json({ error: 'Reading not found.' });
        return;
      }
      writeLocalStore(store);
      res.json({ deletedId: id });
    } catch (error) {
      res.status(500).json({
        error: error instanceof Error ? error.message : 'Failed to delete reading.',
      });
    }
  });

  app.patch('/api/alerts/resolve-all', async (_req, res) => {
    try {
      if (USE_SUPABASE) {
        const updated = await supabaseRequest<CityAlert[]>('city_alerts', {
          method: 'PATCH',
          query: 'status=eq.Open',
          body: { status: 'Resolved' },
        });
        res.json({ resolvedCount: updated.length });
        return;
      }

      const store = readLocalStore();
      let resolvedCount = 0;
      for (const alert of store.alerts) {
        if (alert.status === 'Open') {
          alert.status = 'Resolved';
          resolvedCount++;
        }
      }
      writeLocalStore(store);
      res.json({ resolvedCount });
    } catch (error) {
      res.status(500).json({
        error:
          error instanceof Error
            ? error.message
            : 'Failed to resolve open alerts.',
      });
    }
  });

  app.patch('/api/alerts/:id/resolve', async (req, res) => {
    try {
      const id = Number(req.params.id);
      if (!Number.isInteger(id)) {
        res.status(400).json({ error: 'Invalid alert ID.' });
        return;
      }

      if (USE_SUPABASE) {
        const updated = await supabaseRequest<CityAlert[]>('city_alerts', {
          method: 'PATCH',
          query: `id=eq.${id}`,
          body: { status: 'Resolved' },
        });
        res.json({ alert: updated[0] || null });
        return;
      }

      const store = readLocalStore();
      const target = store.alerts.find((a) => a.id === id);
      if (!target) {
        res.status(404).json({ error: 'Alert not found.' });
        return;
      }
      target.status = 'Resolved';
      writeLocalStore(store);
      res.json({ alert: target });
    } catch (error) {
      res.status(500).json({
        error: error instanceof Error ? error.message : 'Failed to resolve alert.',
      });
    }
  });

  app.post('/api/seed', async (_req, res) => {
    try {
      if (USE_SUPABASE) {
        res.status(400).json({
          error: 'Sample dataset seeding is disabled while connected to Supabase.',
        });
        return;
      }
      const seed = createSeedStore();
      writeLocalStore(seed);
      const state = await fetchAllState();
      res.json(state);
    } catch (error) {
      res.status(500).json({
        error: error instanceof Error ? error.message : 'Failed to seed sample data.',
      });
    }
  });

  app.post('/api/reset', async (_req, res) => {
    try {
      if (USE_SUPABASE) {
        res.status(400).json({
          error: 'Resetting tables is disabled while connected to Supabase.',
        });
        return;
      }
      const empty: StoreFile = {
        nextReadingId: 1,
        nextAlertId: 1,
        readings: [],
        alerts: [],
      };
      writeLocalStore(empty);
      const state = await fetchAllState();
      res.json(state);
    } catch (error) {
      res.status(500).json({
        error: error instanceof Error ? error.message : 'Failed to clear data.',
      });
    }
  });

  const isProd = process.env.NODE_ENV === 'production';
  if (!isProd) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  const port = Number(process.env.PORT || 3000);
  app.listen(port, '0.0.0.0', () => {
    console.log(
      `CityMind running on http://0.0.0.0:${port} (${USE_SUPABASE ? 'Supabase' : 'Local JSON store'})`
    );
  });
}

startServer();
