import { describe, expect, it } from 'vitest';
import {
  pickNextApplicableReplaceItem,
  previewTableReplace,
  replaceTextInCell,
} from '../src/find-replace.js';
import { defaultTableMessages } from '../src/messages.js';
import type { DisplayRow } from '../src/row-model.js';
import type { TableColumn, TableOptions, TableRow } from '../src/types.js';

describe('T6.6 scoped find and replace', () => {
  const columns: TableColumn[] = [
    { key: 'id', label: 'ID', editable: true },
    { key: 'name', label: 'Name', editable: true },
    { key: 'region', label: 'Region', editable: false },
    {
      key: 'score',
      label: 'Score',
      editable: true,
      editor: 'number',
      validate: (value) => (typeof value === 'number' && value < 0 ? 'Score must be non-negative' : null),
    },
    {
      key: 'tier',
      label: 'Tier',
      editable: true,
      editor: 'select',
      editorOptions: ['Gold', 'Silver', 'Bronze'],
    },
  ];

  const rows: TableRow[] = [
    { id: 'R1', name: 'Alpha alpha', region: 'Alpha-East', score: 100, tier: 'Gold' },
    { id: 'R2', name: 'ALPHA', region: 'North', score: 100, tier: 'Silver' },
    { id: 'R3', name: 'Beta $core', region: 'South', score: 150, tier: 'Bronze' },
  ];

  const tableOptions: TableOptions = {
    rows,
    columns,
    rowKey: 'id',
    editable: true,
  };

  const displayRows: DisplayRow[] = rows.map((row, dataIndex) => ({
    kind: 'data',
    row,
    dataIndex,
  }));

  it('performs literal case-sensitive and whole-cell text matching', () => {
    expect(replaceTextInCell('Alpha alpha', 'alpha', 'Omega', false, false)).toEqual({
      matched: true,
      nextText: 'Omega Omega',
    });
    expect(replaceTextInCell('Alpha alpha', 'alpha', 'Omega', true, false)).toEqual({
      matched: true,
      nextText: 'Alpha Omega',
    });
    expect(replaceTextInCell('Alpha alpha', 'Alpha', 'Omega', true, true)).toEqual({
      matched: false,
      nextText: 'Alpha alpha',
    });
    expect(replaceTextInCell('ALPHA', 'alpha', 'Omega', false, true)).toEqual({
      matched: true,
      nextText: 'Omega',
    });
    expect(replaceTextInCell('Beta $core', '$core', '$10', true, false)).toEqual({
      matched: true,
      nextText: 'Beta $10',
    });
  });

  it('previews filtered results, skips protected cells, and validates typed/custom constraints', () => {
    const preview = previewTableReplace({
      replaceOptions: {
        find: 'alpha',
        replaceWith: 'Prime',
        scope: 'filtered',
        matchCase: false,
        wholeCell: false,
      },
      processedRows: rows,
      displayRows,
      visibleCols: columns,
      tableOptions,
      messages: defaultTableMessages,
    });

    // R1.name (applicable), R1.region (protected read-only), R2.name (applicable)
    expect(preview.totalMatches).toBe(3);
    expect(preview.applicableCount).toBe(2);
    expect(preview.skippedProtectedCount).toBe(1);
    expect(preview.skippedInvalidCount).toBe(0);
    expect(preview.items.find((i) => i.columnKey === 'region')?.skipReason).toBe('protected');
    expect(preview.changes).toHaveLength(2);
    expect(preview.changes[0]).toMatchObject({ rowKey: 'R1', columnKey: 'name', nextValue: 'Prime Prime' });
  });

  it('skips rowKey column as protected and flags invalid numeric or select replacements', () => {
    const idPreview = previewTableReplace({
      replaceOptions: { find: 'R', replaceWith: 'X', scope: 'column', columnKey: 'id' },
      processedRows: rows,
      displayRows,
      visibleCols: columns,
      tableOptions,
      messages: defaultTableMessages,
    });
    expect(idPreview.applicableCount).toBe(0);
    expect(idPreview.skippedProtectedCount).toBe(3);

    const invalidNumPreview = previewTableReplace({
      replaceOptions: { find: '100', replaceWith: 'NaNText', scope: 'column', columnKey: 'score' },
      processedRows: rows,
      displayRows,
      visibleCols: columns,
      tableOptions,
      messages: defaultTableMessages,
    });
    expect(invalidNumPreview.applicableCount).toBe(0);
    expect(invalidNumPreview.skippedInvalidCount).toBe(2);
    expect(invalidNumPreview.items[0]?.skipReason).toBe('invalid');

    const negativeScorePreview = previewTableReplace({
      replaceOptions: { find: '100', replaceWith: '-5', scope: 'column', columnKey: 'score' },
      processedRows: rows,
      displayRows,
      visibleCols: columns,
      tableOptions,
      messages: defaultTableMessages,
    });
    expect(negativeScorePreview.applicableCount).toBe(0);
    expect(negativeScorePreview.skippedInvalidCount).toBe(2);
    expect(negativeScorePreview.items[0]?.error).toBe('Score must be non-negative');

    const invalidChoicePreview = previewTableReplace({
      replaceOptions: { find: 'Gold', replaceWith: 'Platinum', scope: 'column', columnKey: 'tier' },
      processedRows: rows,
      displayRows,
      visibleCols: columns,
      tableOptions,
      messages: defaultTableMessages,
    });
    expect(invalidChoicePreview.applicableCount).toBe(0);
    expect(invalidChoicePreview.skippedInvalidCount).toBe(1);
  });

  it('restricts matches cleanly to column and selection scopes and picks next applicable item', () => {
    const selectionPreview = previewTableReplace({
      replaceOptions: {
        find: 'alpha',
        replaceWith: 'Selected',
        scope: 'selection',
        matchCase: false,
      },
      processedRows: rows,
      displayRows,
      visibleCols: columns,
      tableOptions,
      messages: defaultTableMessages,
      selectedCells: [{ rowKey: 'R2', columnKey: 'name' }],
    });
    expect(selectionPreview.totalMatches).toBe(1);
    expect(selectionPreview.changes).toHaveLength(1);
    expect(selectionPreview.changes[0]).toMatchObject({ rowKey: 'R2', columnKey: 'name', nextValue: 'Selected' });

    const filteredPreview = previewTableReplace({
      replaceOptions: { find: 'alpha', replaceWith: 'Next', scope: 'filtered', matchCase: false },
      processedRows: rows,
      displayRows,
      visibleCols: columns,
      tableOptions,
      messages: defaultTableMessages,
    });
    const picked = pickNextApplicableReplaceItem(filteredPreview, { rowKey: 'R1', columnKey: 'region' });
    expect(picked?.item.rowKey).toBe('R2');
    expect(picked?.item.columnKey).toBe('name');
  });
});
