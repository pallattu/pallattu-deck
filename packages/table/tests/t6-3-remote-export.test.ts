import { describe, expect, it } from 'vitest';
import {
  buildRemoteExportRequestPayload,
  formatRemoteExportScopeSummary,
} from '../src/remote-export.js';
import { defaultTableMessages } from '../src/messages.js';
import type { TableColumn, TableSelectionDescriptor } from '../src/types.js';

describe('T6.3 complete remote export payload and summary', () => {
  it('captures query, visible column order, sort, grouping, pivot, allMatching selection, and exclusions without credentials', () => {
    const visibleColumns: TableColumn[] = [
      { key: 'region', label: 'Sales Region' },
      { key: 'revenue', label: 'Revenue USD' },
      { key: 'owner', label: 'Account Owner' },
    ];
    const filters = new Map([
      ['region', { type: 'set' as const, values: ['NA', 'EMEA'], includeBlank: false }],
    ]);
    const selection: TableSelectionDescriptor = {
      mode: 'allMatching',
      includedRowKeys: [],
      excludedRowKeys: ['R-10', 'R-204'],
      query: {
        sorts: [{ key: 'revenue', direction: 'desc' }],
        searchQuery: 'enterprise',
        columnFilters: { region: { type: 'set', values: ['NA', 'EMEA'], includeBlank: false } },
        filterExpression: { kind: 'group', logic: 'and', conditions: [{ column: 'revenue', operator: 'gte', value: 1000 }] },
        groupKeys: ['region'],
      },
      totalMatchingRows: 100_000,
      selectedCount: 99_998,
      selectedCountExact: true,
      selectionScope: 'allMatching',
    };

    const payload = buildRemoteExportRequestPayload({
      format: 'xlsx',
      scope: 'selected',
      filename: 'enterprise-export.xlsx',
      searchQuery: 'enterprise',
      columnFilters: filters,
      filterExpression: selection.query.filterExpression,
      sorts: [{ key: 'revenue', direction: 'desc' }],
      groupBy: ['region'],
      pivot: {
        enabled: true,
        rowFields: ['region'],
        columnFields: [],
        valueFields: [{ key: 'revenue', aggFunc: 'sum' }],
      },
      visibleColumns,
      selection,
      excludedRowKeys: ['R-10', 'R-204'],
      totalMatchingRows: 100_000,
    });

    expect(payload.format).toBe('xlsx');
    expect(payload.scope).toBe('selected');
    expect(payload.filename).toBe('enterprise-export.xlsx');
    expect(payload.visibleColumns).toEqual([
      { key: 'region', label: 'Sales Region' },
      { key: 'revenue', label: 'Revenue USD' },
      { key: 'owner', label: 'Account Owner' },
    ]);
    expect(payload.sorts).toEqual([{ key: 'revenue', direction: 'desc' }]);
    expect(payload.groupBy).toEqual(['region']);
    expect(payload.pivot?.enabled).toBe(true);
    expect(payload.selection.mode).toBe('allMatching');
    expect(payload.excludedRowKeys).toEqual(['R-10', 'R-204']);
    expect(payload.totalMatchingRows).toBe(100_000);

    const summary = formatRemoteExportScopeSummary(payload, defaultTableMessages, 'en-US');
    expect(summary).toContain('XLSX');
    expect(summary).toContain('Selected rows (99,998)');
    expect(summary).toContain('2 excluded');
    expect(summary).toContain('3 columns');

    // Mutating payload copies must not affect original selection/filters
    payload.excludedRowKeys.push('MUTATED');
    expect(selection.excludedRowKeys).toEqual(['R-10', 'R-204']);
  });
});
