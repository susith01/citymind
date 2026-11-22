import { CATEGORIES, type CategoryKey } from '../types/citymind';

export interface ParsedDataRow {
  rowNumber: number;
  category: string;
  area: string;
  valueRaw: string;
  value: number | null;
  notes: string;
  latitude: number | null;
  longitude: number | null;
  valid: boolean;
  reason?: string;
}

export type ParsedCsvRow = ParsedDataRow;

export interface ColumnMapping {
  categoryCol: string; // header name or '' to use defaultCategory
  defaultCategory: CategoryKey;
  areaCol: string;
  valueCol: string;
  notesCol: string;
  latCol: string;
  lngCol: string;
}

export interface RawTableData {
  format: 'csv' | 'json';
  delimiter?: string;
  headers: string[];
  rawRows: Record<string, string>[];
  suggestedMapping: ColumnMapping;
  autoMatchedAllRequired: boolean;
  error?: string;
}

export interface CsvParseOutput {
  format: 'csv' | 'json';
  headers: string[];
  missingColumns: string[];
  rows: ParsedDataRow[];
  error?: string;
}

const VALID_KEYS = new Set<string>(Object.keys(CATEGORIES));

const CATEGORY_ALIASES: Record<string, CategoryKey> = {
  traffic: 'traffic',
  'traffic volume': 'traffic',
  'traffic flow': 'traffic',
  vehicles: 'traffic',
  'vehicles/hour': 'traffic',
  congestion: 'traffic',
  pollution: 'pollution',
  aqi: 'pollution',
  'air pollution': 'pollution',
  'air pollution (aqi)': 'pollution',
  'air quality': 'pollution',
  air: 'pollution',
  pm25: 'pollution',
  'pm2.5': 'pollution',
  water: 'water',
  'water usage': 'water',
  'water consumption': 'water',
  'water level': 'water',
  litres: 'water',
  liters: 'water',
  energy: 'energy',
  'energy usage': 'energy',
  'energy consumption': 'energy',
  electricity: 'energy',
  power: 'energy',
  kwh: 'energy',
  waste: 'waste',
  'waste level': 'waste',
  'waste management': 'waste',
  garbage: 'waste',
  trash: 'waste',
  bin: 'waste',
};

export function normalizeCategoryValue(raw: unknown): CategoryKey | '' {
  const cleaned = String(raw ?? '')
    .trim()
    .toLowerCase()
    .replace(/[_-]+/g, ' ')
    .replace(/\s+/g, ' ');
  if (!cleaned) return '';
  if (VALID_KEYS.has(cleaned)) return cleaned as CategoryKey;
  if (CATEGORY_ALIASES[cleaned]) return CATEGORY_ALIASES[cleaned];

  if (cleaned.includes('traffic') || cleaned.includes('vehicle')) return 'traffic';
  if (cleaned.includes('pollut') || cleaned.includes('aqi') || cleaned.includes('air')) {
    return 'pollution';
  }
  if (cleaned.includes('water') || cleaned.includes('litre') || cleaned.includes('liter')) {
    return 'water';
  }
  if (cleaned.includes('energy') || cleaned.includes('power') || cleaned.includes('electr') || cleaned.includes('kwh')) {
    return 'energy';
  }
  if (cleaned.includes('waste') || cleaned.includes('garbage') || cleaned.includes('trash') || cleaned.includes('bin')) {
    return 'waste';
  }
  return '';
}

function parseNumericValue(raw: unknown): number | null {
  if (raw === undefined || raw === null) return null;
  const str = String(raw).trim();
  if (!str) return null;
  // Strip thousand separators and trailing unit symbols like "%"
  const cleaned = str.replace(/,/g, '').replace(/\s*%$/, '').trim();
  const num = Number(cleaned);
  if (!Number.isFinite(num)) return null;
  return num;
}

function parseOptionalCoord(
  raw: unknown,
  min: number,
  max: number
): number | null {
  if (raw === undefined || raw === null || String(raw).trim() === '') {
    return null;
  }
  const num = Number(String(raw).trim());
  if (!Number.isFinite(num) || num < min || num > max) {
    return null;
  }
  return Math.round(num * 1000000) / 1000000;
}

