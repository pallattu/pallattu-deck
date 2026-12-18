import { describe, expect, it } from 'vitest';
import {
  buildFillPreview,
  buildFillRangePreview,
  buildPastePreview,
  extractApplicableBulkChanges,
  shouldOpenBulkPreview,
  updateBulkPreviewItemValue,
} from '../src/bulk-preview.js';
import type { DisplayRow } from '../src/row-model.js';
import type { TableColumn, TableOptions, TableRow } from '../src/types.js';

const columns: TableColumn[] = [
  { key: 'id', label: 'ID' },
  { key: 'owner', label: 'Owner', editable: true },
  {
    key: 'amount',
    label: 'Amount',
    editor: 'number',
    editable: true,
    validate: (val) => (typeof val === 'number' && val < 0 ? 'Amount must be non-negative' : null),
  },
  { key: 'locked', label: 'Locked', editable: false },
];

function makeFixture(editMode: 'immediate' | 'batch' = 'immediate') {
  const rows: TableRow[] = [
    { id: 'R1', owner: 'Alice', amount: 100, locked: 'SYS-1' },
    { id: 'R2', owner: 'Bob', amount: 200, locked: 'SYS-2' },
    { id: 'R3', owner: 'Cara', amount: 300, locked: 'SYS-3' },
  ];
  const options: TableOptions = {
    rows,
    columns,
    rowKey: 'id',
    editable: true,
    editMode,
    bulkEditPreview: true,
  };
  const displayRows: DisplayRow[] = rows.map((row, dataIndex) => ({
    kind: 'data',
    row,
    dataIndex,
    pageIndex: dataIndex,
  }));
  const findDataRowByKey = (rk: string) => {
    const index = rows.findIndex((r) => r.id === rk);
    return index === -1 ? null : { row: rows[index]!, index };
  };
  return { rows, options, displayRows, findDataRowByKey };
}

describe('T6.1 bulk change preview and validation', () => {
  it('captures affected records, old/proposed values, skipped read-only cells, and validation errors for paste', () => {
    const { options, displayRows } = makeFixture();
    const preview = buildPastePreview({
      text: 'Alex\t150\tOVERRIDE-1\nBea\t-25\tOVERRIDE-2\nCora\t450\tOVERRIDE-3',
      activeCell: { rowKey: 'R1', columnKey: 'owner' },
      visibleCols: columns,
      displayRows,
      options,
    });

    expect(preview.kind).toBe('paste');
    expect(preview.affectedRowKeys).toEqual(['R1', 'R2', 'R3']);
    expect(preview.validCount).toBe(5);
    expect(preview.invalidCount).toBe(1);
    expect(preview.skippedReadOnlyCount).toBe(3);
    expect(preview.validRowKeys).toEqual(['R1', 'R3']);
    expect(preview.invalidRowKeys).toEqual(['R2']);

    const bad = preview.items.find((i) => i.rowKey === 'R2' && i.columnKey === 'amount')!;
    expect(bad.oldValue).toBe(200);
    expect(bad.proposedValue).toBe(-25);
    expect(bad.error).toBe('Amount must be non-negative');

    const skipped = preview.items.find((i) => i.rowKey === 'R1' && i.columnKey === 'locked')!;
    expect(skipped.status).toBe('skipped-readonly');
    expect(skipped.oldValue).toBe('SYS-1');

    // Extracting valid-rows-only excludes R2 completely (including R2's owner edit) and skips read-only columns
    const applicable = extractApplicableBulkChanges(preview, 'valid-rows-only');
    expect(applicable.map((c) => `${c.rowKey}.${c.columnKey}=${String(c.nextValue)}`)).toEqual([
      'R1.owner=Alex',
      'R1.amount=150',
      'R3.owner=Cora',
      'R3.amount=450',
    ]);
  });

  it('supports inline error correction and batch-mode validation without writing rows early', () => {
    const { rows, options, displayRows } = makeFixture('batch');
    const preview = buildPastePreview({
      text: 'Zoe\tnot-a-number\nMia\t500',
      activeCell: { rowKey: 'R1', columnKey: 'owner' },
      visibleCols: columns,
      displayRows,
      options,
    });

    expect(preview.invalidCount).toBe(1);
    expect(preview.validRowKeys).toEqual(['R2']);
    expect(preview.invalidRowKeys).toEqual(['R1']);
    expect(rows[0]!.owner).toBe('Alice');
    expect(rows[1]!.amount).toBe(200);

    const invalidItem = preview.items.find((i) => i.status === 'invalid')!;
    const fixed = updateBulkPreviewItemValue(preview, invalidItem.id, '275', columns, options);
    expect(fixed.invalidCount).toBe(0);
    expect(fixed.validRowKeys).toEqual(['R1', 'R2']);
    expect(fixed.invalidRowKeys).toEqual([]);
    const applied = extractApplicableBulkChanges(fixed, 'valid-rows-only');
    expect(applied).toHaveLength(4);
  });

  it('evaluates fill-down, fill-range, and bulkEditPreview thresholds accurately', () => {
    const { options, displayRows, findDataRowByKey, rows } = makeFixture();
    rows[0]!.amount = -10;
    const fillPreview = buildFillPreview({
      ranges: [
        {
          start: { rowKey: 'R1', columnKey: 'amount' },
          end: { rowKey: 'R3', columnKey: 'locked' },
        },
      ],
      direction: 'down',
      visibleCols: columns,
      displayRows,
      columns,
      options,
      findDataRowByKey,
    });
    expect(fillPreview.invalidCount).toBe(2);
    expect(fillPreview.skippedReadOnlyCount).toBe(2);
    expect(extractApplicableBulkChanges(fillPreview, 'valid-rows-only')).toEqual([]);

    rows[0]!.amount = 10;
    rows[1]!.amount = 20;
    const rangePreview = buildFillRangePreview({
      sourceRange: {
        start: { rowKey: 'R1', columnKey: 'amount' },
        end: { rowKey: 'R2', columnKey: 'amount' },
      },
      targetRange: {
        start: { rowKey: 'R1', columnKey: 'amount' },
        end: { rowKey: 'R3', columnKey: 'amount' },
      },
      visibleCols: columns,
      displayRows,
      options,
      findDataRowByKey,
    });
    expect(rangePreview.items).toHaveLength(1);
    expect(rangePreview.items[0]!.proposedValue).toBe(30);
    expect(shouldOpenBulkPreview(rangePreview, true)).toBe(false);
    expect(shouldOpenBulkPreview(rangePreview, { enabled: true, minCells: 1 })).toBe(true);
    expect(shouldOpenBulkPreview(fillPreview, true)).toBe(true);
  });
});
