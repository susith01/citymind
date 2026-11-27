import { useMemo, useState } from 'react';
import {
  Area,
  CartesianGrid,
  ComposedChart,
  Legend,
  Line,
  ReferenceLine,
  ResponsiveContainer,
  Scatter,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { AlertCircle, RotateCcw } from 'lucide-react';
import {
  CATEGORIES,
  CATEGORY_ORDER,
  formatNumber,
  formatTimestamp,
  type CategoryKey,
  type CityReading,
} from '../types/citymind';
import {
  computeAdvancedForecast,
  computeCrossCategoryCorrelations,
} from '../lib/analytics';

interface PredictionsViewProps {
  readings: CityReading[];
}

type SelectionMode = 'all' | 'area' | 'id';

export function PredictionsView({ readings }: PredictionsViewProps) {
  const [selectionMode, setSelectionMode] = useState<SelectionMode>('all');
  const [selectedArea, setSelectedArea] = useState<string>('');
  const [selectedIdInput, setSelectedIdInput] = useState<string>('');
  const [selectedCategoryFilter, setSelectedCategoryFilter] = useState<
    'All' | CategoryKey
  >('All');
  const [horizonSteps, setHorizonSteps] = useState<1 | 3 | 5>(3);
  const [showEma, setShowEma] = useState<boolean>(true);
  const [showConfidenceBand, setShowConfidenceBand] = useState<boolean>(true);

  const areaOptions = useMemo(() => {
    const counts: Record<string, number> = {};
    for (const r of readings) {
      counts[r.area] = (counts[r.area] || 0) + 1;
    }
    return Object.entries(counts).sort(([a], [b]) => a.localeCompare(b));
  }, [readings]);

  const sortedReadingsById = useMemo(
    () => [...readings].sort((a, b) => b.id - a.id),
    [readings]
  );

  const effectiveArea = useMemo(() => {
    if (selectionMode !== 'area') return '';
    if (selectedArea && areaOptions.some(([name]) => name === selectedArea)) {
      return selectedArea;
    }
    return areaOptions[0]?.[0] || '';
  }, [selectionMode, selectedArea, areaOptions]);

  const selectedReading = useMemo(() => {
    if (selectionMode !== 'id' || sortedReadingsById.length === 0) return null;
    const cleaned = selectedIdInput.replace(/^#/, '').trim();
    if (!cleaned) {
      return sortedReadingsById[0] || null;
    }
    const parsedId = Number(cleaned);
    if (!Number.isInteger(parsedId)) return null;
    return sortedReadingsById.find((r) => r.id === parsedId) || null;
  }, [selectionMode, selectedIdInput, sortedReadingsById]);

  const scopedReadings = useMemo(() => {
    if (selectionMode === 'area' && effectiveArea) {
      return readings.filter((r) => r.area === effectiveArea);
    }
    if (selectionMode === 'id' && selectedReading) {
      return readings.filter(
        (r) =>
          r.area === selectedReading.area &&
          r.category === selectedReading.category
      );
    }
    return readings;
  }, [readings, selectionMode, effectiveArea, selectedReading]);

  const idCategoryFallback = useMemo(() => {
    if (selectionMode !== 'id' || !selectedReading) return null;
    const areaSameCat = readings.filter(
      (r) =>
        r.area === selectedReading.area &&
        r.category === selectedReading.category
    );
    if (areaSameCat.length >= 3) return null;
    const allSameCat = readings.filter(
      (r) => r.category === selectedReading.category
    );
    return {
      areaCount: areaSameCat.length,
      forecast: computeAdvancedForecast(
        allSameCat,
        CATEGORIES[selectedReading.category].highLimit,
        horizonSteps
      ),
    };
  }, [readings, selectionMode, selectedReading, horizonSteps]);

  const visibleCategories = useMemo(() => {
    if (selectionMode === 'id' && selectedReading) {
      return [selectedReading.category];
    }
    if (selectedCategoryFilter !== 'All') {
      return [selectedCategoryFilter];
    }
    return CATEGORY_ORDER;
  }, [selectionMode, selectedReading, selectedCategoryFilter]);

  const categoryForecasts = useMemo(() => {
    return visibleCategories.map((category) => {
      const meta = CATEGORIES[category];
      const rows = scopedReadings.filter((r) => r.category === category);
      const forecast = computeAdvancedForecast(
        rows,
        meta.highLimit,
        horizonSteps
      );
      return {
        category,
        meta,
        count: rows.length,
        forecast,
      };
    });
  }, [visibleCategories, scopedReadings, horizonSteps]);

  const readyCharts = categoryForecasts.filter((p) => p.forecast !== null);

  const correlations = useMemo(
    () => computeCrossCategoryCorrelations(readings),
    [readings]
  );

  const hasCustomSelection =
    selectionMode !== 'all' ||
    selectedCategoryFilter !== 'All' ||
    horizonSteps !== 3;

  const handleReset = () => {
    setSelectionMode('all');
    setSelectedArea('');
    setSelectedIdInput('');
    setSelectedCategoryFilter('All');
    setHorizonSteps(3);
  };

  return (
    <div className="space-y-6">
      {/* Academic disclosure notice */}
      <div className="bg-amber-50/70 border border-amber-200 rounded-lg px-5 py-4 flex items-start gap-3">
        <AlertCircle className="w-4 h-4 text-amber-700 shrink-0 mt-0.5" />
        <div className="text-sm text-amber-950 space-y-0.5">
          <p className="font-medium">
            Academic statistical modeling & forecasting
          </p>
          <p className="text-xs text-amber-900/90 leading-relaxed">
            Forecasts use Ordinary Least Squares (OLS) regression, 95% Student-t
            prediction intervals, Exponential Moving Average (&alpha; = 0.4),
            Z-score outlier detection, and Pearson correlation across shared
            areas. Estimates are for academic demonstration and should not guide
            live municipal operations.
          </p>
        </div>
      </div>

      {/* Area / Reading ID & Model Controls */}
      <div className="bg-white border border-slate-200 rounded-lg p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h2 className="text-sm font-semibold text-slate-900">
              Forecast scope & model parameters
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Analyze city-wide trends, focus on an area, or anchor to a
              specific reading ID with multi-step prediction intervals.
            </p>
          </div>

          <div
            className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg shrink-0"
            role="tablist"
            aria-label="Prediction scope mode"
          >
            {(
              [
                { id: 'all', label: 'All areas' },
                { id: 'area', label: 'Choose area' },
                { id: 'id', label: 'Choose reading ID' },
              ] as const
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={selectionMode === tab.id}
                onClick={() => setSelectionMode(tab.id)}
                className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                  selectionMode === tab.id
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-12 gap-3 items-end pt-3 border-t border-slate-100">
          {selectionMode === 'area' && (
            <div className="md:col-span-4">
              <label
                htmlFor="prediction-area-select"
                className="block text-xs font-medium text-slate-600 mb-1.5"
              >
                Area / location
              </label>
              <select
                id="prediction-area-select"
                value={effectiveArea}
                onChange={(e) => setSelectedArea(e.target.value)}
                disabled={areaOptions.length === 0}
                className="h-10 px-3 w-full text-sm bg-white border border-slate-300 rounded-md text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#0F4C81]/25 focus:border-[#0F4C81]"
              >
                {areaOptions.length === 0 ? (
                  <option value="">No areas recorded</option>
                ) : (
                  areaOptions.map(([areaName, count]) => (
                    <option key={areaName} value={areaName}>
                      {areaName} ({count} reading{count === 1 ? '' : 's'})
                    </option>
                  ))
                )}
              </select>
            </div>
          )}

          {selectionMode === 'id' && (
            <>
              <div className="md:col-span-5">
                <label
                  htmlFor="prediction-id-select"
                  className="block text-xs font-medium text-slate-600 mb-1.5"
                >
                  Select reading ID
                </label>
                <select
                  id="prediction-id-select"
                  value={selectedReading ? String(selectedReading.id) : ''}
                  onChange={(e) => setSelectedIdInput(e.target.value)}
                  disabled={sortedReadingsById.length === 0}
                  className="h-10 px-3 w-full text-sm font-mono bg-white border border-slate-300 rounded-md text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#0F4C81]/25 focus:border-[#0F4C81]"
                >
                  {sortedReadingsById.length === 0 ? (
                    <option value="">No readings available</option>
                  ) : (
                    sortedReadingsById.map((row) => (
                      <option key={row.id} value={String(row.id)}>
                        #{row.id} — {row.area} ·{' '}
                        {CATEGORIES[row.category].shortLabel} (
                        {formatNumber(row.value)} {row.unit})
                      </option>
                    ))
                  )}
                </select>
              </div>
              <div className="md:col-span-2">
                <label
                  htmlFor="prediction-id-input"
                  className="block text-xs font-medium text-slate-600 mb-1.5"
                >
                  Or type ID
                </label>
                <input
                  id="prediction-id-input"
                  type="text"
                  value={selectedIdInput}
                  onChange={(e) => setSelectedIdInput(e.target.value)}
                  placeholder={
                    sortedReadingsById[0]
                      ? `e.g. ${sortedReadingsById[0].id}`
                      : 'e.g. 12'
                  }
                  className="h-10 px-3 w-full text-sm font-mono tabular-nums bg-white border border-slate-300 rounded-md text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-[#0F4C81]/25 focus:border-[#0F4C81]"
                />
              </div>
            </>
          )}

          {selectionMode !== 'id' && (
            <div className="md:col-span-3">
              <label
                htmlFor="prediction-category-filter"
                className="block text-xs font-medium text-slate-600 mb-1.5"
              >
                Category filter
              </label>
              <select
                id="prediction-category-filter"
                value={selectedCategoryFilter}
                onChange={(e) =>
                  setSelectedCategoryFilter(
                    e.target.value as 'All' | CategoryKey
                  )
                }
                className="h-10 px-3 w-full text-sm bg-white border border-slate-300 rounded-md text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#0F4C81]/25 focus:border-[#0F4C81]"
              >
                <option value="All">All categories</option>
                {CATEGORY_ORDER.map((key) => (
                  <option key={key} value={key}>
                    {CATEGORIES[key].label}
                  </option>
                ))}
              </select>
            </div>
          )}

          <div className="md:col-span-3">
            <span className="block text-xs font-medium text-slate-600 mb-1.5">
              Forecast horizon
            </span>
            <div
              className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg h-10"
              role="tablist"
              aria-label="Forecast horizon steps"
            >
              {([1, 3, 5] as const).map((step) => (
                <button
                  key={step}
                  type="button"
                  role="tab"
                  aria-selected={horizonSteps === step}
                  onClick={() => setHorizonSteps(step)}
                  className={`flex-1 py-1 text-xs font-mono font-medium rounded-md transition-colors whitespace-nowrap ${
                    horizonSteps === step
                      ? 'bg-white text-slate-900 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  +{step} step{step === 1 ? '' : 's'}
                </button>
              ))}
            </div>
          </div>

          <div className="md:col-span-2 flex flex-wrap items-center gap-3 md:justify-end h-10">
            {hasCustomSelection && (
              <button
                type="button"
                onClick={handleReset}
                className="inline-flex items-center gap-1.5 h-10 px-3 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-md hover:bg-slate-50 transition-colors whitespace-nowrap shrink-0"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                Reset
              </button>
            )}
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-5 pt-2 border-t border-slate-100 text-xs text-slate-700">
          <label className="inline-flex items-center gap-2 cursor-pointer select-none">
            <input
              type="checkbox"
              checked={showEma}
              onChange={(e) => setShowEma(e.target.checked)}
              className="rounded border-slate-300 text-[#0F4C81] focus:ring-[#0F4C81]"
            />
            <span>Show EMA smoothing (&alpha; = 0.4)</span>
          </label>
          <label className="inline-flex items-center gap-2 cursor-pointer select-none">
            <input
              type="checkbox"
              checked={showConfidenceBand}
              onChange={(e) => setShowConfidenceBand(e.target.checked)}
              className="rounded border-slate-300 text-[#0F4C81] focus:ring-[#0F4C81]"
            />
            <span>Show 95% prediction interval band</span>
          </label>
        </div>

        {/* Selected Reading ID Context Summary */}
        {selectionMode === 'id' && (
          <div className="pt-3 border-t border-slate-100 text-xs">
            {selectedReading ? (
              <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-slate-600">
                <span className="font-mono font-semibold text-slate-900">
                  Reading #{selectedReading.id}
                </span>
                <span aria-hidden="true">·</span>
                <span className="font-medium text-slate-900">
                  {selectedReading.area}
                </span>
                <span aria-hidden="true">·</span>
                <span>{CATEGORIES[selectedReading.category].label}</span>
                <span aria-hidden="true">·</span>
                <span className="font-mono tabular-nums text-slate-900">
                  {formatNumber(selectedReading.value)} {selectedReading.unit}
                </span>
                <span aria-hidden="true">·</span>
                <span className="font-mono tabular-nums text-slate-500">
                  {formatTimestamp(selectedReading.recorded_at)}
                </span>
              </div>
            ) : (
              <p className="text-red-700">
                No reading found matching ID &ldquo;{selectedIdInput}&rdquo;.
              </p>
            )}
          </div>
        )}
      </div>

      {/* Prediction summary grid */}
      <section aria-labelledby="prediction-cards-heading" className="space-y-4">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <h2
            id="prediction-cards-heading"
            className="text-lg font-semibold text-slate-900"
          >
            {selectionMode === 'area' && effectiveArea
              ? `Next-step forecasts — ${effectiveArea}`
              : selectionMode === 'id' && selectedReading
              ? `Forecast — ${selectedReading.area} (from Reading #${selectedReading.id})`
              : 'Next-step forecasts'}
          </h2>
          <p className="text-xs text-slate-500 font-mono tabular-nums">
            {scopedReadings.length} reading{scopedReadings.length === 1 ? '' : 's'}{' '}
            in active scope
          </p>
        </div>

        <div
          className={`grid grid-cols-1 sm:grid-cols-2 gap-4 ${
            categoryForecasts.length === 1
              ? 'xl:grid-cols-2'
              : 'xl:grid-cols-5'
          }`}
        >
          {categoryForecasts.map(({ category, meta, count, forecast }) => {
            const exceedsLimit =
              forecast !== null && forecast.predictedNext > meta.highLimit;

            return (
              <div
                key={category}
                className="bg-white border border-slate-200 rounded-lg p-5 flex flex-col justify-between"
              >
                <div>
                  <p className="text-xs font-medium text-slate-500">
                    {meta.label}
                  </p>
                  {forecast ? (
                    <div className="mt-3">
                      <p className="font-mono text-2xl font-semibold text-slate-900 tabular-nums">
                        {formatNumber(forecast.predictedNext)}
                      </p>
                      <p className="text-xs font-mono text-slate-500">
                        {meta.unit}
                      </p>
                      <p className="mt-1.5 text-[11px] font-mono text-slate-500 tabular-nums">
                        95% PI: [{formatNumber(forecast.horizonPredictions[0].lower)},{' '}
                        {formatNumber(forecast.horizonPredictions[0].upper)}]
                      </p>
                    </div>
                  ) : (
                    <p className="mt-3 text-base font-medium text-slate-400">
                      Need 3 readings
                    </p>
                  )}
                </div>

                <div className="mt-4 pt-3 border-t border-slate-100 text-xs space-y-1">
                  {forecast ? (
                    <>
                      <p className="font-mono tabular-nums text-slate-700">
                        Slope:{' '}
                        <span
                          className={
                            forecast.slope > 0
                              ? 'text-amber-700 font-medium'
                              : forecast.slope < 0
                              ? 'text-emerald-700 font-medium'
                              : 'text-slate-600'
                          }
                        >
                          {forecast.slope > 0 ? '+' : ''}
                          {formatNumber(forecast.slope)}
                        </span>{' '}
                        / step
                      </p>
                      <p className="text-slate-500 font-mono tabular-nums">
                        <span
                          className={
                            exceedsLimit
                              ? 'text-red-700 font-medium'
                              : 'text-emerald-700 font-medium'
                          }
                        >
                          {exceedsLimit ? 'Projected high' : 'Within limit'}
                        </span>
                        <span aria-hidden="true"> · </span>
                        <span>R² {forecast.rSquared}</span>
                        <span aria-hidden="true"> · </span>
                        <span>n={forecast.sampleCount}</span>
                      </p>
                      {forecast.stepsToLimit !== null && (
                        <p className="text-[11px] font-mono text-amber-700 tabular-nums">
                          Limit ETA: ~{forecast.stepsToLimit} steps
                        </p>
                      )}
                    </>
                  ) : (
                    <p className="text-slate-400 font-mono tabular-nums">
                      {count} / 3 readings
                      {selectionMode === 'area' && effectiveArea
                        ? ` in ${effectiveArea}`
                        : selectionMode === 'id' && selectedReading
                        ? ` in ${selectedReading.area}`
                        : ' recorded'}
                    </p>
                  )}
                </div>
              </div>
            );
          })}

          {selectionMode === 'id' &&
            selectedReading &&
            idCategoryFallback &&
            idCategoryFallback.forecast && (
              <div className="bg-white border border-slate-200 rounded-lg p-5 flex flex-col justify-between">
                <div>
                  <p className="text-xs font-medium text-slate-500">
                    City-wide {CATEGORIES[selectedReading.category].label}{' '}
                    reference
                  </p>
                  <div className="mt-3">
                    <p className="font-mono text-2xl font-semibold text-slate-900 tabular-nums">
                      {formatNumber(idCategoryFallback.forecast.predictedNext)}
                    </p>
                    <p className="text-xs font-mono text-slate-500">
                      {CATEGORIES[selectedReading.category].unit}
                    </p>
                  </div>
                </div>
                <div className="mt-4 pt-3 border-t border-slate-100 text-xs text-slate-500 space-y-1">
                  <p>
                    {selectedReading.area} has {idCategoryFallback.areaCount} / 3
                    readings; showing city-wide category forecast instead.
                  </p>
                  <p className="font-mono tabular-nums">
                    Slope: {idCategoryFallback.forecast.slope > 0 ? '+' : ''}
                    {formatNumber(idCategoryFallback.forecast.slope)} / step ·
                    R² {idCategoryFallback.forecast.rSquared} · n=
                    {idCategoryFallback.forecast.sampleCount}
                  </p>
                </div>
              </div>
            )}
        </div>
      </section>

      {/* OLS Regression & Confidence Band Visual Plots */}
      <section aria-labelledby="regression-plots-heading" className="space-y-4">
        <div>
          <h2
            id="regression-plots-heading"
            className="text-lg font-semibold text-slate-900"
          >
            Regression models & forecast intervals
          </h2>
          <p className="text-xs text-slate-500 mt-0.5">
            Chronological readings plotted with OLS trend line, optional EMA
            smoothing, and +{horizonSteps}-step 95% prediction interval band
          </p>
        </div>

        {readyCharts.length === 0 ? (
          <div className="bg-white border border-slate-200 rounded-lg p-10 text-center text-sm text-slate-500 space-y-2">
            <p className="font-medium text-slate-900">
              At least 3 readings are needed to run regression diagnostics
            </p>
            <p className="text-xs text-slate-500">
              {selectionMode === 'area' && effectiveArea
                ? `${effectiveArea} currently has fewer than 3 readings in the selected category. Add more readings or switch to All areas.`
                : selectionMode === 'id' && selectedReading
                ? `${selectedReading.area} has fewer than 3 ${CATEGORIES[selectedReading.category].shortLabel.toLowerCase()} readings. Add more readings or switch scope to All areas.`
                : 'Add at least 3 readings in any category to visualize regression fits and prediction intervals.'}
            </p>
          </div>
        ) : (
          <div
            className={`grid grid-cols-1 gap-6 ${
              readyCharts.length === 1 ? '' : 'xl:grid-cols-2'
            }`}
          >
            {readyCharts.map(({ category, meta, forecast }) => {
              if (!forecast) return null;
              return (
                <div
                  key={category}
                  className="bg-white border border-slate-200 rounded-lg p-5 space-y-4"
                >
                  <div className="flex flex-wrap items-baseline justify-between gap-2">
                    <div>
                      <h3 className="text-sm font-semibold text-slate-900">
                        {meta.label}
                        {selectionMode === 'area' && effectiveArea
                          ? ` — ${effectiveArea}`
                          : selectionMode === 'id' && selectedReading
                          ? ` — ${selectedReading.area}`
                          : ''}
                      </h3>
                      <p className="text-xs text-slate-500 font-mono tabular-nums mt-0.5">
                        y = {forecast.slope}x + {forecast.intercept} · R² ={' '}
                        {forecast.rSquared} · RMSE = {formatNumber(forecast.rmse)}
                      </p>
                    </div>
                    <p className="text-xs font-mono font-medium text-[#0F4C81] tabular-nums">
                      +{horizonSteps} est:{' '}
                      {formatNumber(
                        forecast.horizonPredictions[
                          forecast.horizonPredictions.length - 1
                        ].value
                      )}{' '}
                      {meta.unit}
                    </p>
                  </div>

                  <div className="h-[260px] w-full">
                    <ResponsiveContainer width="100%" height="100%">
                      <ComposedChart
                        data={forecast.points}
                        margin={{ top: 10, right: 16, left: 4, bottom: 8 }}
                      >
                        <CartesianGrid
                          strokeDasharray="3 3"
                          stroke="#E2E8F0"
                          vertical={false}
                        />
                        <XAxis
                          dataKey="label"
                          tick={{
                            fontSize: 11,
                            fill: '#64748B',
                            fontFamily: 'IBM Plex Mono, monospace',
                          }}
                          tickLine={false}
                          axisLine={{ stroke: '#CBD5E1' }}
                        />
                        <YAxis
                          tick={{
                            fontSize: 11,
                            fill: '#64748B',
                            fontFamily: 'IBM Plex Mono, monospace',
                          }}
                          tickLine={false}
                          axisLine={false}
                          width={56}
                        />
                        <Tooltip
                          contentStyle={{
                            backgroundColor: '#FFFFFF',
                            borderColor: '#CBD5E1',
                            borderRadius: '6px',
                            fontSize: '12px',
                          }}
                          labelFormatter={(label, payload) => {
                            const point = payload?.[0]?.payload as
                              | { area?: string; zScore?: number | null }
                              | undefined;
                            if (!point) return String(label);
                            const zText =
                              point.zScore !== null &&
                              point.zScore !== undefined
                                ? ` · z=${point.zScore}`
                                : '';
                            return `${label} · ${point.area || ''}${zText}`;
                          }}
                          formatter={(value, name) => {
                            if (Array.isArray(value)) {
                              return [
                                `${formatNumber(Number(value[0]))} – ${formatNumber(Number(value[1]))} ${meta.unit}`,
                                String(name ?? ''),
                              ];
                            }
                            return [
                              `${formatNumber(Number(value ?? 0))} ${meta.unit}`,
                              String(name ?? ''),
                            ];
                          }}
                        />
                        <Legend
                          wrapperStyle={{ fontSize: '12px', paddingTop: '8px' }}
                        />
                        <ReferenceLine
                          y={meta.highLimit}
                          stroke="#B91C1C"
                          strokeDasharray="5 5"
                          strokeWidth={1.25}
                        />
                        {showConfidenceBand && (
                          <Area
                            type="monotone"
                            dataKey="ciRange"
                            name="95% Prediction band"
                            fill="#FDE68A"
                            fillOpacity={0.45}
                            stroke="#F59E0B"
                            strokeOpacity={0.4}
                            strokeWidth={1}
                            connectNulls={false}
                          />
                        )}
                        <Line
                          type="linear"
                          dataKey="fitted"
                          name="OLS regression"
                          stroke="#64748B"
                          strokeDasharray="4 4"
                          strokeWidth={1.5}
                          dot={false}
                        />
                        {showEma && (
                          <Line
                            type="monotone"
                            dataKey="ema"
                            name="EMA (α=0.4)"
                            stroke="#0D9488"
                            strokeWidth={1.75}
                            dot={false}
                          />
                        )}
                        <Line
                          type="monotone"
                          dataKey="actual"
                          name="Recorded value"
                          stroke="#0F4C81"
                          strokeWidth={2}
                          dot={{ r: 4, fill: '#0F4C81', strokeWidth: 0 }}
                        />
                        <Scatter
                          dataKey="predicted"
                          name="Forecast steps"
                          fill="#D97706"
                        />
                      </ComposedChart>
                    </ResponsiveContainer>
                  </div>

                  {/* Statistical diagnostics strip */}
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-3 border-t border-slate-100 text-xs font-mono tabular-nums">
                    <div>
                      <span className="text-slate-500 block font-sans">
                        Mean / Median
                      </span>
                      <span className="text-slate-900 font-medium">
                        {formatNumber(forecast.stats.mean)} /{' '}
                        {formatNumber(forecast.stats.median)}
                      </span>
                    </div>
                    <div>
                      <span className="text-slate-500 block font-sans">
                        Std dev / CV
                      </span>
                      <span className="text-slate-900 font-medium">
                        {formatNumber(forecast.stats.stdDev)} ({forecast.stats.cv}
                        %)
                      </span>
                    </div>
                    <div>
                      <span className="text-slate-500 block font-sans">
                        Min – Max
                      </span>
                      <span className="text-slate-900 font-medium">
                        {formatNumber(forecast.stats.min)} –{' '}
                        {formatNumber(forecast.stats.max)}
                      </span>
                    </div>
                    <div>
                      <span className="text-slate-500 block font-sans">
                        Latest Z-score
                      </span>
                      <span
                        className={`font-medium ${
                          Math.abs(forecast.latestZScore) >= 1.5
                            ? 'text-amber-700'
                            : 'text-slate-900'
                        }`}
                      >
                        {forecast.latestZScore >= 0
                          ? `+${forecast.latestZScore}`
                          : forecast.latestZScore}
                        &sigma;
                      </span>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* Cross-Category Pearson Correlation Matrix */}
      <section aria-labelledby="correlation-heading" className="space-y-3">
        <div>
          <h2
            id="correlation-heading"
            className="text-lg font-semibold text-slate-900"
          >
            Cross-category correlation (Pearson r)
          </h2>
          <p className="text-xs text-slate-500 mt-0.5">
            Measures linear co-variation across categories sharing at least 3
            monitored area names
          </p>
        </div>

        {correlations.length === 0 ? (
          <div className="bg-white border border-slate-200 rounded-lg px-6 py-6 text-xs text-slate-500">
            Log readings across at least 3 matching area names in two different
            categories (for example, Traffic and Air Pollution in the same three
            zones) to compute Pearson correlation coefficients.
          </div>
        ) : (
          <div className="bg-white border border-slate-200 rounded-lg overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-sm">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50/70 text-xs font-medium text-slate-500">
                    <th className="py-3 px-4">Category pair</th>
                    <th className="py-3 px-4 text-right">Shared areas</th>
                    <th className="py-3 px-4 text-right">Pearson r</th>
                    <th className="py-3 px-4">Relationship</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {correlations.map((row) => (
                    <tr
                      key={`${row.categoryA}_${row.categoryB}`}
                      className="hover:bg-slate-50/80"
                    >
                      <td className="py-2.5 px-4 font-medium text-slate-900">
                        {CATEGORIES[row.categoryA].shortLabel} &harr;{' '}
                        {CATEGORIES[row.categoryB].shortLabel}
                      </td>
                      <td className="py-2.5 px-4 text-right font-mono tabular-nums text-slate-600">
                        {row.sharedAreas}
                      </td>
                      <td
                        className={`py-2.5 px-4 text-right font-mono font-semibold tabular-nums ${
                          Math.abs(row.pearsonR) >= 0.7
                            ? 'text-[#0F4C81]'
                            : 'text-slate-800'
                        }`}
                      >
                        {row.pearsonR >= 0 ? `+${row.pearsonR}` : row.pearsonR}
                      </td>
                      <td className="py-2.5 px-4 text-xs text-slate-600">
                        {row.strength}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </section>
    </div>
  );
}
