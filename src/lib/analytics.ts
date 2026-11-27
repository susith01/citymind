import {
  CATEGORIES,
  CATEGORY_ORDER,
  type CategoryKey,
  type CityReading,
} from '../types/citymind';

export interface DescriptiveStats {
  count: number;
  mean: number;
  median: number;
  stdDev: number;
  min: number;
  max: number;
  cv: number;
}

export interface ForecastPoint {
  index: number;
  readingId: number | null;
  label: string;
  recordedAt: string;
  area: string;
  actual: number | null;
  fitted: number;
  ema: number | null;
  predicted: number | null;
  ciRange: [number, number] | null;
  ciLower: number | null;
  ciUpper: number | null;
  zScore: number | null;
}

export interface AdvancedForecastResult {
  predictedNext: number;
  horizonPredictions: { step: number; label: string; value: number; lower: number; upper: number }[];
  slope: number;
  intercept: number;
  rSquared: number;
  rmse: number;
  sampleCount: number;
  stats: DescriptiveStats;
  latestZScore: number;
  stepsToLimit: number | null;
  anomalies: { reading: CityReading; zScore: number }[];
  points: ForecastPoint[];
}

export interface CategoryCorrelation {
  categoryA: CategoryKey;
  categoryB: CategoryKey;
  sharedAreas: number;
  pearsonR: number;
  strength: string;
}

export interface ZoneUtilization {
  area: string;
  category: CategoryKey;
  latestReading: CityReading;
  utilizationPct: number;
  status: 'high' | 'near' | 'nominal';
  readingCount: number;
  meanValue: number;
}

// Two-tailed 95% Student-t critical values by degrees of freedom (df = n - 2)
const T_CRIT_95: Record<number, number> = {
  1: 12.706,
  2: 4.303,
  3: 3.182,
  4: 2.776,
  5: 2.571,
  6: 2.447,
  7: 2.365,
  8: 2.306,
  9: 2.262,
  10: 2.228,
  12: 2.179,
  15: 2.131,
  20: 2.086,
  25: 2.06,
  30: 2.042,
};

function getTCritical95(df: number): number {
  if (df <= 1) return T_CRIT_95[1];
  if (T_CRIT_95[df]) return T_CRIT_95[df];
  if (df < 12) return 2.201;
  if (df < 15) return 2.145;
  if (df < 20) return 2.101;
  if (df < 25) return 2.069;
  if (df < 30) return 2.048;
  return 1.96;
}

export function computeDescriptiveStats(values: number[]): DescriptiveStats {
  const count = values.length;
  if (count === 0) {
    return { count: 0, mean: 0, median: 0, stdDev: 0, min: 0, max: 0, cv: 0 };
  }
  const sorted = [...values].sort((a, b) => a - b);
  const sum = values.reduce((acc, v) => acc + v, 0);
  const mean = sum / count;
  const median =
    count % 2 === 1
      ? sorted[(count - 1) / 2]
      : (sorted[count / 2 - 1] + sorted[count / 2]) / 2;

  const variance =
    count > 1
      ? values.reduce((acc, v) => acc + (v - mean) ** 2, 0) / (count - 1)
      : 0;
  const stdDev = Math.sqrt(variance);
  const cv = mean === 0 ? 0 : (stdDev / mean) * 100;

  return {
    count,
    mean: Math.round(mean * 100) / 100,
    median: Math.round(median * 100) / 100,
    stdDev: Math.round(stdDev * 100) / 100,
    min: sorted[0],
    max: sorted[count - 1],
    cv: Math.round(cv * 10) / 10,
  };
}

export function computeZScore(value: number, mean: number, stdDev: number): number {
  if (stdDev <= 1e-9) return 0;
  return Math.round(((value - mean) / stdDev) * 100) / 100;
}

/**
 * Advanced Time-Series Analytics:
 * - Ordinary Least Squares (OLS) regression + R² + Standard Error (RMSE)
 * - 95% Student-t Prediction Interval bands over configurable forecast horizon
 * - Exponential Moving Average (EMA, alpha = 0.4)
 * - Z-Score outlier detection (|z| >= 1.5)
 * - Threshold breach step ETA when slope > 0
 */
