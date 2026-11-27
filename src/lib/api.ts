import type {
  CategoryKey,
  CityAlert,
  CityMindState,
  CityReading,
} from '../types/citymind';

async function parseJson<T>(res: Response): Promise<T> {
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const message =
      typeof data?.error === 'string'
        ? data.error
        : `Request failed with status ${res.status}`;
    throw new Error(message);
  }
  return data as T;
}

export async function fetchCityMindState(): Promise<CityMindState> {
  const res = await fetch('/api/state');
  return parseJson<CityMindState>(res);
}

export async function fetchMapsConfig(): Promise<{ apiKey: string }> {
  const res = await fetch('/api/maps-config');
  return parseJson<{ apiKey: string }>(res);
}

export async function createReading(input: {
  category: CategoryKey;
  area: string;
  value: number;
  notes: string;
  latitude?: number | null;
  longitude?: number | null;
}): Promise<{ reading: CityReading; alert: CityAlert | null }> {
  const res = await fetch('/api/readings', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(input),
  });
  return parseJson<{ reading: CityReading; alert: CityAlert | null }>(res);
}

export async function updateReading(
  id: number,
  input: {
    category: CategoryKey;
    area: string;
    value: number;
    notes: string;
    latitude?: number | null;
    longitude?: number | null;
  }
): Promise<{ reading: CityReading; alert: CityAlert | null }> {
  const res = await fetch(`/api/readings/${id}`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(input),
  });
  return parseJson<{ reading: CityReading; alert: CityAlert | null }>(res);
}

export async function updateReadingLocation(
  id: number,
  coords: { latitude: number; longitude: number }
): Promise<{ reading: CityReading }> {
  const res = await fetch(`/api/readings/${id}/location`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(coords),
  });
  return parseJson<{ reading: CityReading }>(res);
}

export async function bulkImportReadings(
  rows: {
    category: string;
    area: string;
    value: number;
    notes: string;
    latitude?: number | null;
    longitude?: number | null;
  }[]
): Promise<
  CityMindState & {
    importedCount: number;
    skippedCount: number;
    alertsTriggered: number;
  }
> {
  const res = await fetch('/api/readings/bulk', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ rows }),
  });
  return parseJson(res);
}

export async function deleteReading(id: number): Promise<{ deletedId: number }> {
  const res = await fetch(`/api/readings/${id}`, {
    method: 'DELETE',
  });
  return parseJson<{ deletedId: number }>(res);
}

export async function bulkDeleteReadings(
  ids: number[]
): Promise<{ deletedIds: number[] }> {
  const res = await fetch('/api/readings/bulk-delete', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ ids }),
  });
  return parseJson<{ deletedIds: number[] }>(res);
}

export async function resolveAlert(id: number): Promise<{ alert: CityAlert }> {
  const res = await fetch(`/api/alerts/${id}/resolve`, {
    method: 'PATCH',
  });
  return parseJson<{ alert: CityAlert }>(res);
}

export async function resolveAllAlerts(): Promise<{ resolvedCount: number }> {
  const res = await fetch('/api/alerts/resolve-all', {
    method: 'PATCH',
  });
  return parseJson<{ resolvedCount: number }>(res);
}

export async function generateRandomReadings(
  count = 20
): Promise<
  CityMindState & {
    generatedCount: number;
    alertsTriggered: number;
  }
> {
  const res = await fetch('/api/readings/random', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ count }),
  });
  return parseJson(res);
}

export async function seedSampleDataset(): Promise<CityMindState> {
  const res = await fetch('/api/seed', { method: 'POST' });
  return parseJson<CityMindState>(res);
}

export async function resetAllData(): Promise<CityMindState> {
  const res = await fetch('/api/reset', { method: 'POST' });
  return parseJson<CityMindState>(res);
}
