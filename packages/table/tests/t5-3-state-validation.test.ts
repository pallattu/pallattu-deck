import { describe, expect, it } from 'vitest';
import { createMemoryTableSyncHub, createTableStateSync, type TableStateSyncTarget } from '../src/state-sync.js';
import { normalizeRestoredTableState, validateTableState } from '../src/state-validation.js';
import type { TableState } from '../src/types.js';

describe('T5.3: Validate restored state consistently', () => {
  const baseColumnKeys = ['id', 'region', 'revenue'];

  it('distinguishes full restore from partial patch for versions and omitted fields', () => {
    // Missing version fails in restore mode, passes in patch mode
    const patchOnly = validateTableState({ searchQuery: 'north' }, { mode: 'patch', baseColumnKeys });
    expect(patchOnly.valid).toBe(true);

    const missingVerRestore = validateTableState(
      { sorts: [], searchQuery: 'north' },
      { mode: 'restore', baseColumnKeys }
    );
    expect(missingVerRestore.valid).toBe(false);
    expect(missingVerRestore.issues[0]?.code).toBe('MISSING_VERSION');

    // Unsupported version fails in both modes
    for (const version of [0, 2, '1']) {
      expect(
        validateTableState({ version }, { mode: 'restore', baseColumnKeys }).valid
      ).toBe(false);
      expect(
        validateTableState({ version }, { mode: 'patch', baseColumnKeys }).valid
      ).toBe(false);
    }

    // Old v1 snapshot omitting newer optional fields passes restore and normalizes defaults
    const legacyV1Snapshot = {
      version: 1,
      sorts: [{ key: 'revenue', direction: 'desc' }],
      searchQuery: 'emea',
      columnFilters: { region: 'North' },
      columnOrder: ['id', 'region', 'revenue'],
      columnWidths: { revenue: 160 },
      hiddenColumns: [],
      pinnedColumns: { id: 'left' },
      selectedRowKeys: ['R-1'],
      focusedRowKey: null,
      collapsedGroups: [],
    };
    const legacyCheck = validateTableState(legacyV1Snapshot, { mode: 'restore', baseColumnKeys });
    expect(legacyCheck.valid).toBe(true);

    const normalized = normalizeRestoredTableState(legacyV1Snapshot as TableState);
    expect(normalized.groupBy).toEqual([]);
    expect(normalized.pivot).toBeNull();
    expect(normalized.filterExpression).toBeNull();
    expect(normalized.calculatedColumns).toEqual([]);
    expect(normalized.selectionMode).toBe('explicit');
  });

  it('rejects bad column widths, malformed nested filters, and unknown field references in both modes', () => {
    for (const mode of ['restore', 'patch'] as const) {
      // Negative / zero / NaN widths
      for (const badWidth of [0, -12, Number.NaN, Number.POSITIVE_INFINITY, '120']) {
        const res = validateTableState(
          { version: 1, columnWidths: { revenue: badWidth } },
          { mode, baseColumnKeys }
        );
        expect(res.valid).toBe(false);
        expect(res.issues[0]?.code).toBe('INVALID_WIDTH');
      }

      // Unknown nested filter field
      const nestedRes = validateTableState(
        {
          version: 1,
          filterExpression: {
            join: 'and',
            conditions: [
              { field: 'region', operator: 'equals', value: 'North' },
              {
                join: 'or',
                conditions: [{ field: 'deletedField', operator: 'gt', value: 10 }],
              },
            ],
          },
        },
        { mode, baseColumnKeys }
      );
      expect(nestedRes.valid).toBe(false);
      expect(nestedRes.issues[0]?.code).toBe('UNKNOWN_FIELD');
      expect(nestedRes.issues[0]?.field).toBe('deletedField');

      // Malformed nested filter (empty conditions & wrong operand type)
      expect(
        validateTableState(
          { version: 1, filterExpression: { join: 'and', conditions: [] } },
          { mode, baseColumnKeys }
        ).valid
      ).toBe(false);
      expect(
        validateTableState(
          { version: 1, filterExpression: { field: 'revenue', operator: 'gt', value: '100' } },
          { mode, baseColumnKeys }
        ).valid
      ).toBe(false);

      // Unknown sort / group / pivot fields
      expect(
        validateTableState(
          { version: 1, sorts: [{ key: 'missingCol', direction: 'asc' }] },
          { mode, baseColumnKeys }
        ).issues[0]?.code
      ).toBe('UNKNOWN_FIELD');
      expect(
        validateTableState(
          { version: 1, groupBy: ['missingGroup'] },
          { mode, baseColumnKeys }
        ).issues[0]?.code
      ).toBe('UNKNOWN_FIELD');
      expect(
        validateTableState(
          {
            version: 1,
            pivot: { enabled: true, rowFields: ['region'], columnFields: [], values: [{ field: 'gone', aggFunc: 'sum' }] },
          },
          { mode, baseColumnKeys }
        ).issues[0]?.code
      ).toBe('UNKNOWN_FIELD');
    }

    // Calculated column defined in snapshot makes its key valid for sorts/filters in restore
    const withCalc = validateTableState(
      {
        version: 1,
        calculatedColumns: [{ key: 'doubled', formula: 'revenue * 2' }],
        sorts: [{ key: 'doubled', direction: 'desc' }],
        filterExpression: { field: 'doubled', operator: 'gt', value: 100 },
      },
      { mode: 'restore', baseColumnKeys }
    );
    expect(withCalc.valid).toBe(true);
  });

  it('rejects malformed or out-of-schema incoming sync envelopes without corrupting target state or sequence tracking', () => {
    const hub = createMemoryTableSyncHub();
    let appliedCount = 0;
    let state: TableState = {
      version: 1,
      sorts: [{ key: 'revenue', direction: 'asc' }],
      searchQuery: 'north',
      columnFilters: {},
      filterExpression: null,
      columnOrder: ['id', 'region', 'revenue'],
      columnWidths: { revenue: 120 },
      hiddenColumns: [],
      pinnedColumns: {},
      selectedRowKeys: [],
      focusedRowKey: null,
      collapsedGroups: [],
    };
    const listeners = new Set<(s: TableState) => void>();
    const target: TableStateSyncTarget = {
      getState: () => state,
      setState: (patch) => {
        state = { ...state, ...patch };
      },
      validateState: (candidate, mode = 'patch') =>
        validateTableState(candidate, { mode, baseColumnKeys }),
      subscribeState: (fn) => {
        listeners.add(fn);
        return () => listeners.delete(fn);
      },
    };

    const sync = createTableStateSync(target, {
      transport: hub,
      originId: 'receiver',
      onSyncApplied: () => {
        appliedCount += 1;
      },
    });

    // 1. Malformed negative columnWidth on seq 1
    hub.publish({
      kind: 'pallattu-table-state',
      version: 1,
      originId: 'peer',
      seq: 1,
      timestamp: 5000,
      state: { columnWidths: { revenue: -99 } },
    });
    expect(appliedCount).toBe(0);
    expect(state.columnWidths.revenue).toBe(120);

    // 2. Unknown field in sorts on seq 1 (seq was NOT consumed by the rejected message!)
    hub.publish({
      kind: 'pallattu-table-state',
      version: 1,
      originId: 'peer',
      seq: 1,
      timestamp: 5001,
      state: { sorts: [{ key: 'ghost', direction: 'desc' }] },
    });
    expect(appliedCount).toBe(0);
    expect(state.sorts).toEqual([{ key: 'revenue', direction: 'asc' }]);

    // 3. Valid patch at seq 1 succeeds cleanly
    hub.publish({
      kind: 'pallattu-table-state',
      version: 1,
      originId: 'peer',
      seq: 1,
      timestamp: 5002,
      state: { sorts: [{ key: 'revenue', direction: 'desc' }], searchQuery: 'south' },
    });
    expect(appliedCount).toBe(1);
    expect(state.searchQuery).toBe('south');
    expect(state.sorts).toEqual([{ key: 'revenue', direction: 'desc' }]);

    sync.destroy();
    hub.destroy?.();
  });
});