function validateRecord(
  rowNumber: number,
  rawCategory: unknown,
  defaultCategory: CategoryKey | null,
  rawArea: unknown,
  rawValue: unknown,
  rawNotes: unknown,
  rawLat: unknown,
  rawLng: unknown
): ParsedDataRow {
  const normalizedCategory = normalizeCategoryValue(rawCategory);
  const effectiveCategory =
    normalizedCategory || (defaultCategory ?? '');
  const rawCategoryText = String(rawCategory ?? '').trim();

  const area = String(rawArea ?? '').trim();
  const valueRaw =
    rawValue === undefined || rawValue === null ? '' : String(rawValue).trim();
  const notes =
    rawNotes === undefined || rawNotes === null ? '' : String(rawNotes).trim();
  const parsedNum = parseNumericValue(valueRaw);

  const lat = parseOptionalCoord(rawLat, -90, 90);
  const lng = parseOptionalCoord(rawLng, -180, 180);
  const hasBothCoords = lat !== null && lng !== null;

  let valid = true;
  let reason: string | undefined;

  if (!effectiveCategory || !VALID_KEYS.has(effectiveCategory)) {
    valid = false;
    reason = `Unknown category "${rawCategoryText || 'empty'}"`;
  } else if (!area) {
    valid = false;
    reason = 'Missing area';
  } else if (parsedNum === null || parsedNum < 0) {
    valid = false;
    reason = 'Value must be a number >= 0';
  }

  return {
    rowNumber,
    category: effectiveCategory || rawCategoryText,
    area,
    valueRaw,
    value: valid ? parsedNum : null,
    notes,
    latitude: hasBothCoords ? lat : null,
    longitude: hasBothCoords ? lng : null,
    valid,
    reason,
  };
}

function detectDelimiter(headerLine: string): string {
  const candidates = [',', ';', '\t', '|'];
  let best = ',';
  let bestCount = -1;

  for (const delim of candidates) {
    let inQuotes = false;
    let count = 0;
    for (let i = 0; i < headerLine.length; i++) {
      const ch = headerLine[i];
      if (ch === '"') {
        inQuotes = !inQuotes;
      } else if (ch === delim && !inQuotes) {
        count++;
      }
    }
    if (count > bestCount) {
      bestCount = count;
      best = delim;
    }
  }
  return best;
}

function splitDelimitedLine(line: string, delimiter: string): string[] {
  const fields: string[] = [];
  let current = '';
  let inQuotes = false;

  for (let i = 0; i < line.length; i++) {
    const char = line[i];
    if (char === '"') {
      if (inQuotes && line[i + 1] === '"') {
        current += '"';
        i++;
      } else {
        inQuotes = !inQuotes;
      }
    } else if (char === delimiter && !inQuotes) {
      fields.push(current.trim());
      current = '';
    } else {
      current += char;
    }
  }
  fields.push(current.trim());
  return fields;
}

function normalizeHeaderName(name: string): string {
  return name
    .replace(/^\uFEFF/, '')
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '');
}

function findMatchingHeader(headers: string[], aliases: string[]): string {
  const normalizedPairs = headers.map((h) => ({
    raw: h,
    norm: normalizeHeaderName(h),
  }));

  // Exact match first
  for (const alias of aliases) {
    const exact = normalizedPairs.find((p) => p.norm === alias);
    if (exact) return exact.raw;
  }
  // Substring / contains match second
  for (const alias of aliases) {
    if (alias.length < 3) continue;
    const partial = normalizedPairs.find(
      (p) => p.norm.includes(alias) || alias.includes(p.norm)
    );
    if (partial && partial.norm.length >= 2) return partial.raw;
  }
  return '';
}

function inferDefaultCategoryFromHeaders(headers: string[]): CategoryKey {
  const joined = headers.map((h) => h.toLowerCase()).join(' ');
  const inferred = normalizeCategoryValue(joined);
  return inferred || 'traffic';
}

