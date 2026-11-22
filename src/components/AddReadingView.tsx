import { useState, type FormEvent } from 'react';
import { AlertTriangle, CheckCircle2 } from 'lucide-react';
import {
  CATEGORIES,
  CATEGORY_ORDER,
  formatNumber,
  type CategoryKey,
  type CityAlert,
  type CityReading,
} from '../types/citymind';

interface AddReadingViewProps {
  onSaveReading: (input: {
    category: CategoryKey;
    area: string;
    value: number;
    notes: string;
    latitude?: number | null;
    longitude?: number | null;
  }) => Promise<{ reading: CityReading; alert: CityAlert | null }>;
}

export function AddReadingView({ onSaveReading }: AddReadingViewProps) {
  const [category, setCategory] = useState<CategoryKey>('traffic');
  const [area, setArea] = useState('');
  const [valueInput, setValueInput] = useState('');
  const [notes, setNotes] = useState('');
  const [latitudeInput, setLatitudeInput] = useState('');
  const [longitudeInput, setLongitudeInput] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [lastResult, setLastResult] = useState<{
    reading: CityReading;
    alert: CityAlert | null;
  } | null>(null);

  const meta = CATEGORIES[category];
  const parsedValue = valueInput.trim() === '' ? null : Number(valueInput);
  const willTriggerAlert =
    parsedValue !== null &&
    Number.isFinite(parsedValue) &&
    parsedValue > meta.highLimit;

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setErrorMessage(null);
    setLastResult(null);

    const trimmedArea = area.trim();
    if (!trimmedArea) {
      setErrorMessage('Please enter an area or location.');
      return;
    }

    const numericValue = Number(valueInput);
    if (valueInput.trim() === '' || !Number.isFinite(numericValue) || numericValue < 0) {
      setErrorMessage('Measured value must be a number greater than or equal to 0.');
      return;
    }

    let latitude: number | null = null;
    let longitude: number | null = null;
    if (latitudeInput.trim() !== '' || longitudeInput.trim() !== '') {
      const parsedLat = Number(latitudeInput);
      const parsedLng = Number(longitudeInput);
      if (
        !Number.isFinite(parsedLat) ||
        parsedLat < -90 ||
        parsedLat > 90 ||
        !Number.isFinite(parsedLng) ||
        parsedLng < -180 ||
        parsedLng > 180
      ) {
        setErrorMessage(
          'Enter valid coordinates: latitude between -90 and 90, longitude between -180 and 180.'
        );
        return;
      }
      latitude = parsedLat;
      longitude = parsedLng;
    }

    setSubmitting(true);
    try {
      const result = await onSaveReading({
        category,
        area: trimmedArea,
        value: numericValue,
        notes: notes.trim(),
        latitude,
        longitude,
      });
      setLastResult(result);
      setArea('');
      setValueInput('');
      setNotes('');
      setLatitudeInput('');
      setLongitudeInput('');
    } catch (err) {
      setErrorMessage(
        err instanceof Error ? err.message : 'Failed to save reading.'
      );
    } finally {
      setSubmitting(false);
    }
  };

  const fillPreset = (mode: 'normal' | 'high') => {
    setErrorMessage(null);
    setArea(meta.placeholderArea);
    setValueInput(
      String(mode === 'normal' ? meta.sampleValue : meta.highSampleValue)
    );
    setNotes(
      mode === 'normal'
        ? 'Manual baseline reading'
        : 'High threshold test reading'
    );
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
      <div className="lg:col-span-7 bg-white border border-slate-200 rounded-lg p-6">
        <div className="mb-6">
          <h2 className="text-lg font-semibold text-slate-900">
            Add a city reading
          </h2>
          <p className="text-sm text-slate-500 mt-1">
            Enter a measurement for one of the monitoring categories. Values above
            the demonstration threshold automatically generate an open alert.
          </p>
        </div>

        <form onSubmit={handleSubmit} className="space-y-5">
          <div>
            <label
              htmlFor="category-select"
              className="block text-sm font-medium text-slate-700 mb-1.5"
            >
              Monitoring category
            </label>
            <select
              id="category-select"
              value={category}
              onChange={(e) => {
                setCategory(e.target.value as CategoryKey);
                setErrorMessage(null);
              }}
              className="w-full h-10 px-3 text-sm bg-white border border-slate-300 rounded-md text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#0F4C81]/25 focus:border-[#0F4C81]"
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
              htmlFor="area-input"
              className="block text-sm font-medium text-slate-700 mb-1.5"
            >
              Area / location
            </label>
            <input
              id="area-input"
              type="text"
              value={area}
              onChange={(e) => setArea(e.target.value)}
              placeholder={`Example: ${meta.placeholderArea}`}
              className="w-full h-10 px-3 text-sm bg-white border border-slate-300 rounded-md text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-[#0F4C81]/25 focus:border-[#0F4C81]"
            />
          </div>

          <div>
            <div className="flex items-baseline justify-between gap-2 mb-1.5">
              <label
                htmlFor="value-input"
                className="block text-sm font-medium text-slate-700"
              >
                Measured value ({meta.unit})
              </label>
              <span className="text-xs font-mono text-slate-500 tabular-nums">
                Alert threshold &gt; {formatNumber(meta.highLimit)}
              </span>
            </div>
            <input
              id="value-input"
              type="number"
              min="0"
              step="any"
              value={valueInput}
              onChange={(e) => setValueInput(e.target.value)}
              placeholder={String(meta.sampleValue)}
              className="w-full h-10 px-3 text-sm font-mono tabular-nums bg-white border border-slate-300 rounded-md text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-[#0F4C81]/25 focus:border-[#0F4C81]"
            />
            {willTriggerAlert && (
              <p className="mt-2 flex items-center gap-1.5 text-xs font-medium text-amber-700">
                <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                Exceeds {formatNumber(meta.highLimit)} {meta.unit} — saving this
                reading will automatically create a High severity alert.
              </p>
            )}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label
                htmlFor="lat-input"
                className="block text-sm font-medium text-slate-700 mb-1.5"
              >
                Latitude (optional)
              </label>
              <input
                id="lat-input"
                type="number"
                step="any"
                min="-90"
                max="90"
                value={latitudeInput}
                onChange={(e) => setLatitudeInput(e.target.value)}
                placeholder="37.7793"
                className="w-full h-10 px-3 text-sm font-mono tabular-nums bg-white border border-slate-300 rounded-md text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-[#0F4C81]/25 focus:border-[#0F4C81]"
              />
            </div>
            <div>
              <label
                htmlFor="lng-input"
                className="block text-sm font-medium text-slate-700 mb-1.5"
              >
                Longitude (optional)
              </label>
              <input
                id="lng-input"
                type="number"
                step="any"
                min="-180"
                max="180"
                value={longitudeInput}
                onChange={(e) => setLongitudeInput(e.target.value)}
                placeholder="-122.4193"
                className="w-full h-10 px-3 text-sm font-mono tabular-nums bg-white border border-slate-300 rounded-md text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-[#0F4C81]/25 focus:border-[#0F4C81]"
              />
            </div>
          </div>

          <div>
            <label
              htmlFor="notes-input"
              className="block text-sm font-medium text-slate-700 mb-1.5"
            >
              Notes (optional)
            </label>
            <textarea
              id="notes-input"
              rows={3}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Optional observation, weather context, or sampling note"
              className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-md text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-[#0F4C81]/25 focus:border-[#0F4C81]"
            />
          </div>

          {errorMessage && (
            <div
              role="alert"
              className="px-4 py-3 text-sm text-red-800 bg-red-50 border border-red-200 rounded-md"
            >
              {errorMessage}
            </div>
          )}

          {lastResult && (
            <div
              role="status"
              className="px-4 py-3 text-sm text-emerald-900 bg-emerald-50 border border-emerald-200 rounded-md space-y-1"
            >
              <p className="font-medium flex items-center gap-2">
                <CheckCircle2 className="w-4 h-4 text-emerald-700 shrink-0" />
                Reading #{lastResult.reading.id} saved successfully.
              </p>
              {lastResult.alert && (
                <p className="text-xs text-red-800 pl-6">
                  Alert generated: {lastResult.alert.message}
                </p>
              )}
            </div>
          )}

          <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-slate-100">
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => fillPreset('normal')}
                className="px-3 py-2 text-xs font-medium text-slate-600 bg-slate-100 rounded-md hover:bg-slate-200 transition-colors whitespace-nowrap shrink-0"
              >
                Fill normal sample
              </button>
              <button
                type="button"
                onClick={() => fillPreset('high')}
                className="px-3 py-2 text-xs font-medium text-slate-600 bg-slate-100 rounded-md hover:bg-slate-200 transition-colors whitespace-nowrap shrink-0"
              >
                Fill alert test
              </button>
            </div>

            <button
              type="submit"
              disabled={submitting}
              className="px-5 py-2.5 text-sm font-medium text-white bg-[#0F4C81] rounded-md hover:bg-[#0B3B65] disabled:opacity-50 transition-colors whitespace-nowrap shrink-0"
            >
              {submitting ? 'Saving reading...' : 'Save reading'}
            </button>
          </div>
        </form>
      </div>

      {/* Reference thresholds table from citymind_logic.py */}
      <div className="lg:col-span-5 bg-white border border-slate-200 rounded-lg p-6">
        <h3 className="text-sm font-semibold text-slate-900">
          Demonstration alert thresholds
        </h3>
        <p className="text-xs text-slate-500 mt-1 mb-4">
          Defined in <span className="font-mono">citymind_logic.py</span>. Any
          reading strictly greater than the limit opens a High severity alert.
        </p>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="border-b border-slate-200 text-slate-500">
                <th className="py-2 pr-3 font-medium">Category</th>
                <th className="py-2 px-3 font-medium text-right">High limit</th>
                <th className="py-2 pl-3 font-medium">Unit</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {CATEGORY_ORDER.map((key) => {
                const item = CATEGORIES[key];
                const isSelected = key === category;
                return (
                  <tr
                    key={key}
                    className={isSelected ? 'bg-slate-50 font-medium' : ''}
                  >
                    <td className="py-2.5 pr-3 text-slate-800">{item.label}</td>
                    <td className="py-2.5 px-3 text-right font-mono tabular-nums text-slate-900">
                      &gt; {formatNumber(item.highLimit)}
                    </td>
                    <td className="py-2.5 pl-3 font-mono text-slate-500">
                      {item.unit}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
