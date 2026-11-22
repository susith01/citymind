export type CategoryKey = 'traffic' | 'pollution' | 'water' | 'energy' | 'waste';

export interface CategoryMeta {
  key: CategoryKey;
  label: string;
  shortLabel: string;
  unit: string;
  highLimit: number;
  alertDescription: string;
  placeholderArea: string;
  sampleValue: number;
  highSampleValue: number;
}

export interface CityReading {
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

export interface CityAlert {
  id: number;
  category: CategoryKey;
  area: string;
  message: string;
  severity: 'High' | 'Medium';
  status: 'Open' | 'Resolved';
  created_at: string;
}

export interface CityMindState {
  readings: CityReading[];
  alerts: CityAlert[];
  storageMode: 'local' | 'supabase';
}

export type NavSection =
  | 'dashboard'
  | 'satellite-map'
  | 'add-reading'
  | 'all-readings'
  | 'alerts'
  | 'predictions'
  | 'csv-upload';

export const CATEGORY_ORDER: CategoryKey[] = [
  'traffic',
  'pollution',
  'water',
  'energy',
  'waste',
];

export const CATEGORIES: Record<CategoryKey, CategoryMeta> = {
  traffic: {
    key: 'traffic',
    label: 'Traffic',
    shortLabel: 'Traffic',
    unit: 'vehicles/hour',
    highLimit: 800,
    alertDescription: 'Heavy traffic level',
    placeholderArea: 'Central Road',
    sampleValue: 650,
    highSampleValue: 920,
  },
  pollution: {
    key: 'pollution',
    label: 'Air pollution (AQI)',
    shortLabel: 'Air pollution',
    unit: 'AQI',
    highLimit: 150,
    alertDescription: 'High AQI reading',
    placeholderArea: 'North Zone',
    sampleValue: 110,
    highSampleValue: 178,
  },
  water: {
    key: 'water',
    label: 'Water usage',
    shortLabel: 'Water usage',
    unit: 'litres',
    highLimit: 20000,
    alertDescription: 'Unusually high water usage',
    placeholderArea: 'Zone A',
    sampleValue: 12000,
    highSampleValue: 22400,
  },
  energy: {
    key: 'energy',
    label: 'Energy usage',
    shortLabel: 'Energy usage',
    unit: 'kWh',
    highLimit: 12000,
    alertDescription: 'High energy consumption',
    placeholderArea: 'Central Ward',
    sampleValue: 7500,
    highSampleValue: 13600,
  },
  waste: {
    key: 'waste',
    label: 'Waste level',
    shortLabel: 'Waste level',
    unit: '%',
    highLimit: 85,
    alertDescription: 'Waste container nearing capacity',
    placeholderArea: 'Market Area',
    sampleValue: 60,
    highSampleValue: 92,
  },
};

export interface RegressionResult {
  predictedNext: number;
  slope: number;
  intercept: number;
  rSquared: number;
  sampleCount: number;
  points: {
    index: number;
    readingId: number | null;
    label: string;
    recordedAt: string;
    area: string;
    actual: number | null;
    fitted: number;
    predicted: number | null;
  }[];
}

/**
 * Exact Ordinary Least Squares (OLS) linear regression matching
 * scikit-learn's LinearRegression in citymind_logic.py.
 * Requires at least 3 chronological readings.
 */
export function computeCategoryRegression(
  readings: CityReading[]
): RegressionResult | null {
  if (readings.length < 3) {
    return null;
  }

  const ordered = [...readings].sort(
    (a, b) =>
      new Date(a.recorded_at).getTime() - new Date(b.recorded_at).getTime()
  );
  const n = ordered.length;
  const ys = ordered.map((r) => Number(r.value));

  let sumX = 0;
  let sumY = 0;
  let sumXY = 0;
  let sumXX = 0;

  for (let i = 0; i < n; i++) {
    sumX += i;
    sumY += ys[i];
    sumXY += i * ys[i];
    sumXX += i * i;
  }

  const denominator = n * sumXX - sumX * sumX;
  const slope =
    denominator === 0 ? 0 : (n * sumXY - sumX * sumY) / denominator;
  const intercept = (sumY - slope * sumX) / n;

  const meanY = sumY / n;
  let ssTot = 0;
  let ssRes = 0;
  for (let i = 0; i < n; i++) {
    const fitted = slope * i + intercept;
    ssTot += (ys[i] - meanY) ** 2;
    ssRes += (ys[i] - fitted) ** 2;
  }
  const rSquared = ssTot === 0 ? 1 : Math.max(0, 1 - ssRes / ssTot);

  const rawNext = slope * n + intercept;
  const predictedNext = Math.round(Math.max(0, rawNext) * 100) / 100;

  const points: RegressionResult['points'] = ordered.map((r, i) => ({
    index: i + 1,
    readingId: r.id,
    label: `#${r.id}`,
    recordedAt: r.recorded_at,
    area: r.area,
    actual: Number(r.value),
    fitted: Math.round(Math.max(0, slope * i + intercept) * 100) / 100,
    predicted: null,
  }));

  points.push({
    index: n + 1,
    readingId: null,
    label: 'Next (Est.)',
    recordedAt: 'Next step',
    area: 'Projected',
    actual: null,
    fitted: predictedNext,
    predicted: predictedNext,
  });

  return {
    predictedNext,
    slope: Math.round(slope * 100) / 100,
    intercept: Math.round(intercept * 100) / 100,
    rSquared: Math.round(rSquared * 1000) / 1000,
    sampleCount: n,
    points,
  };
}

export function formatNumber(value: number): string {
  return new Intl.NumberFormat('en-US', {
    maximumFractionDigits: 2,
  }).format(value);
}

export function formatTimestamp(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) {
    return iso;
  }
  return new Intl.DateTimeFormat('en-US', {
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  }).format(date);
}

export const SAMPLE_CSV_TEXT = `category,area,value,notes
traffic,Central Road,650,Afternoon sample
pollution,North Zone,110,Demo AQI
water,Zone A,12000,Daily usage
energy,Central Ward,7500,Sample usage
waste,Market Area,60,Container level
traffic,East Avenue,845,Evening peak congestion
pollution,Industrial Belt,164,Elevated particulate count`;