function buildSuggestedMapping(headers: string[]): {
  mapping: ColumnMapping;
  autoMatchedAllRequired: boolean;
} {
  const categoryCol = findMatchingHeader(headers, [
    'category',
    'metric',
    'sensor_type',
    'sensor',
    'type',
    'parameter',
    'indicator',
    'domain',
  ]);

  const areaCol = findMatchingHeader(headers, [
    'area',
    'location',
    'zone',
    'district',
    'ward',
    'city',
    'station',
    'neighborhood',
    'neighbourhood',
    'place',
    'region',
    'sector',
    'street',
    'road',
    'site',
    'name',
  ]);

  const valueCol = findMatchingHeader(headers, [
    'value',
    'reading',
    'measurement',
    'measured_value',
    'amount',
    'level',
    'aqi',
    'count',
    'usage',
    'consumption',
    'volume',
    'load',
    'score',
    'val',
    'traffic',
    'pollution',
    'water',
    'energy',
    'waste',
  ]);

  const notesCol = findMatchingHeader(headers, [
    'notes',
    'note',
    'comment',
    'comments',
    'description',
    'remarks',
    'remark',
    'details',
    'observation',
  ]);

  const latCol = findMatchingHeader(headers, ['latitude', 'lat']);
  const lngCol = findMatchingHeader(headers, ['longitude', 'lng', 'lon', 'long']);

  const defaultCategory = inferDefaultCategoryFromHeaders(headers);
  const autoMatchedAllRequired = Boolean(categoryCol && areaCol && valueCol);

  return {
    mapping: {
      categoryCol,
      defaultCategory,
      areaCol,
      valueCol,
      notesCol,
      latCol,
      lngCol,
    },
    autoMatchedAllRequired,
  };
}

export function parseRawUploadedTable(
  text: string,
  hint?: 'csv' | 'json'
): RawTableData {
  // Strip UTF-8 BOM and normalize line endings
  const cleanedText = text
    .replace(/^\uFEFF/, '')
    .replace(/\r\n/g, '\n')
    .replace(/\r/g, '\n')
    .trim();

  if (!cleanedText) {
    return {
      format: hint || 'csv',
      headers: [],
      rawRows: [],
      suggestedMapping: {
        categoryCol: '',
        defaultCategory: 'traffic',
        areaCol: '',
        valueCol: '',
        notesCol: '',
        latCol: '',
        lngCol: '',
      },
      autoMatchedAllRequired: false,
      error: 'The uploaded file is empty.',
    };
  }

  const isJson =
    hint === 'json' ||
    cleanedText.startsWith('[') ||
    cleanedText.startsWith('{');

  if (isJson) {
    try {
      const parsed = JSON.parse(cleanedText) as unknown;
      const items = Array.isArray(parsed)
        ? parsed
        : parsed &&
            typeof parsed === 'object' &&
            Array.isArray((parsed as { readings?: unknown[] }).readings)
          ? (parsed as { readings: unknown[] }).readings
          : null;

      if (!items) {
        return {
          format: 'json',
          headers: [],
          rawRows: [],
          suggestedMapping: {
            categoryCol: '',
            defaultCategory: 'traffic',
            areaCol: '',
            valueCol: '',
            notesCol: '',
            latCol: '',
            lngCol: '',
          },
          autoMatchedAllRequired: false,
          error:
            'JSON must be an array of objects (or an object with a "readings" array).',
        };
      }

      const headerSet = new Set<string>();
      const rawRows: Record<string, string>[] = items.map((item) => {
        const out: Record<string, string> = {};
        if (item && typeof item === 'object') {
          for (const [k, v] of Object.entries(item as Record<string, unknown>)) {
            headerSet.add(k);
            out[k] = v === undefined || v === null ? '' : String(v);
          }
        }
        return out;
      });

      const headers = Array.from(headerSet);
      const { mapping, autoMatchedAllRequired } = buildSuggestedMapping(headers);
      return {
        format: 'json',
        headers,
        rawRows,
        suggestedMapping: mapping,
        autoMatchedAllRequired,
      };
    } catch {
      return {
        format: 'json',
        headers: [],
        rawRows: [],
        suggestedMapping: {
          categoryCol: '',
          defaultCategory: 'traffic',
          areaCol: '',
          valueCol: '',
          notesCol: '',
          latCol: '',
          lngCol: '',
        },
        autoMatchedAllRequired: false,
        error: 'Could not parse JSON. Check for valid JSON syntax.',
      };
    }
  }

  // CSV parsing with automatic delimiter detection (comma, semicolon, tab, pipe)
  const lines = cleanedText
    .split('\n')
    .map((l) => l.trim())
    .filter((l) => l.length > 0);

  if (lines.length < 2) {
    return {
      format: 'csv',
      headers: [],
      rawRows: [],
      suggestedMapping: {
        categoryCol: '',
        defaultCategory: 'traffic',
        areaCol: '',
        valueCol: '',
        notesCol: '',
        latCol: '',
        lngCol: '',
      },
      autoMatchedAllRequired: false,
      error: 'CSV must include a header row and at least one data row.',
    };
  }

  const delimiter = detectDelimiter(lines[0]);
  const rawHeaders = splitDelimitedLine(lines[0], delimiter).map((h, idx) =>
    h.replace(/^\uFEFF/, '').trim() || `Column ${idx + 1}`
  );

  // Deduplicate header names if any repeat
  const seen: Record<string, number> = {};
  const headers = rawHeaders.map((h) => {
    const count = seen[h] || 0;
    seen[h] = count + 1;
    return count === 0 ? h : `${h} (${count + 1})`;
  });

  const rawRows: Record<string, string>[] = [];
  for (let i = 1; i < lines.length; i++) {
    const cols = splitDelimitedLine(lines[i], delimiter);
    const rowObj: Record<string, string> = {};
    for (let c = 0; c < headers.length; c++) {
      rowObj[headers[c]] = cols[c] ?? '';
    }
    rawRows.push(rowObj);
  }

  const { mapping, autoMatchedAllRequired } = buildSuggestedMapping(headers);
  return {
    format: 'csv',
    delimiter,
    headers,
    rawRows,
    suggestedMapping: mapping,
    autoMatchedAllRequired,
  };
}

