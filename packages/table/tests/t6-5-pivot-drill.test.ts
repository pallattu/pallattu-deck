import { describe, expect, it } from 'vitest';
import { defaultTableMessages } from '../src/messages.js';
import {
  buildPivotDrillRequest,
  isPivotDrillableColumnKey,
  resolveLocalPivotDrillDown,
} from '../src/pivot-drill.js';
import { computeTablePivot, PIVOT_SUBTOTAL_FIELD } from '../src/pivot-engine.js';
import { processTableRows } from '../src/row-model.js';
import type { TableColumn, TableColumnFilter, TableOptions, TableRow } from '../src/types.js';

const columns: TableColumn[] = [
  { key: 'id', label: 'ID' },
  { key: 'region', label: 'Region' },
  { key: 'team', label: 'Team' },
  { key: 'quarter', label: 'Quarter' },
  { key: 'revenue', label: 'Revenue', editor: 'number' },
];

const sourceRows: TableRow[] = [
  { id: '1', region: 'NA', team: 'Enterprise', quarter: 'Q1', revenue: 120 },
  { id: '2', region: 'NA', team: 'Enterprise', quarter: 'Q1', revenue: 80 },
  { id: '3', region: 'NA', team: 'SMB', quarter: 'Q2', revenue: 50 },
  { id: '4', region: 'EMEA', team: 'Enterprise', quarter: 'Q1', revenue: 200 },
  { id: '5', region: 'EMEA', team: 'Internal', quarter: 'Q2', revenue: 999 },
];

describe('T6.5 pivot drill-down resolution', () => {
  it('resolves measure, subtotal, and grand-total contributing records reproducing aggregates with filters and exclusions', () => {
    const colFilters = new Map<string, TableColumnFilter>([
      ['team', { type: 'text', operator: 'notEquals', value: 'Internal' }],
    ]);
    const processed = processTableRows(sourceRows, columns, '', colFilters, [], null);
    const pivotCfg = {
      enabled: true,
      rowFields: ['region', 'team'],
      columnFields: ['quarter'],
      values: [{ field: 'revenue', aggFunc: 'sum' as const }],
      showRowTotals: true,
      showGrandTotals: true,
    };

    const pivotResult = computeTablePivot(processed.processedRows, columns, pivotCfg, [], defaultTableMessages, 'en-US');
    const q1Col = pivotResult.columns.find((c) => c.group === 'Q1')!;
    const rowTotalCol = pivotResult.columns.find((c) => c.key.startsWith('__ptPivotRowTotal'))!;
    expect(isPivotDrillableColumnKey(pivotResult, 'region')).toBe(false);
    expect(isPivotDrillableColumnKey(pivotResult, q1Col.key)).toBe(true);
    expect(isPivotDrillableColumnKey(pivotResult, rowTotalCol.key)).toBe(true);

    const options: TableOptions = { rows: sourceRows, columns, rowKey: 'id' };

    // 1. Leaf measure cell: NA / Enterprise / Q1 -> rows 1 (120) + 2 (80) = 200
    const leafRow = pivotResult.rows.find((r) => r.region === 'NA' && r.team === 'Enterprise')!;
    const leafReq = buildPivotDrillRequest({
      pivotResult,
      rowKey: String(leafRow.__ptPivotKey),
      columnKey: q1Col.key,
      searchQuery: '',
      columnFilters: colFilters,
      filterExpression: null,
      excludedRowKeys: [],
    })!;
    expect(leafReq.kind).toBe('measure');
    expect(leafReq.rowDimensions.map((d) => `${d.field}=${String(d.value)}`)).toEqual([
      'region=NA',
      'team=Enterprise',
    ]);
    expect(leafReq.columnDimensions.map((d) => `${d.field}=${String(d.value)}`)).toEqual(['quarter=Q1']);
    const leafRes = resolveLocalPivotDrillDown({ pivotResult, request: leafReq, sourceColumns: columns, options })!;
    expect(leafRes.rows.map((r) => r.id)).toEqual(['1', '2']);
    expect(leafRes.recomputedAggregate).toBe(200);
    expect(leafRes.recomputedAggregate).toBe(leafReq.aggregateValue);

    // 2. Subtotal cell: NA (Subtotal) / Row Total -> rows 1 + 2 + 3 = 250
    const subRow = pivotResult.rows.find((r) => Boolean(r[PIVOT_SUBTOTAL_FIELD]) && String(r.region).startsWith('NA'))!;
    const subReq = buildPivotDrillRequest({
      pivotResult,
      rowKey: String(subRow.__ptPivotKey),
      columnKey: rowTotalCol.key,
      searchQuery: '',
      columnFilters: colFilters,
      filterExpression: null,
      excludedRowKeys: [],
    })!;
    expect(subReq.kind).toBe('subtotal');
    const subRes = resolveLocalPivotDrillDown({ pivotResult, request: subReq, sourceColumns: columns, options })!;
    expect(subRes.rows.map((r) => r.id)).toEqual(['1', '2', '3']);
    expect(subRes.recomputedAggregate).toBe(250);
    expect(subRes.recomputedAggregate).toBe(subReq.aggregateValue);

    // 3. Grand total with explicit excluded rowKey preserves exclusion in drill records and recomputed aggregate
    const gtReq = buildPivotDrillRequest({
      pivotResult,
      rowKey: null,
      columnKey: rowTotalCol.key,
      searchQuery: '',
      columnFilters: colFilters,
      filterExpression: null,
      excludedRowKeys: ['4'],
    })!;
    expect(gtReq.kind).toBe('grand-total');
    const gtRes = resolveLocalPivotDrillDown({ pivotResult, request: gtReq, sourceColumns: columns, options })!;
    expect(gtRes.rows.map((r) => r.id)).toEqual(['1', '2', '3']);
    expect(gtRes.recomputedAggregate).toBe(250);
  });
});