export function computeAdvancedForecast(
  readings: CityReading[],
  highLimit: number,
  horizon = 3
): AdvancedForecastResult | null {
  if (readings.length < 3) {
    return null;
  }

  const ordered = [...readings].sort(
    (a, b) =>
      new Date(a.recorded_at).getTime() - new Date(b.recorded_at).getTime()
  );
  const n = ordered.length;
  const ys = ordered.map((r) => Number(r.value));
  const stats = computeDescriptiveStats(ys);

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

  const meanX = sumX / n;
  const sxx = sumXX - (sumX * sumX) / n;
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
  const rmse = Math.sqrt(ssRes / Math.max(1, n - 2));
  const tCrit = getTCritical95(n - 2);

  // Exponential Moving Average (alpha = 0.4)
  const alpha = 0.4;
  const emaValues: number[] = [];
  for (let i = 0; i < n; i++) {
    if (i === 0) {
      emaValues.push(ys[0]);
    } else {
      emaValues.push(alpha * ys[i] + (1 - alpha) * emaValues[i - 1]);
    }
  }

  const anomalies: { reading: CityReading; zScore: number }[] = [];
  const points: ForecastPoint[] = ordered.map((r, i) => {
    const zScore = computeZScore(ys[i], stats.mean, stats.stdDev);
    if (Math.abs(zScore) >= 1.5) {
      anomalies.push({ reading: r, zScore });
    }
    const fittedVal = Math.round(Math.max(0, slope * i + intercept) * 100) / 100;
    return {
      index: i + 1,
      readingId: r.id,
      label: `#${r.id}`,
      recordedAt: r.recorded_at,
      area: r.area,
      actual: ys[i],
      fitted: fittedVal,
      ema: Math.round(emaValues[i] * 100) / 100,
      predicted: null,
      ciRange: null,
      ciLower: null,
      ciUpper: null,
      zScore,
    };
  });

  const safeHorizon = Math.max(1, Math.min(5, horizon));
  const horizonPredictions: AdvancedForecastResult['horizonPredictions'] = [];

  for (let h = 0; h < safeHorizon; h++) {
    const xFuture = n + h;
    const rawPred = Math.max(0, slope * xFuture + intercept);
    const pred = Math.round(rawPred * 100) / 100;

    const leverage = sxx > 0 ? (xFuture - meanX) ** 2 / sxx : 0;
    const margin = tCrit * rmse * Math.sqrt(1 + 1 / n + leverage);
    const lower = Math.round(Math.max(0, rawPred - margin) * 100) / 100;
    const upper = Math.round((rawPred + margin) * 100) / 100;
    const label = h === 0 ? 'Next (+1)' : `+${h + 1}`;

    horizonPredictions.push({
      step: h + 1,
      label,
      value: pred,
      lower,
      upper,
    });

    points.push({
      index: xFuture + 1,
      readingId: null,
      label,
      recordedAt: `Forecast step +${h + 1}`,
      area: 'Projected',
      actual: null,
      fitted: pred,
      ema: null,
      predicted: pred,
      ciRange: [lower, upper],
      ciLower: lower,
      ciUpper: upper,
      zScore: null,
    });
  }

  // Estimate steps from latest reading (n - 1) until OLS line crosses highLimit
  let stepsToLimit: number | null = null;
  if (slope > 0.01 && ys[n - 1] <= highLimit) {
    const crossingX = (highLimit - intercept) / slope;
    const ahead = crossingX - (n - 1);
    if (ahead > 0 && ahead <= 100) {
      stepsToLimit = Math.round(ahead * 10) / 10;
    }
  }

  return {
    predictedNext: horizonPredictions[0].value,
    horizonPredictions,
    slope: Math.round(slope * 100) / 100,
    intercept: Math.round(intercept * 100) / 100,
    rSquared: Math.round(rSquared * 1000) / 1000,
    rmse: Math.round(rmse * 100) / 100,
    sampleCount: n,
    stats,
    latestZScore: computeZScore(ys[n - 1], stats.mean, stats.stdDev),
    stepsToLimit,
    anomalies: anomalies.sort((a, b) => Math.abs(b.zScore) - Math.abs(a.zScore)),
    points,
  };
}

