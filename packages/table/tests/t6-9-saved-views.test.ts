import { describe, expect, it } from 'vitest';
import { defaultTableMessages } from '../src/messages.js';
import {
  createNamedView,
  deleteNamedView,
  duplicateNamedView,
  overwriteNamedView,
  renameNamedView,
  resolveDefaultNamedView,
  sanitizeSavedViewColumns,
  setDefaultNamedView,
  type TableNamedView,
} from '../src/saved-views.js';
import type { TableState } from '../src/types.js';

function makeState(patch: Partial<TableState> = {}): TableState {
  return {
    columnOrder: ['id', 'region', 'revenue'],
    columnWidths: { id: 80, region: 140, revenue: 120 },
    hiddenColumns: [],
    pinnedColumns: {},
    sorts: [],
    searchQuery: '',
    columnFilters: {},
    filterExpression: null,
    groupBy: undefined,
    collapsedGroups: [],
    expandedGroups: [],
    expandedDetailKeys: [],
    pinnedRowKeys: [],
    selectedRowKeys: [],
    focusedRowKey: null,
    activeCell: null,
    cellRanges: [],
    pivot: null,
    page: 0,
    pageSize: 50,
    ...patch,
  };
}

describe('T6.9 saved view management helpers', () => {
  it('supports create, overwrite, rename with conflict check, duplicate, default, and delete', () => {
    let views: TableNamedView[] = createNamedView([], 'North', makeState({ searchQuery: 'north' }), defaultTableMessages);
    views = createNamedView(views, 'South', makeState({ searchQuery: 'south' }), defaultTableMessages);

    expect(() => createNamedView(views, 'North', makeState(), defaultTableMessages)).toThrow(
      defaultTableMessages.duplicateViewName
    );

    views = setDefaultNamedView(views, 'North', defaultTableMessages);
    expect(resolveDefaultNamedView(views)?.name).toBe('North');

    // Overwrite preserves default marker while updating state snapshot
    views = overwriteNamedView(views, 'North', makeState({ searchQuery: 'north-v2' }), defaultTableMessages);
    expect(views.find((v) => v.name === 'North')).toMatchObject({
      isDefault: true,
      state: { searchQuery: 'north-v2' },
    });

    // Duplicate creates non-default copy with auto naming and rejects conflicting names
    expect(() => duplicateNamedView(views, 'North', 'South', defaultTableMessages)).toThrow(
      defaultTableMessages.duplicateViewName
    );
    const dup1 = duplicateNamedView(views, 'North', 'North', defaultTableMessages);
    expect(dup1.createdName).toBe('North (Copy)');
    expect(dup1.entries.find((v) => v.name === 'North (Copy)')?.isDefault).toBeUndefined();

    const dup2 = duplicateNamedView(dup1.entries, 'North', '', defaultTableMessages);
    expect(dup2.createdName).toBe('North (Copy 2)');

    // Rename enforces uniqueness
    expect(() => renameNamedView(dup2.entries, 'South', 'North', defaultTableMessages)).toThrow(
      defaultTableMessages.duplicateViewName
    );
    const renamed = renameNamedView(dup2.entries, 'South', 'West', defaultTableMessages);
    expect(renamed.some((v) => v.name === 'West')).toBe(true);

    // Delete picks next adjacent view or previous neighbor
    const delMiddle = deleteNamedView(renamed, 'West', defaultTableMessages);
    expect(delMiddle.nextSelectedName).toBe('North (Copy)');
    const delLast = deleteNamedView(delMiddle.entries, 'North (Copy 2)', defaultTableMessages);
    expect(delLast.nextSelectedName).toBe('North (Copy)');
  });

  it('prunes removed columns from presentation, sort, filter, and groupBy state safely', () => {
    const stale = makeState({
      columnOrder: ['id', 'removedCol', 'revenue'],
      hiddenColumns: ['removedCol', 'region'],
      columnWidths: { removedCol: 200, revenue: 150 },
      pinnedColumns: { removedCol: 'left', revenue: 'right' },
      sorts: [
        { key: 'removedCol', direction: 'asc' },
        { key: 'revenue', direction: 'desc' },
      ],
      columnFilters: {
        removedCol: { type: 'text', operator: 'contains', value: 'x' },
        region: { type: 'text', operator: 'eq', value: 'North' },
      },
      groupBy: ['removedCol', 'region'],
    });

    const sanitized = sanitizeSavedViewColumns(stale, new Set(['id', 'region', 'revenue']));
    expect(sanitized.removedFields).toEqual(['removedCol']);
    expect(sanitized.state.columnOrder).toEqual(['id', 'revenue']);
    expect(sanitized.state.hiddenColumns).toEqual(['region']);
    expect(sanitized.state.columnWidths).toEqual({ revenue: 150 });
    expect(sanitized.state.pinnedColumns).toEqual({ revenue: 'right' });
    expect(sanitized.state.sorts).toEqual([{ key: 'revenue', direction: 'desc' }]);
    expect(Object.keys(sanitized.state.columnFilters)).toEqual(['region']);
    expect(sanitized.state.groupBy).toEqual(['region']);
  });
});
