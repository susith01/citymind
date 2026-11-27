import { useMemo, useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  ArrowUpDown,
  Check,
  Download,
  Pencil,
  RotateCcw,
  Search,
  Shuffle,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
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
import { readingsToCsv } from '../lib/csv';

interface AllReadingsViewProps {
  readings: CityReading[];
  onDeleteReading: (id: number) => Promise<void>;
  onBulkDeleteReadings: (ids: number[]) => Promise<void>;
  onUpdateReading: (
    id: number,
    input: {
      category: CategoryKey;
      area: string;
      value: number;
      notes: string;
      latitude?: number | null;
      longitude?: number | null;
    }
  ) => Promise<{ reading: CityReading; alert: CityAlert | null }>;
  deletingId: number | null;
  onNavigate: (section: NavSection) => void;
  onGenerateRandom: (count?: number) => Promise<{
    generatedCount: number;
    alertsTriggered: number;
  }>;
  generatingRandom: boolean;
}

type SortField = 'id' | 'category' | 'area' | 'value' | 'recorded_at';
type SortDir = 'asc' | 'desc';

export function AllReadingsView({
  readings,
  onDeleteReading,
  onBulkDeleteReadings,
  onUpdateReading,
  deletingId,
  onNavigate,
  onGenerateRandom,
  generatingRandom,
}: AllReadingsViewProps) {
  const [selectedCategory, setSelectedCategory] = useState<'All' | CategoryKey>(
    'All'
  );
  const [selectedArea, setSelectedArea] = useState<string>('All');
  const [thresholdFilter, setThresholdFilter] = useState<
    'All' | 'Over' | 'Nominal'
  >('All');
  const [searchQuery, setSearchQuery] = useState('');
  const [sortField, setSortField] = useState<SortField>('recorded_at');
  const [sortDir, setSortDir] = useState<SortDir>('desc');

  const [selectedIds, setSelectedIds] = useState<number[]>([]);
  const [bulkDeleting, setBulkDeleting] = useState(false);

  const [editingId, setEditingId] = useState<number | null>(null);
  const [editCategory, setEditCategory] = useState<CategoryKey>('traffic');
  const [editArea, setEditArea] = useState('');
  const [editValue, setEditValue] = useState('');
  const [editNotes, setEditNotes] = useState('');
  const [savingEdit, setSavingEdit] = useState(false);

  const [selectedDeleteId, setSelectedDeleteId] = useState<string>('');
  const [feedback, setFeedback] = useState<string | null>(null);
  const [errorFeedback, setErrorFeedback] = useState<string | null>(null);

  const areaOptions = useMemo(() => {
    const counts: Record<string, number> = {};
    for (const row of readings) {
      if (selectedCategory !== 'All' && row.category !== selectedCategory) {
        continue;
      }
      counts[row.area] = (counts[row.area] || 0) + 1;
    }
    return Object.entries(counts).sort(([a], [b]) => a.localeCompare(b));
  }, [readings, selectedCategory]);

  const effectiveArea =
    selectedArea !== 'All' &&
    !areaOptions.some(([name]) => name === selectedArea)
      ? 'All'
      : selectedArea;

  const filtered = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const list = readings.filter((row) => {
      if (selectedCategory !== 'All' && row.category !== selectedCategory) {
        return false;
      }
      if (effectiveArea !== 'All' && row.area !== effectiveArea) {
        return false;
      }
      const meta = CATEGORIES[row.category];
      const isOver = meta ? row.value > meta.highLimit : false;
      if (thresholdFilter === 'Over' && !isOver) {
        return false;
      }
      if (thresholdFilter === 'Nominal' && isOver) {
        return false;
      }
      if (!q) return true;
      return (
        row.area.toLowerCase().includes(q) ||
        row.notes.toLowerCase().includes(q) ||
        String(row.id).includes(q) ||
        row.category.toLowerCase().includes(q) ||
        (meta?.label.toLowerCase().includes(q) ?? false)
      );
    });

    return [...list].sort((a, b) => {
      let cmp = 0;
      if (sortField === 'id') {
        cmp = a.id - b.id;
      } else if (sortField === 'value') {
        cmp = Number(a.value) - Number(b.value);
      } else if (sortField === 'area') {
        cmp = a.area.localeCompare(b.area);
      } else if (sortField === 'category') {
        cmp = a.category.localeCompare(b.category);
      } else {
        cmp =
          new Date(a.recorded_at).getTime() - new Date(b.recorded_at).getTime();
      }
      return sortDir === 'asc' ? cmp : -cmp;
    });
  }, [
    readings,
    selectedCategory,
    effectiveArea,
    thresholdFilter,
    searchQuery,
    sortField,
    sortDir,
  ]);

  const filteredIdsSet = useMemo(
    () => new Set(filtered.map((r) => r.id)),
    [filtered]
  );

  const visibleSelectedIds = useMemo(
    () => selectedIds.filter((id) => filteredIdsSet.has(id)),
    [selectedIds, filteredIdsSet]
  );

  const allFilteredSelected =
    filtered.length > 0 && visibleSelectedIds.length === filtered.length;

  const hasActiveFilters =
    selectedCategory !== 'All' ||
    effectiveArea !== 'All' ||
    thresholdFilter !== 'All' ||
    searchQuery.trim() !== '';

  const resetFilters = () => {
    setSelectedCategory('All');
    setSelectedArea('All');
    setThresholdFilter('All');
    setSearchQuery('');
  };

  const toggleSort = (field: SortField) => {
    if (sortField === field) {
      setSortDir((prev) => (prev === 'asc' ? 'desc' : 'asc'));
    } else {
      setSortField(field);
      setSortDir(field === 'area' || field === 'category' ? 'asc' : 'desc');
    }
  };

  const renderSortIcon = (field: SortField) => {
    if (sortField !== field) {
      return <ArrowUpDown className="w-3 h-3 text-slate-400" />;
    }
    return sortDir === 'asc' ? (
      <ArrowUp className="w-3 h-3 text-[#0F4C81]" />
    ) : (
      <ArrowDown className="w-3 h-3 text-[#0F4C81]" />
    );
  };

  const toggleSelectRow = (id: number) => {
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  };

  const toggleSelectAllFiltered = () => {
    if (allFilteredSelected) {
      setSelectedIds((prev) => prev.filter((id) => !filteredIdsSet.has(id)));
    } else {
      setSelectedIds((prev) =>
        Array.from(new Set([...prev, ...filtered.map((r) => r.id)]))
      );
    }
  };

  const startEdit = (row: CityReading) => {
    setErrorFeedback(null);
    setFeedback(null);
    setEditingId(row.id);
    setEditCategory(row.category);
    setEditArea(row.area);
    setEditValue(String(row.value));
    setEditNotes(row.notes || '');
  };

  const cancelEdit = () => {
    setEditingId(null);
  };

  const saveEdit = async (row: CityReading) => {
    setErrorFeedback(null);
    setFeedback(null);
    const trimmedArea = editArea.trim();
    const numericVal = Number(editValue);
    if (!trimmedArea) {
      setErrorFeedback('Area name cannot be empty.');
      return;
    }
    if (editValue.trim() === '' || !Number.isFinite(numericVal) || numericVal < 0) {
      setErrorFeedback('Measured value must be a number >= 0.');
      return;
    }

    setSavingEdit(true);
    try {
      const result = await onUpdateReading(row.id, {
        category: editCategory,
        area: trimmedArea,
        value: numericVal,
        notes: editNotes.trim(),
        latitude: row.latitude ?? null,
        longitude: row.longitude ?? null,
      });
      setEditingId(null);
      setFeedback(
        result.alert
          ? `Updated reading #${row.id} and generated alert: ${result.alert.message}`
          : `Updated reading #${row.id}.`
      );
    } catch (err) {
      setErrorFeedback(
        err instanceof Error ? err.message : 'Failed to update reading.'
      );
    } finally {
      setSavingEdit(false);
    }
  };

  const handleDelete = async (id: number) => {
    setFeedback(null);
    setErrorFeedback(null);
    await onDeleteReading(id);
    setSelectedIds((prev) => prev.filter((item) => item !== id));
    if (selectedDeleteId === String(id)) {
      setSelectedDeleteId('');
    }
    if (editingId === id) {
      setEditingId(null);
    }
    setFeedback(`Reading #${id} deleted.`);
  };

  const handleBulkDelete = async () => {
    if (visibleSelectedIds.length === 0) return;
    setFeedback(null);
    setErrorFeedback(null);
    setBulkDeleting(true);
    try {
      await onBulkDeleteReadings(visibleSelectedIds);
      setFeedback(
        `Deleted ${visibleSelectedIds.length} selected reading${
          visibleSelectedIds.length === 1 ? '' : 's'
        }.`
      );
      setSelectedIds([]);
    } catch (err) {
      setErrorFeedback(
        err instanceof Error ? err.message : 'Bulk delete failed.'
      );
    } finally {
      setBulkDeleting(false);
    }
  };

  const handleGenerateRandom = async () => {
    setFeedback(null);
    setErrorFeedback(null);
    try {
      const result = await onGenerateRandom(20);
      setFeedback(
        `Added ${result.generatedCount} random readings (${result.alertsTriggered} alert${
          result.alertsTriggered === 1 ? '' : 's'
        } triggered).`
      );
    } catch (err) {
      setErrorFeedback(
        err instanceof Error ? err.message : 'Failed to generate random data.'
      );
    }
  };

  const handleExportCsv = () => {
    const csv = readingsToCsv(filtered);
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `citymind-readings-${selectedCategory.toLowerCase()}.csv`;
    link.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-6">
      {/* Search & Filter Bar */}
      <div className="bg-white border border-slate-200 rounded-lg p-5 space-y-4">
        <div className="grid grid-cols-1 md:grid-cols-12 gap-3 items-end">
          <div className="md:col-span-5">
            <label
              htmlFor="readings-search-input"
              className="block text-xs font-medium text-slate-600 mb-1.5"
            >
              Search by area name or keyword
            </label>
            <div className="relative">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                id="readings-search-input"
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Type an area name (e.g. Main Road), category, or note..."
                className="h-10 pl-9 pr-9 w-full text-sm bg-white border border-slate-300 rounded-md text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-[#0F4C81]/25 focus:border-[#0F4C81]"
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => setSearchQuery('')}
                  aria-label="Clear search query"
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-slate-400 hover:text-slate-700"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </div>
          </div>

          <div className="md:col-span-3">
            <label
              htmlFor="readings-category-select"
              className="block text-xs font-medium text-slate-600 mb-1.5"
            >
              Category
            </label>
            <select
              id="readings-category-select"
              value={selectedCategory}
              onChange={(e) =>
                setSelectedCategory(e.target.value as 'All' | CategoryKey)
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

          <div className="md:col-span-2">
            <label
              htmlFor="readings-area-select"
              className="block text-xs font-medium text-slate-600 mb-1.5"
            >
              Area name
            </label>
            <select
              id="readings-area-select"
              value={effectiveArea}
              onChange={(e) => setSelectedArea(e.target.value)}
              className="h-10 px-3 w-full text-sm bg-white border border-slate-300 rounded-md text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#0F4C81]/25 focus:border-[#0F4C81]"
            >
              <option value="All">All areas</option>
              {areaOptions.map(([areaName, count]) => (
                <option key={areaName} value={areaName}>
                  {areaName} ({count})
                </option>
              ))}
            </select>
          </div>

          <div className="md:col-span-2">
            <label
              htmlFor="readings-threshold-select"
              className="block text-xs font-medium text-slate-600 mb-1.5"
            >
              Threshold
            </label>
            <select
              id="readings-threshold-select"
              value={thresholdFilter}
              onChange={(e) =>
                setThresholdFilter(
                  e.target.value as 'All' | 'Over' | 'Nominal'
                )
              }
              className="h-10 px-3 w-full text-sm bg-white border border-slate-300 rounded-md text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#0F4C81]/25 focus:border-[#0F4C81]"
            >
              <option value="All">All readings</option>
              <option value="Over">Above limit</option>
              <option value="Nominal">Nominal</option>
            </select>
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 pt-3 border-t border-slate-100">
          <div
            className="flex flex-wrap items-center gap-1 p-1 bg-slate-100 rounded-lg"
            role="tablist"
            aria-label="Quick filter readings by category"
          >
            <button
              type="button"
              role="tab"
              aria-selected={selectedCategory === 'All'}
              onClick={() => setSelectedCategory('All')}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                selectedCategory === 'All'
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              All
            </button>
            {CATEGORY_ORDER.map((key) => (
              <button
                key={key}
                type="button"
                role="tab"
                aria-selected={selectedCategory === key}
                onClick={() => setSelectedCategory(key)}
                className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                  selectedCategory === key
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {CATEGORIES[key].shortLabel}
              </button>
            ))}
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            {hasActiveFilters && (
              <button
                type="button"
                onClick={resetFilters}
                className="inline-flex items-center gap-1.5 h-9 px-3 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-md hover:bg-slate-50 transition-colors whitespace-nowrap shrink-0"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                Reset filters
              </button>
            )}
            <button
              type="button"
              disabled={generatingRandom}
              onClick={handleGenerateRandom}
              className="inline-flex items-center gap-1.5 h-9 px-3.5 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-md hover:bg-slate-50 disabled:opacity-50 transition-colors whitespace-nowrap shrink-0"
            >
              <Shuffle className="w-3.5 h-3.5" />
              {generatingRandom ? 'Generating...' : 'Generate random data'}
            </button>
            <button
              type="button"
              onClick={() => onNavigate('csv-upload')}
              className="inline-flex items-center gap-1.5 h-9 px-3.5 text-xs font-medium text-white bg-[#0F4C81] rounded-md hover:bg-[#0B3B65] transition-colors whitespace-nowrap shrink-0"
            >
              <Upload className="w-3.5 h-3.5" />
              Upload Data
            </button>
            <button
              type="button"
              disabled={filtered.length === 0}
              onClick={handleExportCsv}
              className="inline-flex items-center gap-1.5 h-9 px-3.5 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-md hover:bg-slate-50 disabled:opacity-50 transition-colors whitespace-nowrap shrink-0"
            >
              <Download className="w-3.5 h-3.5" />
              Download CSV
            </button>
          </div>
        </div>

        {/* Quiet unboxed result count & batch selection toolbar */}
        <div className="flex flex-wrap items-center justify-between gap-3 text-xs text-slate-500 pt-2 border-t border-slate-100">
          <div className="flex flex-wrap items-center gap-2">
            <span>
              Showing{' '}
              <span className="font-mono font-medium text-slate-800 tabular-nums">
                {filtered.length}
              </span>{' '}
              of{' '}
              <span className="font-mono font-medium text-slate-800 tabular-nums">
                {readings.length}
              </span>{' '}
              reading{readings.length === 1 ? '' : 's'}
            </span>
            {selectedCategory !== 'All' && (
              <>
                <span aria-hidden="true">·</span>
                <span>Category: {CATEGORIES[selectedCategory].shortLabel}</span>
              </>
            )}
            {effectiveArea !== 'All' && (
              <>
                <span aria-hidden="true">·</span>
                <span>Area: {effectiveArea}</span>
              </>
            )}
            {thresholdFilter !== 'All' && (
              <>
                <span aria-hidden="true">·</span>
                <span>
                  Status:{' '}
                  {thresholdFilter === 'Over' ? 'Above limit' : 'Nominal'}
                </span>
              </>
            )}
            {searchQuery.trim() !== '' && (
              <>
                <span aria-hidden="true">·</span>
                <span>Query: &ldquo;{searchQuery.trim()}&rdquo;</span>
              </>
            )}
          </div>

          <div className="flex items-center gap-3">
            {visibleSelectedIds.length > 0 && (
              <button
                type="button"
                disabled={bulkDeleting}
                onClick={handleBulkDelete}
                className="inline-flex items-center gap-1.5 px-3 py-1 text-xs font-medium text-red-700 bg-red-50 border border-red-200 rounded-md hover:bg-red-100 disabled:opacity-50 whitespace-nowrap"
              >
                <Trash2 className="w-3.5 h-3.5" />
                {bulkDeleting
                  ? 'Deleting selected...'
                  : `Delete selected (${visibleSelectedIds.length})`}
              </button>
            )}
            {feedback && (
              <span className="text-emerald-700 font-medium">{feedback}</span>
            )}
            {errorFeedback && (
              <span className="text-red-700 font-medium">{errorFeedback}</span>
            )}
          </div>
        </div>
      </div>

      {/* Readings Data Table */}
      {readings.length === 0 ? (
        <div className="bg-white border border-slate-200 rounded-lg p-10 text-center space-y-3">
          <p className="text-sm font-medium text-slate-900">No readings found</p>
          <p className="text-sm text-slate-500">
            Start by adding a reading manually or importing a CSV file.
          </p>
          <button
            type="button"
            onClick={() => onNavigate('add-reading')}
            className="mt-2 px-4 py-2 text-sm font-medium text-white bg-[#0F4C81] rounded-md hover:bg-[#0B3B65] transition-colors whitespace-nowrap"
          >
            Add Reading
          </button>
        </div>
      ) : filtered.length === 0 ? (
        <div className="bg-white border border-slate-200 rounded-lg p-8 text-center space-y-3">
          <p className="text-sm font-medium text-slate-900">
            No matching readings
          </p>
          <p className="text-sm text-slate-500">
            No readings match the selected category, area name, or search term.
          </p>
          <button
            type="button"
            onClick={resetFilters}
            className="px-4 py-2 text-xs font-medium text-white bg-[#0F4C81] rounded-md hover:bg-[#0B3B65] transition-colors whitespace-nowrap"
          >
            Reset filters
          </button>
        </div>
      ) : (
        <>
          <div className="bg-white border border-slate-200 rounded-lg overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-sm">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50/70 text-xs font-medium text-slate-500">
                    <th className="py-3 pl-4 pr-2 w-8">
                      <input
                        type="checkbox"
                        checked={allFilteredSelected}
                        onChange={toggleSelectAllFiltered}
                        aria-label="Select all filtered readings"
                        className="rounded border-slate-300 text-[#0F4C81] focus:ring-[#0F4C81]"
                      />
                    </th>
                    <th className="py-3 px-3">
                      <button
                        type="button"
                        onClick={() => toggleSort('id')}
                        className="inline-flex items-center gap-1 hover:text-slate-900 whitespace-nowrap"
                      >
                        ID {renderSortIcon('id')}
                      </button>
                    </th>
                    <th className="py-3 px-3">
                      <button
                        type="button"
                        onClick={() => toggleSort('category')}
                        className="inline-flex items-center gap-1 hover:text-slate-900 whitespace-nowrap"
                      >
                        Category {renderSortIcon('category')}
                      </button>
                    </th>
                    <th className="py-3 px-3">
                      <button
                        type="button"
                        onClick={() => toggleSort('area')}
                        className="inline-flex items-center gap-1 hover:text-slate-900 whitespace-nowrap"
                      >
                        Area {renderSortIcon('area')}
                      </button>
                    </th>
                    <th className="py-3 px-3 text-right">
                      <button
                        type="button"
                        onClick={() => toggleSort('value')}
                        className="inline-flex items-center justify-end gap-1 hover:text-slate-900 whitespace-nowrap ml-auto"
                      >
                        Value {renderSortIcon('value')}
                      </button>
                    </th>
                    <th className="py-3 px-3">Unit</th>
                    <th className="py-3 px-3">Threshold</th>
                    <th className="py-3 px-3">Notes</th>
                    <th className="py-3 px-3">
                      <button
                        type="button"
                        onClick={() => toggleSort('recorded_at')}
                        className="inline-flex items-center gap-1 hover:text-slate-900 whitespace-nowrap"
                      >
                        Recorded {renderSortIcon('recorded_at')}
                      </button>
                    </th>
                    <th className="py-3 px-4 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {filtered.map((row) => {
                    const meta = CATEGORIES[row.category];
                    const isOver = meta ? row.value > meta.highLimit : false;
                    const isEditing = editingId === row.id;
                    const isSelected = selectedIds.includes(row.id);

                    return (
                      <tr
                        key={row.id}
                        className={`transition-colors ${
                          isEditing
                            ? 'bg-blue-50/40'
                            : isSelected
                            ? 'bg-slate-50'
                            : 'hover:bg-slate-50/80'
                        }`}
                      >
                        <td className="py-2.5 pl-4 pr-2">
                          <input
                            type="checkbox"
                            checked={isSelected}
                            onChange={() => toggleSelectRow(row.id)}
                            aria-label={`Select reading #${row.id}`}
                            className="rounded border-slate-300 text-[#0F4C81] focus:ring-[#0F4C81]"
                          />
                        </td>
                        <td className="py-2.5 px-3 font-mono text-xs text-slate-500 tabular-nums">
                          #{row.id}
                        </td>
                        <td className="py-2.5 px-3 text-slate-800 whitespace-nowrap">
                          {isEditing ? (
                            <select
                              value={editCategory}
                              onChange={(e) =>
                                setEditCategory(e.target.value as CategoryKey)
                              }
                              aria-label="Edit category"
                              className="h-8 px-2 text-xs bg-white border border-slate-300 rounded text-slate-900"
                            >
                              {CATEGORY_ORDER.map((key) => (
                                <option key={key} value={key}>
                                  {CATEGORIES[key].shortLabel}
                                </option>
                              ))}
                            </select>
                          ) : (
                            meta?.label || row.category
                          )}
                        </td>
                        <td className="py-2.5 px-3 font-medium text-slate-900 whitespace-nowrap">
                          {isEditing ? (
                            <input
                              type="text"
                              value={editArea}
                              onChange={(e) => setEditArea(e.target.value)}
                              aria-label="Edit area"
                              className="h-8 px-2 w-36 text-xs bg-white border border-slate-300 rounded text-slate-900"
                            />
                          ) : (
                            row.area
                          )}
                        </td>
                        <td className="py-2.5 px-3 text-right font-mono font-medium text-slate-900 tabular-nums whitespace-nowrap">
                          {isEditing ? (
                            <input
                              type="number"
                              min="0"
                              step="any"
                              value={editValue}
                              onChange={(e) => setEditValue(e.target.value)}
                              aria-label="Edit value"
                              className="h-8 px-2 w-24 text-right text-xs font-mono bg-white border border-slate-300 rounded text-slate-900"
                            />
                          ) : (
                            formatNumber(row.value)
                          )}
                        </td>
                        <td className="py-2.5 px-3 font-mono text-xs text-slate-500 whitespace-nowrap">
                          {isEditing
                            ? CATEGORIES[editCategory].unit
                            : row.unit}
                        </td>
                        <td className="py-2.5 px-3 text-xs font-medium whitespace-nowrap">
                          <span
                            className={
                              isOver ? 'text-red-700' : 'text-emerald-700'
                            }
                          >
                            {isOver ? 'Above limit' : 'Nominal'}
                          </span>
                        </td>
                        <td className="py-2.5 px-3 text-slate-600 max-w-[220px] truncate">
                          {isEditing ? (
                            <input
                              type="text"
                              value={editNotes}
                              onChange={(e) => setEditNotes(e.target.value)}
                              aria-label="Edit notes"
                              placeholder="Notes"
                              className="h-8 px-2 w-40 text-xs bg-white border border-slate-300 rounded text-slate-900"
                            />
                          ) : (
                            row.notes || '—'
                          )}
                        </td>
                        <td className="py-2.5 px-3 font-mono text-xs text-slate-500 tabular-nums whitespace-nowrap">
                          {formatTimestamp(row.recorded_at)}
                        </td>
                        <td className="py-2.5 px-4 text-right whitespace-nowrap">
                          {isEditing ? (
                            <div className="inline-flex items-center gap-1.5">
                              <button
                                type="button"
                                disabled={savingEdit}
                                onClick={() => saveEdit(row)}
                                className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium text-white bg-[#0F4C81] rounded hover:bg-[#0B3B65] disabled:opacity-50"
                              >
                                <Check className="w-3.5 h-3.5" />
                                {savingEdit ? 'Saving' : 'Save'}
                              </button>
                              <button
                                type="button"
                                disabled={savingEdit}
                                onClick={cancelEdit}
                                className="inline-flex items-center gap-1 px-2 py-1 text-xs font-medium text-slate-600 bg-white border border-slate-300 rounded hover:bg-slate-50"
                              >
                                Cancel
                              </button>
                            </div>
                          ) : (
                            <div className="inline-flex items-center gap-1">
                              <button
                                type="button"
                                onClick={() => startEdit(row)}
                                aria-label={`Edit reading #${row.id}`}
                                className="inline-flex items-center gap-1 px-2 py-1.5 text-xs font-medium text-slate-600 hover:text-slate-900 hover:bg-slate-100 rounded-md transition-colors whitespace-nowrap"
                              >
                                <Pencil className="w-3.5 h-3.5" />
                                Edit
                              </button>
                              <button
                                type="button"
                                disabled={deletingId === row.id}
                                onClick={() => handleDelete(row.id)}
                                aria-label={`Delete reading #${row.id}`}
                                className="inline-flex items-center gap-1 px-2 py-1.5 text-xs font-medium text-red-700 hover:bg-red-50 rounded-md disabled:opacity-50 transition-colors whitespace-nowrap"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                                Delete
                              </button>
                            </div>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>

          {/* Delete by reading ID control */}
          <div className="bg-white border border-slate-200 rounded-lg p-5 flex flex-wrap items-end justify-between gap-4">
            <div className="space-y-1">
              <h3 className="text-sm font-semibold text-slate-900">
                Delete a reading by ID
              </h3>
              <p className="text-xs text-slate-500">
                Select a specific reading ID from the filtered list to remove it
                permanently.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-3">
              <select
                value={selectedDeleteId || String(filtered[0]?.id ?? '')}
                onChange={(e) => setSelectedDeleteId(e.target.value)}
                aria-label="Choose reading ID to delete"
                className="h-9 px-3 text-sm font-mono bg-white border border-slate-300 rounded-md text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#0F4C81]/25 focus:border-[#0F4C81]"
              >
                {filtered.map((row) => (
                  <option key={row.id} value={String(row.id)}>
                    #{row.id} — {row.area} ({formatNumber(row.value)} {row.unit})
                  </option>
                ))}
              </select>
              <button
                type="button"
                disabled={deletingId !== null || filtered.length === 0}
                onClick={() => {
                  const idToDelete = Number(
                    selectedDeleteId || filtered[0]?.id
                  );
                  if (Number.isInteger(idToDelete)) {
                    handleDelete(idToDelete);
                  }
                }}
                className="h-9 px-4 text-xs font-medium text-red-700 bg-white border border-red-300 rounded-md hover:bg-red-50 disabled:opacity-50 transition-colors whitespace-nowrap shrink-0"
              >
                Delete selected reading
              </button>
            </div>
          </div>
        </>
      )}
    </div>
  );
}
