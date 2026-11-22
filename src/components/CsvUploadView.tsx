import { useMemo, useRef, useState, type ChangeEvent, type DragEvent } from 'react';
import {
  CheckCircle2,
  ClipboardPaste,
  Columns3,
  Download,
  FileSpreadsheet,
  Upload,
} from 'lucide-react';
import {
  CATEGORIES,
  CATEGORY_ORDER,
  SAMPLE_CSV_TEXT,
  formatNumber,
  type CategoryKey,
} from '../types/citymind';
import {
  SAMPLE_JSON_TEXT,
  applyColumnMapping,
  parseRawUploadedTable,
  type ColumnMapping,
  type RawTableData,
} from '../lib/csv';

interface CsvUploadViewProps {
  onImportRows: (
    rows: {
      category: string;
      area: string;
      value: number;
      notes: string;
      latitude?: number | null;
      longitude?: number | null;
    }[]
  ) => Promise<{
    importedCount: number;
    skippedCount: number;
    alertsTriggered: number;
  }>;
}

export function CsvUploadView({ onImportRows }: CsvUploadViewProps) {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [inputMode, setInputMode] = useState<'file' | 'paste'>('file');
  const [templateTab, setTemplateTab] = useState<'csv' | 'json'>('csv');
  const [pastedText, setPastedText] = useState('');
  const [fileName, setFileName] = useState<string | null>(null);
  const [rawTable, setRawTable] = useState<RawTableData | null>(null);
  const [mapping, setMapping] = useState<ColumnMapping | null>(null);
  const [showMapper, setShowMapper] = useState(false);
  const [isDragging, setIsDragging] = useState(false);
  const [importing, setImporting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [importSummary, setImportSummary] = useState<{
    importedCount: number;
    skippedCount: number;
    alertsTriggered: number;
  } | null>(null);

  const loadDataString = (
    text: string,
    sourceLabel: string,
    hint?: 'csv' | 'json'
  ) => {
    setErrorMessage(null);
    setImportSummary(null);
    setFileName(sourceLabel);

    const table = parseRawUploadedTable(text, hint);
    if (table.error) {
      setRawTable(null);
      setMapping(null);
      setErrorMessage(table.error);
      return;
    }

    setRawTable(table);
    setMapping(table.suggestedMapping);
    // Automatically open the column mapper if any required field wasn't auto-matched
    setShowMapper(!table.autoMatchedAllRequired);
  };

  const handleFile = (file: File | undefined) => {
    if (!file) return;
    const lower = file.name.toLowerCase();
    const isJson = lower.endsWith('.json') || file.type === 'application/json';
    const isCsv =
      lower.endsWith('.csv') ||
      lower.endsWith('.tsv') ||
      lower.endsWith('.txt') ||
      file.type === 'text/csv' ||
      file.type === 'text/plain' ||
      file.type === 'application/vnd.ms-excel';

    if (!isCsv && !isJson) {
      setErrorMessage('Please choose a .csv, .tsv, or .json data file.');
      return;
    }

    const reader = new FileReader();
    reader.onload = () => {
      loadDataString(
        String(reader.result || ''),
        file.name,
        isJson ? 'json' : 'csv'
      );
    };
    reader.onerror = () => {
      setErrorMessage('Could not read the selected file.');
    };
    reader.readAsText(file);
  };

  const handleFileChange = (e: ChangeEvent<HTMLInputElement>) => {
    handleFile(e.target.files?.[0]);
    e.target.value = '';
  };

  const handleDrop = (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setIsDragging(false);
    handleFile(e.dataTransfer.files?.[0]);
  };

  const handleParsePaste = () => {
    if (!pastedText.trim()) {
      setErrorMessage('Paste CSV or JSON reading rows before previewing.');
      return;
    }
    loadDataString(pastedText, 'Pasted data');
  };

  const handleDownloadSample = (format: 'csv' | 'json') => {
    const content = format === 'csv' ? SAMPLE_CSV_TEXT : SAMPLE_JSON_TEXT;
    const mime =
      format === 'csv'
        ? 'text/csv;charset=utf-8;'
        : 'application/json;charset=utf-8;';
    const blob = new Blob([content], { type: mime });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download =
      format === 'csv' ? 'citymind_sample.csv' : 'citymind_sample.json';
    link.click();
    URL.revokeObjectURL(url);
  };

  const mappedRows = useMemo(() => {
    if (!rawTable || !mapping) return [];
    return applyColumnMapping(rawTable, mapping);
  }, [rawTable, mapping]);

  const validCount = useMemo(
    () => mappedRows.filter((r) => r.valid).length,
    [mappedRows]
  );
  const invalidCount = mappedRows.length - validCount;
  const hasAnyCoords = useMemo(
    () => mappedRows.some((r) => r.latitude !== null && r.longitude !== null),
    [mappedRows]
  );

  const missingMappingFields = useMemo(() => {
    if (!mapping) return [];
    const missing: string[] = [];
    if (!mapping.areaCol) missing.push('Area / location');
    if (!mapping.valueCol) missing.push('Measured value');
    return missing;
  }, [mapping]);

  const handleImport = async () => {
    if (!rawTable || !mapping) return;
    if (missingMappingFields.length > 0) {
      setErrorMessage(
        `Map the required column(s) below before importing: ${missingMappingFields.join(', ')}.`
      );
      setShowMapper(true);
      return;
    }

    const validRows = mappedRows
      .filter((r) => r.valid && r.value !== null)
      .map((r) => ({
        category: r.category,
        area: r.area,
        value: r.value as number,
        notes: r.notes,
        latitude: r.latitude,
        longitude: r.longitude,
      }));

    if (validRows.length === 0) {
      setErrorMessage(
        'No valid rows found with the current column mapping. Adjust the mapped columns above and check the preview.'
      );
      setShowMapper(true);
      return;
    }

    setImporting(true);
    setErrorMessage(null);
    try {
      const summary = await onImportRows(validRows);
      setImportSummary(summary);
      setRawTable(null);
      setMapping(null);
      setFileName(null);
      setPastedText('');
    } catch (err) {
      setErrorMessage(
        err instanceof Error ? err.message : 'Could not import data readings.'
      );
    } finally {
      setImporting(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Upload / Paste panel */}
        <div className="lg:col-span-7 bg-white border border-slate-200 rounded-lg p-6 space-y-5">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div>
              <h2 className="text-lg font-semibold text-slate-900">
                Upload city monitoring data
              </h2>
              <p className="text-sm text-slate-500 mt-1">
                Import readings from any <span className="font-mono">.csv</span>,{' '}
                <span className="font-mono">.tsv</span>, or{' '}
                <span className="font-mono">.json</span> file (comma, semicolon,
                or tab delimited). Custom column names can be mapped below before
                importing.
              </p>
            </div>

            <div
              className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg shrink-0"
              role="tablist"
              aria-label="Upload input method"
            >
              <button
                type="button"
                role="tab"
                aria-selected={inputMode === 'file'}
                onClick={() => {
                  setInputMode('file');
                  setErrorMessage(null);
                }}
                className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                  inputMode === 'file'
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Upload file
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={inputMode === 'paste'}
                onClick={() => {
                  setInputMode('paste');
                  setErrorMessage(null);
                }}
                className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                  inputMode === 'paste'
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Paste data
              </button>
            </div>
          </div>

          {inputMode === 'file' ? (
            <div
              onDragOver={(e) => {
                e.preventDefault();
                setIsDragging(true);
              }}
              onDragLeave={() => setIsDragging(false)}
              onDrop={handleDrop}
              className={`border border-dashed rounded-lg p-8 text-center transition-colors ${
                isDragging
                  ? 'border-[#0F4C81] bg-blue-50/40'
                  : 'border-slate-300 bg-slate-50/60'
              }`}
            >
              <Upload className="w-6 h-6 text-slate-400 mx-auto mb-3" />
              <p className="text-sm font-medium text-slate-900">
                Drop a CSV or JSON file here, or browse from your device
              </p>
              <p className="text-xs text-slate-500 mt-1">
                Auto-detects UTF-8 BOM, comma/semicolon/tab delimiters, and custom
                column headers
              </p>
              <input
                ref={fileInputRef}
                type="file"
                accept=".csv,.tsv,.json,text/csv,application/json,text/plain"
                onChange={handleFileChange}
                className="hidden"
              />
              <div className="mt-4 flex flex-wrap items-center justify-center gap-3">
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="px-4 py-2 text-xs font-medium text-white bg-[#0F4C81] rounded-md hover:bg-[#0B3B65] transition-colors whitespace-nowrap shrink-0"
                >
                  Choose file
                </button>
                <button
                  type="button"
                  onClick={() =>
                    loadDataString(
                      SAMPLE_CSV_TEXT,
                      'citymind_sample.csv (demo)',
                      'csv'
                    )
                  }
                  className="px-4 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-md hover:bg-slate-50 transition-colors whitespace-nowrap shrink-0"
                >
                  Load sample CSV
                </button>
                <button
                  type="button"
                  onClick={() =>
                    loadDataString(
                      SAMPLE_JSON_TEXT,
                      'citymind_sample.json (demo)',
                      'json'
                    )
                  }
                  className="px-4 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-md hover:bg-slate-50 transition-colors whitespace-nowrap shrink-0"
                >
                  Load sample JSON
                </button>
              </div>
            </div>
          ) : (
            <div className="space-y-3">
              <label
                htmlFor="paste-data-textarea"
                className="block text-xs font-medium text-slate-700"
              >
                Paste CSV rows (with header) or a JSON array
              </label>
              <textarea
                id="paste-data-textarea"
                rows={7}
                value={pastedText}
                onChange={(e) => setPastedText(e.target.value)}
                placeholder={SAMPLE_CSV_TEXT}
                className="w-full p-3 text-xs font-mono bg-white border border-slate-300 rounded-md text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-[#0F4C81]/25 focus:border-[#0F4C81]"
              />
              <div className="flex flex-wrap items-center justify-between gap-3">
                <button
                  type="button"
                  onClick={() =>
                    setPastedText(
                      templateTab === 'csv' ? SAMPLE_CSV_TEXT : SAMPLE_JSON_TEXT
                    )
                  }
                  className="text-xs font-medium text-slate-600 hover:text-slate-900 underline underline-offset-2"
                >
                  Fill with sample {templateTab.toUpperCase()}
                </button>
                <button
                  type="button"
                  onClick={handleParsePaste}
                  className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium text-white bg-[#0F4C81] rounded-md hover:bg-[#0B3B65] transition-colors whitespace-nowrap shrink-0"
                >
                  <ClipboardPaste className="w-3.5 h-3.5" />
                  Preview pasted data
                </button>
              </div>
            </div>
          )}

          {errorMessage && (
            <div
              role="alert"
              className="px-4 py-3 text-sm text-red-800 bg-red-50 border border-red-200 rounded-md"
            >
              {errorMessage}
            </div>
          )}

          {importSummary && (
            <div
              role="status"
              className="px-4 py-3 text-sm text-emerald-900 bg-emerald-50 border border-emerald-200 rounded-md flex items-start gap-2.5"
            >
              <CheckCircle2 className="w-4 h-4 text-emerald-700 shrink-0 mt-0.5" />
              <div>
                <p className="font-medium">
                  Imported {importSummary.importedCount} reading
                  {importSummary.importedCount === 1 ? '' : 's'}.
                </p>
                <p className="text-xs text-emerald-800 mt-0.5">
                  {importSummary.alertsTriggered} alert
                  {importSummary.alertsTriggered === 1 ? '' : 's'} triggered
                  {importSummary.skippedCount > 0
                    ? ` · ${importSummary.skippedCount} invalid row(s) skipped`
                    : ''}
                  .
                </p>
              </div>
            </div>
          )}
        </div>

        {/* Format templates & downloads */}
        <div className="lg:col-span-5 bg-white border border-slate-200 rounded-lg p-6 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div
              className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg"
              role="tablist"
              aria-label="Sample template format"
            >
              <button
                type="button"
                role="tab"
                aria-selected={templateTab === 'csv'}
                onClick={() => setTemplateTab('csv')}
                className={`px-2.5 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                  templateTab === 'csv'
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                CSV format
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={templateTab === 'json'}
                onClick={() => setTemplateTab('json')}
                className={`px-2.5 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                  templateTab === 'json'
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                JSON format
              </button>
            </div>

            <button
              type="button"
              onClick={() => handleDownloadSample(templateTab)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-md hover:bg-slate-50 transition-colors whitespace-nowrap shrink-0"
            >
              <Download className="w-3.5 h-3.5" />
              Download {templateTab.toUpperCase()}
            </button>
          </div>

          <pre className="p-3.5 bg-slate-50 border border-slate-200 rounded-md text-xs font-mono text-slate-700 overflow-x-auto max-h-[260px] leading-relaxed">
            {templateTab === 'csv' ? SAMPLE_CSV_TEXT : SAMPLE_JSON_TEXT}
          </pre>

          <p className="text-xs text-slate-500 leading-relaxed">
            Standard columns are{' '}
            <span className="font-mono text-slate-700">
              category, area, value
            </span>{' '}
            (plus optional <span className="font-mono">notes</span>,{' '}
            <span className="font-mono">latitude</span>,{' '}
            <span className="font-mono">longitude</span>). If your file uses
            different header names, map them interactively after selecting the
            file.
          </p>
        </div>
      </div>

      {/* Column Mapper + Preview Table */}
      {rawTable && mapping && (
        <div className="bg-white border border-slate-200 rounded-lg overflow-hidden">
          <div className="px-5 py-4 border-b border-slate-200 flex flex-wrap items-center justify-between gap-4">
            <div className="flex items-center gap-2.5">
              <FileSpreadsheet className="w-4 h-4 text-slate-500 shrink-0" />
              <div>
                <h3 className="text-sm font-semibold text-slate-900">
                  Preview: {fileName}
                </h3>
                <p className="text-xs text-slate-500 font-mono tabular-nums">
                  {rawTable.format.toUpperCase()} · {rawTable.headers.length}{' '}
                  columns detected · {validCount} valid row
                  {validCount === 1 ? '' : 's'}
                  {invalidCount > 0 ? ` · ${invalidCount} skipped` : ''}
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => setShowMapper((prev) => !prev)}
                className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-md hover:bg-slate-50 transition-colors whitespace-nowrap shrink-0"
              >
                <Columns3 className="w-3.5 h-3.5" />
                {showMapper ? 'Hide column mapping' : 'Map columns'}
              </button>
              <button
                type="button"
                onClick={() => {
                  setRawTable(null);
                  setMapping(null);
                  setFileName(null);
                  setErrorMessage(null);
                }}
                className="px-3.5 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-md hover:bg-slate-50 transition-colors whitespace-nowrap shrink-0"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={
                  importing ||
                  validCount === 0 ||
                  missingMappingFields.length > 0
                }
                onClick={handleImport}
                className="px-4 py-2 text-xs font-medium text-white bg-[#0F4C81] rounded-md hover:bg-[#0B3B65] disabled:opacity-50 transition-colors whitespace-nowrap shrink-0"
              >
                {importing
                  ? 'Importing...'
                  : `Import ${validCount} reading${validCount === 1 ? '' : 's'}`}
              </button>
            </div>
          </div>

          {/* Interactive Column Mapper */}
          {showMapper && (
            <div className="px-5 py-4 bg-slate-50/80 border-b border-slate-200 space-y-4">
              <div className="flex flex-wrap items-baseline justify-between gap-2">
                <div>
                  <p className="text-xs font-semibold text-slate-900">
                    Column mapping
                  </p>
                  <p className="text-xs text-slate-500 mt-0.5">
                    Match columns from your uploaded file (
                    <span className="font-mono">
                      {rawTable.headers.join(', ')}
                    </span>
                    ) to CityMind fields.
                  </p>
                </div>
                {missingMappingFields.length > 0 && (
                  <p className="text-xs font-medium text-amber-700">
                    Select column for: {missingMappingFields.join(', ')}
                  </p>
                )}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-3">
                <div>
                  <label
                    htmlFor="map-category-col"
                    className="block text-xs font-medium text-slate-700 mb-1"
                  >
                    Category column
                  </label>
                  <select
                    id="map-category-col"
                    value={mapping.categoryCol}
                    onChange={(e) =>
                      setMapping({ ...mapping, categoryCol: e.target.value })
                    }
                    className="h-9 px-2.5 w-full text-xs bg-white border border-slate-300 rounded-md text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#0F4C81]/25 focus:border-[#0F4C81]"
                  >
                    <option value="">Use default category</option>
                    {rawTable.headers.map((h) => (
                      <option key={h} value={h}>
                        {h}
                      </option>
                    ))}
                  </select>
                </div>

                {!mapping.categoryCol && (
                  <div>
                    <label
                      htmlFor="map-default-category"
                      className="block text-xs font-medium text-slate-700 mb-1"
                    >
                      Default category
                    </label>
                    <select
                      id="map-default-category"
                      value={mapping.defaultCategory}
                      onChange={(e) =>
                        setMapping({
                          ...mapping,
                          defaultCategory: e.target.value as CategoryKey,
                        })
                      }
                      className="h-9 px-2.5 w-full text-xs bg-white border border-slate-300 rounded-md text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#0F4C81]/25 focus:border-[#0F4C81]"
                    >
                      {CATEGORY_ORDER.map((key) => (
                        <option key={key} value={key}>
                          {CATEGORIES[key].label}
                        </option>
                      ))}
                    </select>
                  </div>
                )}

                <div>
                  <label
                    htmlFor="map-area-col"
                    className="block text-xs font-medium text-slate-700 mb-1"
                  >
                    Area / location *
                  </label>
                  <select
                    id="map-area-col"
                    value={mapping.areaCol}
                    onChange={(e) =>
                      setMapping({ ...mapping, areaCol: e.target.value })
                    }
                    className="h-9 px-2.5 w-full text-xs bg-white border border-slate-300 rounded-md text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#0F4C81]/25 focus:border-[#0F4C81]"
                  >
                    <option value="">Select column...</option>
                    {rawTable.headers.map((h) => (
                      <option key={h} value={h}>
                        {h}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label
                    htmlFor="map-value-col"
                    className="block text-xs font-medium text-slate-700 mb-1"
                  >
                    Measured value *
                  </label>
                  <select
                    id="map-value-col"
                    value={mapping.valueCol}
                    onChange={(e) =>
                      setMapping({ ...mapping, valueCol: e.target.value })
                    }
                    className="h-9 px-2.5 w-full text-xs bg-white border border-slate-300 rounded-md text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#0F4C81]/25 focus:border-[#0F4C81]"
                  >
                    <option value="">Select column...</option>
                    {rawTable.headers.map((h) => (
                      <option key={h} value={h}>
                        {h}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label
                    htmlFor="map-notes-col"
                    className="block text-xs font-medium text-slate-700 mb-1"
                  >
                    Notes (optional)
                  </label>
                  <select
                    id="map-notes-col"
                    value={mapping.notesCol}
                    onChange={(e) =>
                      setMapping({ ...mapping, notesCol: e.target.value })
                    }
                    className="h-9 px-2.5 w-full text-xs bg-white border border-slate-300 rounded-md text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#0F4C81]/25 focus:border-[#0F4C81]"
                  >
                    <option value="">None</option>
                    {rawTable.headers.map((h) => (
                      <option key={h} value={h}>
                        {h}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label
                    htmlFor="map-lat-col"
                    className="block text-xs font-medium text-slate-700 mb-1"
                  >
                    Latitude (optional)
                  </label>
                  <select
                    id="map-lat-col"
                    value={mapping.latCol}
                    onChange={(e) =>
                      setMapping({ ...mapping, latCol: e.target.value })
                    }
                    className="h-9 px-2.5 w-full text-xs bg-white border border-slate-300 rounded-md text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#0F4C81]/25 focus:border-[#0F4C81]"
                  >
                    <option value="">None</option>
                    {rawTable.headers.map((h) => (
                      <option key={h} value={h}>
                        {h}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label
                    htmlFor="map-lng-col"
                    className="block text-xs font-medium text-slate-700 mb-1"
                  >
                    Longitude (optional)
                  </label>
                  <select
                    id="map-lng-col"
                    value={mapping.lngCol}
                    onChange={(e) =>
                      setMapping({ ...mapping, lngCol: e.target.value })
                    }
                    className="h-9 px-2.5 w-full text-xs bg-white border border-slate-300 rounded-md text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#0F4C81]/25 focus:border-[#0F4C81]"
                  >
                    <option value="">None</option>
                    {rawTable.headers.map((h) => (
                      <option key={h} value={h}>
                        {h}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
            </div>
          )}

          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-sm">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50/70 text-xs font-medium text-slate-500">
                  <th className="py-2.5 px-4">Row</th>
                  <th className="py-2.5 px-4">Category</th>
                  <th className="py-2.5 px-4">Area</th>
                  <th className="py-2.5 px-4 text-right">Value</th>
                  {hasAnyCoords && <th className="py-2.5 px-4">Coordinates</th>}
                  <th className="py-2.5 px-4">Notes</th>
                  <th className="py-2.5 px-4">Validation</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {mappedRows.slice(0, 12).map((row) => {
                  const meta = CATEGORIES[row.category as CategoryKey];
                  const triggersAlert =
                    row.valid &&
                    row.value !== null &&
                    meta &&
                    row.value > meta.highLimit;

                  return (
                    <tr
                      key={row.rowNumber}
                      className={!row.valid ? 'bg-red-50/40' : ''}
                    >
                      <td className="py-2.5 px-4 font-mono text-xs text-slate-500 tabular-nums">
                        {row.rowNumber}
                      </td>
                      <td className="py-2.5 px-4 text-slate-800 whitespace-nowrap">
                        {meta ? meta.label : row.category || '—'}
                      </td>
                      <td className="py-2.5 px-4 font-medium text-slate-900 whitespace-nowrap">
                        {row.area || '—'}
                      </td>
                      <td className="py-2.5 px-4 text-right font-mono tabular-nums text-slate-900 whitespace-nowrap">
                        {row.value !== null
                          ? `${formatNumber(row.value)} ${meta?.unit || ''}`
                          : row.valueRaw || '—'}
                      </td>
                      {hasAnyCoords && (
                        <td className="py-2.5 px-4 font-mono text-xs text-slate-500 tabular-nums whitespace-nowrap">
                          {row.latitude !== null && row.longitude !== null
                            ? `${row.latitude.toFixed(4)}, ${row.longitude.toFixed(4)}`
                            : '—'}
                        </td>
                      )}
                      <td className="py-2.5 px-4 text-slate-600">
                        {row.notes || '—'}
                      </td>
                      <td className="py-2.5 px-4 text-xs font-medium whitespace-nowrap">
                        {!row.valid ? (
                          <span className="text-red-700">
                            Skip · {row.reason}
                          </span>
                        ) : triggersAlert ? (
                          <span className="text-amber-700">
                            Valid · Will trigger alert
                          </span>
                        ) : (
                          <span className="text-emerald-700">Valid</span>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}
