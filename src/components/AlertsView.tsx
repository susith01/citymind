import { useMemo, useState } from 'react';
import { Check } from 'lucide-react';
import {
  CATEGORIES,
  CATEGORY_ORDER,
  formatNumber,
  formatTimestamp,
  type CityAlert,
} from '../types/citymind';

interface AlertsViewProps {
  alerts: CityAlert[];
  onResolveAlert: (id: number) => Promise<void>;
  resolvingAlertId: number | null;
}

export function AlertsView({
  alerts,
  onResolveAlert,
  resolvingAlertId,
}: AlertsViewProps) {
  const [statusFilter, setStatusFilter] = useState<'All' | 'Open' | 'Resolved'>(
    'All'
  );
  const [selectedOpenId, setSelectedOpenId] = useState<string>('');
  const [feedback, setFeedback] = useState<string | null>(null);

  const openAlerts = useMemo(
    () => alerts.filter((a) => a.status === 'Open'),
    [alerts]
  );

  const resolvedAlerts = useMemo(
    () => alerts.filter((a) => a.status === 'Resolved'),
    [alerts]
  );

  const filtered = useMemo(() => {
    if (statusFilter === 'Open') return openAlerts;
    if (statusFilter === 'Resolved') return resolvedAlerts;
    return alerts;
  }, [alerts, openAlerts, resolvedAlerts, statusFilter]);

  const handleResolve = async (id: number) => {
    setFeedback(null);
    await onResolveAlert(id);
    if (selectedOpenId === String(id)) {
      setSelectedOpenId('');
    }
    setFeedback(`Alert #${id} marked as resolved.`);
  };

  return (
    <div className="space-y-6">
      {/* Header & segmented status filter */}
      <div className="bg-white border border-slate-200 rounded-lg p-5 flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="text-lg font-semibold text-slate-900">City alerts</h2>
          <p className="text-xs text-slate-500 mt-0.5">
            Generated automatically using demonstration thresholds from{' '}
            <span className="font-mono">citymind_logic.py</span>.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-4">
          <div className="text-xs text-slate-600 font-mono tabular-nums">
            <span className="text-red-700 font-semibold">
              {openAlerts.length} Open
            </span>
            <span className="mx-2 text-slate-300" aria-hidden="true">
              ·
            </span>
            <span className="text-emerald-700 font-semibold">
              {resolvedAlerts.length} Resolved
            </span>
          </div>

          <div
            className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg"
            role="tablist"
            aria-label="Filter alerts by status"
          >
            {(['All', 'Open', 'Resolved'] as const).map((tab) => (
              <button
                key={tab}
                type="button"
                role="tab"
                aria-selected={statusFilter === tab}
                onClick={() => setStatusFilter(tab)}
                className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                  statusFilter === tab
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {tab}
              </button>
            ))}
          </div>
        </div>
      </div>

      {feedback && (
        <div
          role="status"
          className="px-4 py-3 text-sm text-emerald-900 bg-emerald-50 border border-emerald-200 rounded-lg"
        >
          {feedback}
        </div>
      )}

      {/* Alerts table */}
      {filtered.length === 0 ? (
        <div className="bg-white border border-slate-200 rounded-lg p-10 text-center text-sm text-slate-500">
          {alerts.length === 0
            ? 'No alerts have been generated yet.'
            : `No ${statusFilter.toLowerCase()} alerts found.`}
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
                  <th className="py-3 px-4">Severity</th>
                  <th className="py-3 px-4">Status</th>
                  <th className="py-3 px-4">Created</th>
                  <th className="py-3 px-4 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filtered.map((alert) => (
                  <tr
                    key={alert.id}
                    className="hover:bg-slate-50/80 transition-colors"
                  >
                    <td className="py-3 px-4 font-mono text-xs text-slate-500 tabular-nums">
                      #{alert.id}
                    </td>
                    <td className="py-3 px-4 text-slate-800 whitespace-nowrap">
                      {CATEGORIES[alert.category]?.label || alert.category}
                    </td>
                    <td className="py-3 px-4 font-medium text-slate-900 whitespace-nowrap">
                      {alert.area}
                    </td>
                    <td className="py-3 px-4 text-slate-700 min-w-[260px]">
                      {alert.message}
                    </td>
                    <td className="py-3 px-4 text-xs font-medium text-red-700 whitespace-nowrap">
                      {alert.severity}
                    </td>
                    <td className="py-3 px-4 text-xs font-medium whitespace-nowrap">
                      <span
                        className={
                          alert.status === 'Open'
                            ? 'text-red-700'
                            : 'text-emerald-700'
                        }
                      >
                        {alert.status}
                      </span>
                    </td>
                    <td className="py-3 px-4 font-mono text-xs text-slate-500 tabular-nums whitespace-nowrap">
                      {formatTimestamp(alert.created_at)}
                    </td>
                    <td className="py-3 px-4 text-right whitespace-nowrap">
                      {alert.status === 'Open' ? (
                        <button
                          type="button"
                          disabled={resolvingAlertId === alert.id}
                          onClick={() => handleResolve(alert.id)}
                          className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-md hover:bg-slate-50 disabled:opacity-50 transition-colors whitespace-nowrap"
                        >
                          <Check className="w-3.5 h-3.5" />
                          {resolvingAlertId === alert.id
                            ? 'Resolving...'
                            : 'Mark resolved'}
                        </button>
                      ) : (
                        <span className="text-xs text-slate-400">Resolved</span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Quick resolve selector matching streamlit_app.py */}
      {openAlerts.length > 0 && (
        <div className="bg-white border border-slate-200 rounded-lg p-5 flex flex-wrap items-end justify-between gap-4">
          <div className="space-y-1">
            <h3 className="text-sm font-semibold text-slate-900">
              Resolve an open alert
            </h3>
            <p className="text-xs text-slate-500">
              Choose an open alert ID to mark it as resolved.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-3">
            <select
              value={selectedOpenId || String(openAlerts[0]?.id ?? '')}
              onChange={(e) => setSelectedOpenId(e.target.value)}
              aria-label="Select an open alert to resolve"
              className="h-9 px-3 text-sm font-mono bg-white border border-slate-300 rounded-md text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#0F4C81]/25 focus:border-[#0F4C81]"
            >
              {openAlerts.map((alert) => (
                <option key={alert.id} value={String(alert.id)}>
                  #{alert.id} — {alert.area} ({CATEGORIES[alert.category]?.shortLabel})
                </option>
              ))}
            </select>
            <button
              type="button"
              disabled={resolvingAlertId !== null}
              onClick={() => {
                const targetId = Number(selectedOpenId || openAlerts[0]?.id);
                if (Number.isInteger(targetId)) {
                  handleResolve(targetId);
                }
              }}
              className="h-9 px-4 text-xs font-medium text-white bg-[#0F4C81] rounded-md hover:bg-[#0B3B65] disabled:opacity-50 transition-colors whitespace-nowrap shrink-0"
            >
              Mark as resolved
            </button>
          </div>
        </div>
      )}

      {/* Threshold rules overview */}
      <div className="bg-white border border-slate-200 rounded-lg p-5">
        <h3 className="text-sm font-semibold text-slate-900 mb-3">
          Active threshold rules
        </h3>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4">
          {CATEGORY_ORDER.map((key) => {
            const meta = CATEGORIES[key];
            return (
              <div
                key={key}
                className="pt-3 border-t border-slate-200 space-y-1"
              >
                <p className="text-xs font-medium text-slate-500">
                  {meta.label}
                </p>
                <p className="font-mono text-sm font-semibold text-slate-900 tabular-nums">
                  &gt; {formatNumber(meta.highLimit)} {meta.unit}
                </p>
                <p className="text-xs text-slate-500">{meta.alertDescription}</p>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
