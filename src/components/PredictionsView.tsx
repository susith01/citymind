import { useMemo, useState } from 'react';
import {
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
  computeCategoryRegression,
  formatNumber,
  formatTimestamp,
  type CategoryKey,
  type CityReading,
} from '../types/citymind';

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

  // Unique areas sorted alphabetically with counts
  const areaOptions = useMemo(() => {
    const counts: Record<string, number> = {};
    for (const r of readings) {
      counts[r.area] = (counts[r.area] || 0) + 1;
    }
    return Object.entries(counts).sort(([a], [b]) => a.localeCompare(b));
  }, [readings]);

  // Readings sorted by ID descending for the Reading ID selector
  const sortedReadingsById = useMemo(
    () => [...readings].sort((a, b) => b.id - a.id),
    [readings]
  );

  // Resolve active area when in 'area' mode
  const effectiveArea = useMemo(() => {
    if (selectionMode !== 'area') return '';
    if (selectedArea && areaOptions.some(([name]) => name === selectedArea)) {
      return selectedArea;
    }
    return areaOptions[0]?.[0] || '';
  }, [selectionMode, selectedArea, areaOptions]);

  // Resolve selected reading when in 'id' mode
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

  // Readings scoped by the user's Area or Reading ID selection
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

  // Category-wide fallback when a selected Reading ID's specific area has < 3 readings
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
      regression: computeCategoryRegression(allSameCat),
    };
  }, [readings, selectionMode, selectedReading]);

  // Categories to display
  const visibleCategories = useMemo(() => {
    if (selectionMode === 'id' && selectedReading) {
      return [selectedReading.category];
    }
    if (selectedCategoryFilter !== 'All') {
      return [selectedCategoryFilter];
    }
    return CATEGORY_ORDER;
  }, [selectionMode, selectedReading, selectedCategoryFilter]);

  const categoryPredictions = useMemo(() => {
    return visibleCategories.map((category) => {
      const rows = scopedReadings.filter((r) => r.category === category);
      const regression = computeCategoryRegression(rows);
      return {
        category,
        meta: CATEGORIES[category],
        count: rows.length,
        regression,
      };
    });
  }, [visibleCategories, scopedReadings]);

  const readyCharts = categoryPredictions.filter((p) => p.regression !== null);

  const hasCustomSelection =
    selectionMode !== 'all' || selectedCategoryFilter !== 'All';

  const handleReset = () => {
    setSelectionMode('all');
    setSelectedArea('');
    setSelectedIdInput('');
    setSelectedCategoryFilter('All');
  };

  return (
    <div className="space-y-6">
      {/* Academic disclosure notice */}
      <div className="bg-amber-50/70 border border-amber-200 rounded-lg px-5 py-4 flex items-start gap-3">
        <AlertCircle className="w-4 h-4 text-amber-700 shrink-0 mt-0.5" />
        <div className="text-sm text-amber-950 space-y-0.5">
          <p className="font-medium">Academic demonstration only</p>
          <p className="text-xs text-amber-900/90 leading-relaxed">
            Estimates use simple Ordinary Least Squares (OLS) linear regression
            across recorded sequence order (matching{' '}
            <span className="font-mono">make_prediction</span> in{' '}
            <span className="font-mono">citymind_logic.py</span>). These are not
            validated forecasts and must not be used for real city operations.
          </p>
        </div>
      </div>

      {/* Area / Reading ID Selector Bar */}
      <div className="bg-white border border-slate-200 rounded-lg p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h2 className="text-sm font-semibold text-slate-900">
              Prediction scope
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Run linear regression across all city readings, focus on a specific
              area, or inspect predictions anchored to a reading ID.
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
            <div className="md:col-span-5">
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
              <div className="md:col-span-6">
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
                        #{row.id} — {row.area} · {CATEGORIES[row.category].shortLabel} (
                        {formatNumber(row.value)} {row.unit})
                      </option>
                    ))
                  )}
                </select>
              </div>
              <div className="md:col-span-3">
                <label
                  htmlFor="prediction-id-input"
                  className="block text-xs font-medium text-slate-600 mb-1.5"
                >
                  Or enter ID number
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
            <div className="md:col-span-4">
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

          <div className="md:col-span-3 flex items-center justify-start md:justify-end">
            {hasCustomSelection && (
              <button
                type="button"
                onClick={handleReset}
                className="inline-flex items-center gap-1.5 h-10 px-3.5 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-md hover:bg-slate-50 transition-colors whitespace-nowrap shrink-0"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                Reset scope
              </button>
            )}
          </div>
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
                {selectedReading.notes && (
                  <>
                    <span aria-hidden="true">·</span>
                    <span className="text-slate-500">
                      {selectedReading.notes}
                    </span>
                  </>
                )}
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
              ? `Estimated next values — ${effectiveArea}`
              : selectionMode === 'id' && selectedReading
              ? `Estimated next value — ${selectedReading.area} (from Reading #${selectedReading.id})`
              : 'Estimated next values'}
          </h2>
          <p className="text-xs text-slate-500 font-mono tabular-nums">
            {scopedReadings.length} reading{scopedReadings.length === 1 ? '' : 's'}{' '}
            in active scope
          </p>
        </div>

        <div
          className={`grid grid-cols-1 sm:grid-cols-2 gap-4 ${
            categoryPredictions.length === 1
              ? 'xl:grid-cols-2'
              : 'xl:grid-cols-5'
          }`}
        >
          {categoryPredictions.map(({ category, meta, count, regression }) => {
            const exceedsLimit =
              regression !== null && regression.predictedNext > meta.highLimit;

            return (
              <div
                key={category}
                className="bg-white border border-slate-200 rounded-lg p-5 flex flex-col justify-between"
              >
                <div>
                  <p className="text-xs font-medium text-slate-500">
                    {meta.label}
                  </p>
                  {regression ? (
                    <div className="mt-3">
                      <p className="font-mono text-2xl font-semibold text-slate-900 tabular-nums">
                        {formatNumber(regression.predictedNext)}
                      </p>
                      <p className="text-xs font-mono text-slate-500">
                        {meta.unit}
                      </p>
                    </div>
                  ) : (
                    <p className="mt-3 text-base font-medium text-slate-400">
                      Need 3 readings
                    </p>
                  )}
                </div>

                <div className="mt-4 pt-3 border-t border-slate-100 text-xs space-y-1">
                  {regression ? (
                    <>
                      <p className="font-mono tabular-nums text-slate-700">
                        Slope:{' '}
                        <span
                          className={
                            regression.slope > 0
                              ? 'text-amber-700 font-medium'
                              : regression.slope < 0
                              ? 'text-emerald-700 font-medium'
                              : 'text-slate-600'
                          }
                        >
                          {regression.slope > 0 ? '+' : ''}
                          {formatNumber(regression.slope)}
                        </span>{' '}
                        / step
                      </p>
                      <p className="text-slate-500">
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
                        <span className="font-mono tabular-nums">
                          n={regression.sampleCount}
                        </span>
                      </p>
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

          {/* Category-wide reference card when selected Reading ID's area has < 3 readings */}
          {selectionMode === 'id' &&
            selectedReading &&
            idCategoryFallback &&
            idCategoryFallback.regression && (
              <div className="bg-white border border-slate-200 rounded-lg p-5 flex flex-col justify-between">
                <div>
                  <p className="text-xs font-medium text-slate-500">
                    City-wide {CATEGORIES[selectedReading.category].label}{' '}
                    reference
                  </p>
                  <div className="mt-3">
                    <p className="font-mono text-2xl font-semibold text-slate-900 tabular-nums">
                      {formatNumber(idCategoryFallback.regression.predictedNext)}
                    </p>
                    <p className="text-xs font-mono text-slate-500">
                      {CATEGORIES[selectedReading.category].unit}
                    </p>
                  </div>
                </div>
                <div className="mt-4 pt-3 border-t border-slate-100 text-xs text-slate-500 space-y-1">
                  <p>
                    {selectedReading.area} has {idCategoryFallback.areaCount} / 3
                    readings; showing city-wide category estimate instead.
                  </p>
                  <p className="font-mono tabular-nums">
                    Slope: {idCategoryFallback.regression.slope > 0 ? '+' : ''}
                    {formatNumber(idCategoryFallback.regression.slope)} / step ·
                    n={idCategoryFallback.regression.sampleCount}
                  </p>
                </div>
              </div>
            )}
        </div>
      </section>

      {/* OLS Regression visual plots */}
      <section aria-labelledby="regression-plots-heading" className="space-y-4">
        <div>
          <h2
            id="regression-plots-heading"
            className="text-lg font-semibold text-slate-900"
          >
            Linear regression fits
          </h2>
          <p className="text-xs text-slate-500 mt-0.5">
            Recorded chronological observations (labeled by reading ID) plotted
            alongside the fitted OLS trend line and next-step estimate
          </p>
        </div>

        {readyCharts.length === 0 ? (
          <div className="bg-white border border-slate-200 rounded-lg p-10 text-center text-sm text-slate-500 space-y-2">
            <p className="font-medium text-slate-900">
              At least 3 readings are needed to plot a regression trend
            </p>
            <p className="text-xs text-slate-500">
              {selectionMode === 'area' && effectiveArea
                ? `${effectiveArea} currently has fewer than 3 readings in the selected category. Add more readings for this area or switch back to All areas.`
                : selectionMode === 'id' && selectedReading
                ? `${selectedReading.area} has fewer than 3 ${CATEGORIES[selectedReading.category].shortLabel.toLowerCase()} readings. Add more readings for this area or switch scope to All areas.`
                : 'Add at least 3 readings in any category to visualize its linear regression trend and projected next value.'}
            </p>
          </div>
        ) : (
          <div
            className={`grid grid-cols-1 gap-6 ${
              readyCharts.length === 1 ? '' : 'xl:grid-cols-2'
            }`}
          >
            {readyCharts.map(({ category, meta, regression }) => {
              if (!regression) return null;
              return (
                <div
                  key={category}
                  className="bg-white border border-slate-200 rounded-lg p-5"
                >
                  <div className="flex flex-wrap items-baseline justify-between gap-2 mb-4">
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
                        y = {regression.slope}x + {regression.intercept} · R² ={' '}
                        {regression.rSquared}
                      </p>
                    </div>
                    <p className="text-xs font-mono font-medium text-[#0F4C81] tabular-nums">
                      Next est: {formatNumber(regression.predictedNext)}{' '}
                      {meta.unit}
                    </p>
                  </div>

                  <div className="h-[260px] w-full">
                    <ResponsiveContainer width="100%" height="100%">
                      <ComposedChart
                        data={regression.points}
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
                              | { area?: string; recordedAt?: string }
                              | undefined;
                            if (!point) return String(label);
                            return `${label} · ${point.area || ''}`;
                          }}
                          formatter={(value, name) => [
                            `${formatNumber(Number(value ?? 0))} ${meta.unit}`,
                            String(name ?? ''),
                          ]}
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
                        <Line
                          type="linear"
                          dataKey="fitted"
                          name="Regression line"
                          stroke="#64748B"
                          strokeDasharray="4 4"
                          strokeWidth={1.5}
                          dot={false}
                        />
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
                          name="Next estimate"
                          fill="#D97706"
                        />
                      </ComposedChart>
                    </ResponsiveContainer>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
}