/**
 * Computes pairwise Pearson correlation coefficients (r) across categories
 * that share at least 3 common area names (case-insensitive).
 */
export function computeCrossCategoryCorrelations(
  readings: CityReading[]
): CategoryCorrelation[] {
  const byCategoryArea: Record<CategoryKey, Record<string, { sum: number; count: number }>> = {
    traffic: {},
    pollution: {},
    water: {},
    energy: {},
    waste: {},
  };

  for (const r of readings) {
    const areaKey = r.area.trim().toLowerCase();
    if (!areaKey) continue;
    const bucket = byCategoryArea[r.category][areaKey] || { sum: 0, count: 0 };
    bucket.sum += Number(r.value);
    bucket.count += 1;
    byCategoryArea[r.category][areaKey] = bucket;
  }

  const results: CategoryCorrelation[] = [];

  for (let i = 0; i < CATEGORY_ORDER.length; i++) {
    for (let j = i + 1; j < CATEGORY_ORDER.length; j++) {
      const catA = CATEGORY_ORDER[i];
      const catB = CATEGORY_ORDER[j];
      const areasA = byCategoryArea[catA];
      const areasB = byCategoryArea[catB];

      const shared = Object.keys(areasA).filter((area) => Boolean(areasB[area]));
      if (shared.length < 3) continue;

      const xs = shared.map((a) => areasA[a].sum / areasA[a].count);
      const ys = shared.map((a) => areasB[a].sum / areasB[a].count);

      const meanX = xs.reduce((s, v) => s + v, 0) / xs.length;
      const meanY = ys.reduce((s, v) => s + v, 0) / ys.length;

      let num = 0;
      let denX = 0;
      let denY = 0;
      for (let k = 0; k < shared.length; k++) {
        const dx = xs[k] - meanX;
        const dy = ys[k] - meanY;
        num += dx * dy;
        denX += dx * dx;
        denY += dy * dy;
      }

      const denom = Math.sqrt(denX * denY);
      const r = denom === 0 ? 0 : Math.round((num / denom) * 1000) / 1000;
      const absR = Math.abs(r);

      let strength = 'Weak / negligible';
      if (absR >= 0.7) {
        strength = r >= 0 ? 'Strong positive' : 'Strong negative';
      } else if (absR >= 0.4) {
        strength = r >= 0 ? 'Moderate positive' : 'Moderate negative';
      }

      results.push({
        categoryA: catA,
        categoryB: catB,
        sharedAreas: shared.length,
        pearsonR: r,
        strength,
      });
    }
  }

  return results.sort((a, b) => Math.abs(b.pearsonR) - Math.abs(a.pearsonR));
}

export function computeZoneUtilizations(
  readings: CityReading[]
): ZoneUtilization[] {
  const sorted = [...readings].sort(
    (a, b) =>
      new Date(b.recorded_at).getTime() - new Date(a.recorded_at).getTime()
  );

  const grouped: Record<
    string,
    { latest: CityReading; sum: number; count: number }
  > = {};

  for (const row of sorted) {
    const key = `${row.area}__${row.category}`;
    if (!grouped[key]) {
      grouped[key] = { latest: row, sum: Number(row.value), count: 1 };
    } else {
      grouped[key].sum += Number(row.value);
      grouped[key].count += 1;
    }
  }

  return Object.values(grouped)
    .map(({ latest, sum, count }) => {
      const meta = CATEGORIES[latest.category];
      const pct = Math.round((latest.value / meta.highLimit) * 1000) / 10;
      const status: ZoneUtilization['status'] =
        latest.value > meta.highLimit
          ? 'high'
          : latest.value >= meta.highLimit * 0.8
          ? 'near'
          : 'nominal';
      return {
        area: latest.area,
        category: latest.category,
        latestReading: latest,
        utilizationPct: pct,
        status,
        readingCount: count,
        meanValue: Math.round((sum / count) * 100) / 100,
      };
    })
    .sort((a, b) => b.utilizationPct - a.utilizationPct);
}

/**
 * Great-circle distance in kilometers using the Haversine formula.
 */
export function haversineDistanceKm(
  lat1: number,
  lng1: number,
  lat2: number,
  lng2: number
): number {
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const R = 6371;
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) ** 2;
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return Math.round(R * c * 100) / 100;
}
