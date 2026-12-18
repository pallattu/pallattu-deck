import { formatTableCellValue, withTableLocale } from './format.js';
import type { ResolvedTableMessages } from './messages.js';
import { getTableCellValue } from './row-model.js';
import type {
  TableColumn,
  TableColumnFilter,
  TableColumnProfile,
  TableColumnProfileBin,
  TableColumnProfileFrequentValue,
  TableColumnProfileKind,
  TableRow,
} from './types.js';

const ISO_DATE_RE = /^\d{4}-\d{2}-\d{2}(?:[T\s]\d{2}:\d{2}(?::\d{2}(?:\.\d+)?)?(?:Z|[+-]\d{2}:?\d{2})?)?$/;

function isMissingProfileValue(value: unknown): boolean {
  if (value === null || value === undefined) return true;
  if (typeof value === 'string') return value.trim() === '';
  if (typeof value === 'number') return !Number.isFinite(value);
  if (value instanceof Date) return Number.isNaN(value.getTime());
  return false;
}

function parseDateMs(value: unknown): number | null {
  if (value instanceof Date) {
    const ms = value.getTime();
    return Number.isNaN(ms) ? null : ms;
  }
  if (typeof value === 'string') {
    const trimmed = value.trim();
    if (!ISO_DATE_RE.test(trimmed)) return null;
    const ms = Date.parse(trimmed);
    return Number.isFinite(ms) ? ms : null;
  }
  return null;
}

function parseNumberValue(value: unknown, allowNumericString: boolean): number | null {
  if (typeof value === 'number') return Number.isFinite(value) ? value : null;
  if (allowNumericString && typeof value === 'string') {
    const trimmed = value.trim();
    if (trimmed === '') return null;
    const parsed = Number(trimmed);
    return Number.isFinite(parsed) ? parsed : null;
  }
  return null;
}

function formatProfileValueLabel(
  value: unknown,
  col: TableColumn,
  sampleRow: TableRow,
  messages: ResolvedTableMessages,
  locale?: string
): string {
  if (isMissingProfileValue(value)) return messages.profileEmptyValueLabel;
  if (col.format) return col.format(value, sampleRow);
  if (col.valueFormat) return formatTableCellValue(value, withTableLocale(col.valueFormat, locale));
  if (value instanceof Date) return value.toISOString().slice(0, 10);
  return String(value);
}

function formatCompactNumber(val: number, locale?: string): string {
  if (Number.isInteger(val)) return String(val);
  try {
    return new Intl.NumberFormat(locale, { maximumFractionDigits: 2 }).format(val);
  } catch {
    return String(Math.round(val * 100) / 100);
  }
}

function formatDateLabel(ms: number): string {
  return new Date(ms).toISOString().slice(0, 10);
}

function normalizeDistinctKey(value: unknown): string {
  if (value instanceof Date) return `date:${value.getTime()}`;
  if (typeof value === 'number') return `num:${value}`;
  if (typeof value === 'boolean') return `bool:${value}`;
  if (typeof value === 'string') {
    const ms = parseDateMs(value);
    if (ms !== null) return `date:${ms}:${value.trim()}`;
    return `str:${value}`;
  }
  return `obj:${String(value)}`;
}

export interface ComputeColumnProfileParams {
  column: TableColumn;
  rows: TableRow[];
  messages: ResolvedTableMessages;
  locale?: string;
  hasRemoteModel?: boolean;
  remoteTotalRows?: number;
  isDerivedColumn?: boolean;
  maxFrequentValues?: number;
  maxBins?: number;
}

/**
 * Computes pure statistics (missing/distinct counts, numeric/date bounds, intervals,
 * and frequent values) over the supplied rows, including derived columns.
 */