export function applyColumnMapping(
  table: RawTableData,
  mapping: ColumnMapping
): ParsedDataRow[] {
  return table.rawRows.map((row, idx) => {
    const rawCat = mapping.categoryCol ? row[mapping.categoryCol] : '';
    const fallbackCat = mapping.categoryCol ? null : mapping.defaultCategory;
    const rawArea = mapping.areaCol ? row[mapping.areaCol] : '';
    const rawValue = mapping.valueCol ? row[mapping.valueCol] : '';
    const rawNotes = mapping.notesCol ? row[mapping.notesCol] : '';
    const rawLat = mapping.latCol ? row[mapping.latCol] : '';
    const rawLng = mapping.lngCol ? row[mapping.lngCol] : '';

    return validateRecord(
      idx + 2,
      rawCat,
      fallbackCat,
      rawArea,
      rawValue,
      rawNotes,
      rawLat,
      rawLng
    );
  });
}

export const SAMPLE_JSON_TEXT = JSON.stringify(
  [
    {
      category: 'traffic',
      area: 'Central Road',
      value: 680,
      notes: 'Afternoon JSON sample',
      latitude: 37.7793,
      longitude: -122.4193,
    },
    {
      category: 'pollution',
      area: 'North Zone',
      value: 158,
      notes: 'Elevated AQI reading',
      latitude: 37.7985,
      longitude: -122.4165,
    },
    {
      category: 'energy',
      area: 'Tech Park',
      value: 10800,
      notes: 'Grid check',
      latitude: 37.7676,
      longitude: -122.3935,
    },
  ],
  null,
  2
);

export function readingsToCsv(
  readings: {
    id: number;
    category: string;
    area: string;
    value: number;
    unit: string;
    notes: string;
    latitude?: number | null;
    longitude?: number | null;
    recorded_at: string;
  }[]
): string {
  const escape = (val: string | number | null | undefined) => {
    const str = String(val ?? '');
    if (str.includes(',') || str.includes('"') || str.includes('\n')) {
      return `"${str.replace(/"/g, '""')}"`;
    }
    return str;
  };

  const header =
    'id,category,area,value,unit,notes,latitude,longitude,recorded_at';
  const lines = readings.map((r) =>
    [
      escape(r.id),
      escape(r.category),
      escape(r.area),
      escape(r.value),
      escape(r.unit),
      escape(r.notes),
      escape(r.latitude ?? ''),
      escape(r.longitude ?? ''),
      escape(r.recorded_at),
    ].join(',')
  );

  return [header, ...lines].join('\n');
}
