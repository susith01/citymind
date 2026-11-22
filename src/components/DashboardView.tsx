import { useMemo, useState } from 'react';
import {
  CartesianGrid,
  Legend,
  Line,
  LineChart,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { ArrowRight, Check } from 'lucide-react';
import {
  CATEGORIES,
  CATEGORY_ORDER,
  formatNumber,
  formatTimestamp,
  type CategoryKey,
  type CityAlert,
  type CityReading,
  type NavSection,
} from '../types/citymind';

interface DashboardViewProps {
  readings: CityReading[];
  alerts: CityAlert[];
  onNavigate: (section: NavSection) => void;
  onResolveAlert: (id: number) => Promise<void>;
  resolvingAlertId: number | null;
}

const SERIES_COLORS = ['#0F4C81', '#0D9488', '#D97706', '#6366F1', '#BE123C'];

export function DashboardView({
  readings,
  alerts,
  onNavigate,
  onResolveAlert,
  resolvingAlertId,
}: DashboardViewProps) {
  const [selectedChartCategory, setSelectedChartCategory] = useState<
    CategoryKey | 'all'
  >('all');

  const latestByCategory = useMemo(() => {
    const map: Partial<Record<CategoryKey, CityReading>> = {};
    const sorted = [...readings].sort(
      (a, b) =>
        new Date(b.recorded_at).getTime() - new Date(a.recorded_at).getTime()
    );
    for (const row of sorted) {
      if (!map[row.category]) {
        map[row.category] = row;
      }
    }
    return map;
  }, [readings]);

  const openAlertsCount = useMemo(
    () => alerts.filter((a) => a.status === 'Open').length,
    [alerts]
  );

  const monitoredCount = Object.keys(latestByCategory).length;

  const chartsToRender = useMemo(() => {
    const keys =
      selectedChartCategory === 'all'
        ? CATEGORY_ORDER
        : [selectedChartCategory];

    return keys
      .map((category) => {
        const rows = readings
          .filter((r) => r.category === category)
          .sort(
            (a, b) =>
              new Date(a.recorded_at).getTime() -
              new Date(b.recorded_at).getTime()
          );

        if (rows.length === 0) return null;

        const areas = Array.from(new Set(rows.map((r) => r.area)));
        const data = rows.map((row) => {
          const point: Record<string, string | number | null> = {
            timeLabel: formatTimestamp(row.recorded_at),
            recorded_at: row.recorded_at,
          };
          for (const area of areas) {
            point[area] = row.area === area ? Number(row.value) : null;
          }
          return point;
        });

        return {
          category,
          meta: CATEGORIES[category],
          areas,
          data,
          count: rows.length,
        };
      })
      .filter((item): item is NonNullable<typeof item> => item !== null);
  }, [readings, selectedChartCategory]);

  const recentAlerts = alerts.slice(0, 8);

  return (
    <div className="space-y-8">
      {/* Top 3 summary metrics matching streamlit_app.py */}
      <section aria-label="City overview metrics">
        <div className="grid grid-cols-1 sm:grid-cols-3 bg-white border border-slate-200 rounded-lg divide-y sm:divide-y-0 sm:divide-x divide-slate-200">
          <div className="px-6 py-5">
            <p className="text-xs font-medium text-slate-500">Total readings</p>
            <p className="mt-2 font-mono text-3xl font-semibold text-slate-900 tabular-nums">
              {formatNumber(readings.length)}
            </p>
            <p className="mt-1 text-xs text-slate-500">
              Recorded across all city zones
            </p>
          </div>
          <div className="px-6 py-5">
            <p className="text-xs font-medium text-slate-500">Open alerts</p>
            <p
              className={`mt-2 font-mono text-3xl font-semibold tabular-nums ${
                openAlertsCount > 0 ? 'text-red-700' : 'text-slate-900'
              }`}
            >
              {formatNumber(openAlertsCount)}
            </p>
            <p className="mt-1 text-xs text-slate-500">
              {openAlertsCount > 0
                ? 'Above demonstration threshold'
                : 'All threshold rules nominal'}
            </p>
          </div>
          <div className="px-6 py-5">
            <p className="text-xs font-medium text-slate-500">
              Categories monitored
            </p>
            <p className="mt-2 font-mono text-3xl font-semibold text-slate-900 tabular-nums">
              {monitoredCount}
              <span className="text-base font-normal text-slate-400"> / 5</span>
            </p>
            <p className="mt-1 text-xs text-slate-500">
              Traffic, AQI, water, energy, waste
            </p>
          </div>
        </div>
      </section>

      {/* Latest monitoring values across all 5 categories */}
      <section aria-labelledby="latest-values-heading" className="space-y-4">
        <div className="flex flex-wrap items-baseline justify-between gap-4">
          <div>
            <h2
              id="latest-values-heading"
              className="text-lg font-semibold text-slate-900"
            >
              Latest monitoring values
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Most recent reading per category compared against demonstration limits
            </p>
          </div>
          <button
            type="button"
            onClick={() => onNavigate('satellite-map')}
            className="inline-flex items-center gap-1.5 text-sm font-medium text-[#0F4C81] hover:underline whitespace-nowrap shrink-0"
          >
            View satellite map
            <ArrowRight className="w-4 h-4" />
          </button>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-5 gap-4">
          {CATEGORY_ORDER.map((category) => {
            const meta = CATEGORIES[category];
            const item = latestByCategory[category];
            const isHigh = item ? item.value > meta.highLimit : false;
            const isNear =
              item && !isHigh ? item.value >= meta.highLimit * 0.8 : false;

            return (
              <div
                key={category}
                className="bg-white border border-slate-200 rounded-lg p-5 flex flex-col justify-between"
              >
                <div>
                  <p className="text-xs font-medium text-slate-500">
                    {meta.label}
                  </p>
                  {item ? (
                    <div className="mt-3">
                      <p className="font-mono text-2xl font-semibold text-slate-900 tabular-nums">
                        {formatNumber(item.value)}
                      </p>
                      <p className="text-xs text-slate-500 font-mono">
                        {item.unit || meta.unit}
                      </p>
                    </div>
                  ) : (
                    <p className="mt-3 text-base font-medium text-slate-400">
                      No data
                    </p>
                  )}
                </div>

                <div className="mt-4 pt-3 border-t border-slate-100 text-xs space-y-1">
                  {item ? (
                    <>
                      <p className="text-slate-700 font-medium truncate">
                        {item.area}
                      </p>
                      <p className="text-slate-500 flex items-center gap-1.5">
                        <span
                          className={
                            isHigh
                              ? 'text-red-700 font-medium'
                              : isNear
                              ? 'text-amber-700 font-medium'
                              : 'text-emerald-700 font-medium'
                          }
                        >
                          {isHigh
                            ? 'Above limit'
                            : isNear
                            ? 'Near limit'
                            : 'Nominal'}
                        </span>
                        <span aria-hidden="true">·</span>
                        <span className="font-mono tabular-nums">
                          Max {formatNumber(meta.highLimit)}
                        </span>
                      </p>
                    </>
                  ) : (
                    <p className="text-slate-400">
                      Limit: {formatNumber(meta.highLimit)} {meta.unit}
                    </p>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </section>

      {/* Reading trends */}
      <section aria-labelledby="reading-trends-heading" className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h2
              id="reading-trends-heading"
              className="text-lg font-semibold text-slate-900"
            >
              Reading trends
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Time-series measurements grouped by area with dashed threshold reference lines
            </p>
          </div>

          {readings.length > 0 && (
            <div
              className="flex flex-wrap items-center gap-1 p-1 bg-slate-100 rounded-lg"
              role="tablist"
              aria-label="Filter trend charts by category"
            >
              <button
                type="button"
                role="tab"
                aria-selected={selectedChartCategory === 'all'}
                onClick={() => setSelectedChartCategory('all')}
                className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                  selectedChartCategory === 'all'
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                All charts
              </button>
              {CATEGORY_ORDER.map((key) => (
                <button
                  key={key}
                  type="button"
                  role="tab"
                  aria-selected={selectedChartCategory === key}
                  onClick={() => setSelectedChartCategory(key)}
                  className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                    selectedChartCategory === key
                      ? 'bg-white text-slate-900 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {CATEGORIES[key].shortLabel}
                </button>
              ))}
            </div>
          )}
        </div>

        {readings.length === 0 ? (
          <div className="bg-white border border-slate-200 rounded-lg p-10 text-center space-y-4">
            <p className="text-sm font-medium text-slate-900">
              No readings recorded yet
            </p>
            <p className="text-sm text-slate-500 max-w-md mx-auto">
              Add a manual reading or import a CSV dataset to generate trend
              charts, alert evaluations, and linear-regression estimates.
            </p>
            <div className="flex items-center justify-center gap-3 pt-1">
              <button
                type="button"
                onClick={() => onNavigate('add-reading')}
                className="px-4 py-2 text-sm font-medium text-white bg-[#0F4C81] rounded-md hover:bg-[#0B3B65] transition-colors whitespace-nowrap shrink-0"
              >
                Add first reading
              </button>
              <button
                type="button"
                onClick={() => onNavigate('csv-upload')}
                className="px-4 py-2 text-sm font-medium text-slate-700 bg-white border border-slate-300 rounded-md hover:bg-slate-50 transition-colors whitespace-nowrap shrink-0"
              >
                Upload CSV
              </button>
            </div>
          </div>
        ) : chartsToRender.length === 0 ? (
          <div className="bg-white border border-slate-200 rounded-lg p-8 text-center text-sm text-slate-500">
            No readings logged for this category yet.
          </div>
        ) : (
          <div
            className={`grid gap-6 ${
              chartsToRender.length === 1
                ? 'grid-cols-1'
                : 'grid-cols-1 xl:grid-cols-2'
            }`}
          >
            {chartsToRender.map((chart) => (
              <div
                key={chart.category}
                className="bg-white border border-slate-200 rounded-lg p-5"
              >
                <div className="flex items-baseline justify-between gap-4 mb-4">
                  <div>
                    <h3 className="text-sm font-semibold text-slate-900">
                      {chart.meta.label}
                    </h3>
                    <p className="text-xs text-slate-500 mt-0.5">
                      {chart.count} reading{chart.count === 1 ? '' : 's'} · Unit:{' '}
                      <span className="font-mono">{chart.meta.unit}</span> · Alert
                      limit:{' '}
                      <span className="font-mono tabular-nums">
                        {formatNumber(chart.meta.highLimit)}
                      </span>
                    </p>
                  </div>
                </div>

                <div className="h-[260px] w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <LineChart
                      data={chart.data}
                      margin={{ top: 10, right: 16, left: 4, bottom: 8 }}
                    >
                      <CartesianGrid
                        strokeDasharray="3 3"
                        stroke="#E2E8F0"
                        vertical={false}
                      />
                      <XAxis
                        dataKey="timeLabel"
                        tick={{ fontSize: 11, fill: '#64748B' }}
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
                          fontFamily: 'DM Sans, sans-serif',
                        }}
                        formatter={(value: unknown) => [
                          `${formatNumber(Number(value))} ${chart.meta.unit}`,
                        ]}
                      />
                      <Legend
                        wrapperStyle={{ fontSize: '12px', paddingTop: '8px' }}
                      />
                      <ReferenceLine
                        y={chart.meta.highLimit}
                        stroke="#B91C1C"
                        strokeDasharray="5 5"
                        strokeWidth={1.25}
                        label={{
                          value: `Limit (${formatNumber(chart.meta.highLimit)})`,
                          position: 'insideTopRight',
                          fill: '#B91C1C',
                          fontSize: 11,
                        }}
                      />
                      {chart.areas.map((area, idx) => (
                        <Line
                          key={area}
                          type="monotone"
                          dataKey={area}
                          name={area}
                          stroke={SERIES_COLORS[idx % SERIES_COLORS.length]}
                          strokeWidth={2}
                          connectNulls
                          dot={{ r: 4, strokeWidth: 1.5, fill: '#FFFFFF' }}
                          activeDot={{ r: 6 }}
                        />
                      ))}
                    </LineChart>
                  </ResponsiveContainer>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Recent alerts table */}
      <section aria-labelledby="recent-alerts-heading" className="space-y-4">
        <div className="flex items-center justify-between gap-4">
          <h2
            id="recent-alerts-heading"
            className="text-lg font-semibold text-slate-900"
          >
            Recent alerts
          </h2>
          <button
            type="button"
            onClick={() => onNavigate('alerts')}
            className="inline-flex items-center gap-1.5 text-sm font-medium text-[#0F4C81] hover:underline whitespace-nowrap shrink-0"
          >
            View all alerts
            <ArrowRight className="w-4 h-4" />
          </button>
        </div>

        {recentAlerts.length === 0 ? (
          <div className="bg-white border border-slate-200 rounded-lg px-6 py-8 text-center text-sm text-slate-500">
            No alerts have been generated. Readings exceeding demonstration
            thresholds will appear here automatically.
          </div>
        ) : (
          <div className="bg-white border border-slate-200 rounded-lg overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-sm">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50/70 text-xs font-medium text-slate-500">
                    <th className="py-3 px-4">ID</th>
                    <th className="py-3 px-4">Category</th>
                    <th className="py-3 px-4">Area</th>
                    <th className="py-3 px-4">Message</th>
                    <th className="py-3 px-4">Status</th>
                    <th className="py-3 px-4">Created</th>
                    <th className="py-3 px-4 text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {recentAlerts.map((alert) => (
                    <tr
                      key={alert.id}
                      className="hover:bg-slate-50/80 transition-colors"
                    >
                      <td className="py-3 px-4 font-mono text-xs text-slate-500 tabular-nums">
                        #{alert.id}
                      </td>
                      <td className="py-3 px-4 text-slate-700 whitespace-nowrap">
                        {CATEGORIES[alert.category]?.shortLabel || alert.category}
                      </td>
                      <td className="py-3 px-4 font-medium text-slate-900 whitespace-nowrap">
                        {alert.area}
                      </td>
                      <td className="py-3 px-4 text-slate-700 min-w-[240px]">
                        {alert.message}
                      </td>
                      <td className="py-3 px-4 whitespace-nowrap text-xs font-medium">
                        <span
                          className={
                            alert.status === 'Open'
                              ? 'text-red-700'
                              : 'text-emerald-700'
                          }
                        >
                          {alert.status} · {alert.severity}
                        </span>
                      </td>
                      <td className="py-3 px-4 font-mono text-xs text-slate-500 whitespace-nowrap tabular-nums">
                        {formatTimestamp(alert.created_at)}
                      </td>
                      <td className="py-3 px-4 text-right whitespace-nowrap">
                        {alert.status === 'Open' ? (
                          <button
                            type="button"
                            disabled={resolvingAlertId === alert.id}
                            onClick={() => onResolveAlert(alert.id)}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-md hover:bg-slate-50 disabled:opacity-50 transition-colors whitespace-nowrap"
                          >
                            <Check className="w-3.5 h-3.5" />
                            {resolvingAlertId === alert.id
                              ? 'Resolving...'
                              : 'Resolve'}
                          </button>
                        ) : (
                          <span className="text-xs text-slate-400">
                            Completed
                          </span>
                        )}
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