export function computeTableColumnProfile(params: ComputeColumnProfileParams): TableColumnProfile {
  const {
    column,
    rows,
    messages,
    locale,
    hasRemoteModel = false,
    remoteTotalRows,
    isDerivedColumn = false,
    maxFrequentValues = 10,
    maxBins = 5,
  } = params;

  let missingCount = 0;
  let nonMissingCount = 0;
  const distinctKeys = new Set<string>();
  const freqMap = new Map<
    string,
    { value: unknown; label: string; count: number; isMissing: boolean }
  >();

  let numCount = 0;
  let dateCount = 0;
  let boolCount = 0;
  let textCount = 0;

  const numbers: number[] = [];
  const timestamps: number[] = [];

  const allowNumericString = column.filterType === 'number' || column.editor === 'number';

  for (const row of rows) {
    const raw = getTableCellValue(row, column);
    if (isMissingProfileValue(raw)) {
      missingCount += 1;
      const prev = freqMap.get('__missing__');
      if (prev) prev.count += 1;
      else {
        freqMap.set('__missing__', {
          value: '',
          label: messages.profileEmptyValueLabel,
          count: 1,
          isMissing: true,
        });
      }
      continue;
    }

    nonMissingCount += 1;
    const key = normalizeDistinctKey(raw);
    distinctKeys.add(key);

    const prev = freqMap.get(key);
    if (prev) {
      prev.count += 1;
    } else {
      freqMap.set(key, {
        value: raw,
        label: formatProfileValueLabel(raw, column, row, messages, locale),
        count: 1,
        isMissing: false,
      });
    }

    const numVal = parseNumberValue(raw, allowNumericString);
    if (numVal !== null) {
      numCount += 1;
      numbers.push(numVal);
      continue;
    }
    const msVal = parseDateMs(raw);
    if (msVal !== null) {
      dateCount += 1;
      timestamps.push(msVal);
      continue;
    }
    if (typeof raw === 'boolean') {
      boolCount += 1;
      continue;
    }
    textCount += 1;
  }

  let kind: TableColumnProfileKind;
  if (nonMissingCount === 0) {
    kind =
      column.filterType === 'number' || column.editor === 'number'
        ? 'number'
        : column.filterType === 'date' || column.editor === 'date'
          ? 'date'
          : 'text';
  } else if (numCount === nonMissingCount) {
    kind = 'number';
  } else if (dateCount === nonMissingCount) {
    kind = 'date';
  } else if (boolCount === nonMissingCount) {
    kind = 'boolean';
  } else if (textCount === nonMissingCount) {
    kind = 'text';
  } else if (column.filterType === 'date' && dateCount > 0) {
    kind = 'date';
  } else if (column.filterType === 'number' && numCount > 0) {
    kind = 'number';
  } else {
    kind = 'mixed';
  }

  let numeric: TableColumnProfile['numeric'];
  const bins: TableColumnProfileBin[] = [];

  if (numbers.length > 0 && (kind === 'number' || (kind === 'mixed' && numCount >= dateCount && numCount >= textCount))) {
    const sorted = [...numbers].sort((a, b) => a - b);
    const min = sorted[0]!;
    const max = sorted[sorted.length - 1]!;
    const sum = sorted.reduce((acc, n) => acc + n, 0);
    const mean = sum / sorted.length;
    const mid = Math.floor(sorted.length / 2);
    const median =
      sorted.length % 2 === 1 ? sorted[mid]! : (sorted[mid - 1]! + sorted[mid]!) / 2;
    numeric = { min, max, mean, median, sum };

    if (max > min && maxBins > 0) {
      const binCount = Math.min(maxBins, Math.max(2, distinctKeys.size));
      const step = (max - min) / binCount;
      for (let i = 0; i < binCount; i++) {
        const lo = min + step * i;
        const hi = i === binCount - 1 ? max : min + step * (i + 1);
        const isLast = i === binCount - 1;
        let count = 0;
        for (const n of sorted) {
          if (n >= lo && (isLast ? n <= hi : n < hi)) count += 1;
        }
        bins.push({
          min: lo,
          max: hi,
          minInclusive: true,
          maxInclusive: isLast,
          label: `${formatCompactNumber(lo, locale)} – ${formatCompactNumber(hi, locale)}`,
          count,
          kind: 'number',
        });
      }
    }
  }

  let date: TableColumnProfile['date'];
  if (timestamps.length > 0 && (kind === 'date' || (kind === 'mixed' && dateCount > numCount && dateCount >= textCount))) {
    const sortedMs = [...timestamps].sort((a, b) => a - b);
    const minMs = sortedMs[0]!;
    const maxMs = sortedMs[sortedMs.length - 1]!;
    date = {
      minMs,
      maxMs,
      minLabel: formatDateLabel(minMs),
      maxLabel: formatDateLabel(maxMs),
    };

    if (maxMs > minMs && maxBins > 0 && bins.length === 0) {
      const binCount = Math.min(maxBins, Math.max(2, distinctKeys.size));
      const step = (maxMs - minMs) / binCount;
      for (let i = 0; i < binCount; i++) {
        const lo = Math.round(minMs + step * i);
        const hi = i === binCount - 1 ? maxMs : Math.round(minMs + step * (i + 1));
        const isLast = i === binCount - 1;
        let count = 0;
        for (const ms of sortedMs) {
          if (ms >= lo && (isLast ? ms <= hi : ms < hi)) count += 1;
        }
        bins.push({
          min: lo,
          max: hi,
          minInclusive: true,
          maxInclusive: isLast,
          label: `${formatDateLabel(lo)} to ${formatDateLabel(hi)}`,
          count,
          kind: 'date',
        });
      }
    }
  }

  const totalRows = rows.length;
  const frequentValues: TableColumnProfileFrequentValue[] = Array.from(freqMap.values())
    .sort(
      (a, b) =>
        b.count - a.count ||
        Number(a.isMissing) - Number(b.isMissing) ||
        a.label.localeCompare(b.label)
    )
    .slice(0, maxFrequentValues)
    .map((entry) => ({
      value: entry.value,
      label: entry.label,
      count: entry.count,
      percent: totalRows > 0 ? Math.round((entry.count / totalRows) * 1000) / 10 : 0,
      ...(entry.isMissing ? { isMissing: true } : {}),
    }));

  return {
    columnKey: column.key,
    columnLabel: column.label ?? column.key,
    kind,
    totalRows,
    nonMissingCount,
    missingCount,
    distinctCount: distinctKeys.size,
    isDerived: Boolean(isDerivedColumn || typeof column.valueGetter === 'function'),
    isRemoteLoadedOnly: hasRemoteModel,
    ...(hasRemoteModel && typeof remoteTotalRows === 'number' ? { remoteTotalRows } : {}),
    ...(numeric ? { numeric } : {}),
    ...(date ? { date } : {}),
    frequentValues,
    bins,
  };
}

