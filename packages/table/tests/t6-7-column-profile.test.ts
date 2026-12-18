import { describe, expect, it } from 'vitest';
import {
  buildFilterFromProfileBin,
  buildFilterFromProfileValue,
  computeTableColumnProfile,
} from '../src/column-profile.js';
import { defaultTableMessages } from '../src/messages.js';
import { processTableRows } from '../src/row-model.js';
import type { TableColumn, TableRow } from '../src/types.js';

describe('T6.7 column profiling and filter-from-profile helpers', () => {
  const columns: TableColumn[] = [
    { key: 'id', label: 'ID' },
    { key: 'region', label: 'Region' },
    { key: 'amount', label: 'Amount', editor: 'number' },
    { key: 'hiredAt', label: 'Hired At', filterType: 'date' },
    {
      key: 'margin',
      label: 'Margin',
      valueGetter: (row) => Number(row.amount ?? 0) * 0.25,
    },
  ];

  const rows: TableRow[] = [
    { id: '1', region: 'East', amount: 100, hiredAt: '2025-01-10', margin: 25 },
    { id: '2', region: 'East', amount: 200, hiredAt: '2025-03-15', margin: 50 },
    { id: '3', region: 'West', amount: 300, hiredAt: new Date('2025-06-20T00:00:00.000Z'), margin: 75 },
    { id: '4', region: '', amount: null, hiredAt: null, margin: 0 },
    { id: '5', region: null, amount: 400, hiredAt: '2025-09-01', margin: 100 },
  ];

  it('counts missing, blanks, and distinct values and converts them to filters', () => {
    const profile = computeTableColumnProfile({
      column: columns[1]!,
      rows,
      messages: defaultTableMessages,
    });

    expect(profile.kind).toBe('text');
    expect(profile.totalRows).toBe(5);
    expect(profile.nonMissingCount).toBe(3);
    expect(profile.missingCount).toBe(2);
    expect(profile.distinctCount).toBe(2);
    expect(profile.frequentValues[0]).toMatchObject({ label: 'East', count: 2 });
    const blankEntry = profile.frequentValues.find((f) => f.isMissing);
    expect(blankEntry?.count).toBe(2);

    const blankFilter = buildFilterFromProfileValue(profile.kind, blankEntry!);
    expect(blankFilter).toEqual({ type: 'text', operator: 'blank' });
    const filteredBlanks = processTableRows(rows, columns, '', new Map([['region', blankFilter]]), []).processedRows;
    expect(filteredBlanks.map((r) => r.id)).toEqual(['4', '5']);

    const eastFilter = buildFilterFromProfileValue(profile.kind, profile.frequentValues[0]!);
    const filteredEast = processTableRows(rows, columns, '', new Map([['region', eastFilter]]), []).processedRows;
    expect(filteredEast.map((r) => r.id)).toEqual(['1', '2']);
  });

  it('computes numeric bounds, stats, and filterable distribution bins', () => {
    const profile = computeTableColumnProfile({
      column: columns[2]!,
      rows,
      messages: defaultTableMessages,
    });

    expect(profile.kind).toBe('number');
    expect(profile.nonMissingCount).toBe(4);
    expect(profile.missingCount).toBe(1);
    expect(profile.numeric).toEqual({
      min: 100,
      max: 400,
      mean: 250,
      median: 250,
      sum: 1000,
    });
    expect(profile.bins.length).toBeGreaterThanOrEqual(2);
    const firstBin = profile.bins[0]!;
    const binFilter = buildFilterFromProfileBin(firstBin);
    expect(binFilter).toEqual({ type: 'number', operator: 'between', value: [firstBin.min, firstBin.max] });
    const filtered = processTableRows(rows, columns, '', new Map([['amount', binFilter]]), []).processedRows;
    expect(filtered.length).toBeGreaterThan(0);
    expect(filtered.every((r) => Number(r.amount) >= firstBin.min && Number(r.amount) <= firstBin.max)).toBe(true);
  });

  it('computes date bounds and interval bins across ISO strings and Date objects', () => {
    const profile = computeTableColumnProfile({
      column: columns[3]!,
      rows,
      messages: defaultTableMessages,
    });

    expect(profile.kind).toBe('date');
    expect(profile.nonMissingCount).toBe(4);
    expect(profile.missingCount).toBe(1);
    expect(profile.date?.minLabel).toBe('2025-01-10');
    expect(profile.date?.maxLabel).toBe('2025-09-01');
    expect(profile.bins.length).toBeGreaterThanOrEqual(2);

    const lastBin = profile.bins[profile.bins.length - 1]!;
    const dateBinFilter = buildFilterFromProfileBin(lastBin);
    expect(dateBinFilter.type).toBe('date');
    expect(dateBinFilter.operator).toBe('between');
    const filtered = processTableRows(rows, columns, '', new Map([['hiredAt', dateBinFilter]]), []).processedRows;
    expect(filtered.some((r) => r.id === '5')).toBe(true);
  });

  it('supports derived fields and labels loaded-only remote profiles explicitly', () => {
    const derivedCol: TableColumn = {
      key: 'doubleAmount',
      label: 'Double Amount',
      valueGetter: (row) => (typeof row.amount === 'number' ? row.amount * 2 : null),
    };
    const localProfile = computeTableColumnProfile({
      column: derivedCol,
      rows,
      messages: defaultTableMessages,
      isDerivedColumn: true,
    });
    expect(localProfile.isDerived).toBe(true);
    expect(localProfile.numeric?.max).toBe(800);
    expect(localProfile.isRemoteLoadedOnly).toBe(false);

    const remoteProfile = computeTableColumnProfile({
      column: columns[2]!,
      rows: rows.slice(0, 2),
      messages: defaultTableMessages,
      hasRemoteModel: true,
      remoteTotalRows: 500,
    });
    expect(remoteProfile.isRemoteLoadedOnly).toBe(true);
    expect(remoteProfile.totalRows).toBe(2);
    expect(remoteProfile.remoteTotalRows).toBe(500);
  });
});