/**
 * Converts a frequent value item from a column profile into a typed TableColumnFilter.
 */
export function buildFilterFromProfileValue(
  profileKind: TableColumnProfileKind,
  entry: TableColumnProfileFrequentValue
): TableColumnFilter {
  const filterType: 'text' | 'number' | 'date' =
    profileKind === 'number' ? 'number' : profileKind === 'date' ? 'date' : 'text';

  if (entry.isMissing) {
    return { type: filterType, operator: 'blank' };
  }
  if (filterType === 'number' && typeof entry.value === 'number' && Number.isFinite(entry.value)) {
    return { type: 'number', operator: 'eq', value: entry.value };
  }
  if (filterType === 'date') {
    const str =
      entry.value instanceof Date
        ? entry.value.toISOString()
        : typeof entry.value === 'string'
          ? entry.value
          : String(entry.value);
    return { type: 'date', operator: 'eq', value: str };
  }
  return { type: 'text', operator: 'eq', value: String(entry.value) };
}

/**
 * Converts a distribution bin from a column profile into a typed range TableColumnFilter.
 */
export function buildFilterFromProfileBin(bin: TableColumnProfileBin): TableColumnFilter {
  if (bin.kind === 'date') {
    return {
      type: 'date',
      operator: 'between',
      value: [new Date(bin.min).toISOString(), new Date(bin.max).toISOString()],
    };
  }
  return {
    type: 'number',
    operator: 'between',
    value: [bin.min, bin.max],
  };
}
