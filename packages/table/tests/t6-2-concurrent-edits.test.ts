import { describe, expect, it } from 'vitest';
import {
  applyConflictResolutions,
  buildRecordConflicts,
  getTableRowRevision,
} from '../src/conflict-resolution.js';
import { EditHistoryStack } from '../src/edit-engine.js';
import { defaultTableMessages } from '../src/messages.js';
import { makeTableCellKey } from '../src/row-model.js';
import { commitDraftChanges, stageDraftCellChange } from '../src/table-drafts.js';
import type { TableColumn, TableDraftCellChange, TableOptions, TableRow } from '../src/types.js';

const columns: TableColumn[] = [
  { key: 'id', label: 'ID' },
  { key: 'owner', label: 'Owner', editable: true },
  { key: 'amount', label: 'Amount', editor: 'number', editable: true },
  { key: 'notes', label: 'Notes', editable: true },
  { key: 'version', label: 'Version' },
];

describe('T6.2 concurrent edit conflict resolution', () => {
  it('captures optional record revisions via string field and callback without mutating source rows', () => {
    const drafts = new Map<string, TableDraftCellChange>();
    const revisions = new Map<string, number>();
    let seq = 0;

    const row: TableRow = { id: 'R1', owner: 'Alice', amount: 100, notes: 'Initial', version: 4 };
    const fieldOpts: TableOptions = { rows: [row], columns, rowKey: 'id', rowRevision: 'version' };
    stageDraftCellChange(drafts, { row, index: 0 }, columns[1], 'R1', 'Alice 2', revisions, () => ++seq, fieldOpts);
    stageDraftCellChange(drafts, { row, index: 0 }, columns[1], 'R1', 'Alice 3', revisions, () => ++seq, fieldOpts);

    const staged = drafts.get(makeTableCellKey('R1', 'owner'))!;
    expect(staged.baseRevision).toBe(4);
    expect(staged.originalValue).toBe('Alice');
    expect(staged.draftValue).toBe('Alice 3');

    const cbOpts: TableOptions = {
      rows: [row],
      columns,
      rowKey: 'id',
      rowRevision: (r, rk) => `${rk}-rev-${String(r.version)}`,
    };
    expect(getTableRowRevision(cbOpts, row, 'R1')).toBe('R1-rev-4');
  });

  it('classifies disjoint local + remote updates and rebases local draft cleanly for retry', () => {
    const rows: TableRow[] = [
      { id: 'R1', owner: 'Alice', amount: 100, notes: 'Old notes', version: 1 },
    ];
    const options: TableOptions = { rows, columns, rowKey: 'id', rowRevision: 'version' };
    const draftChanges = new Map<string, TableDraftCellChange>();
    const draftRevisions = new Map<string, number>();
    let seq = 0;
    stageDraftCellChange(draftChanges, { row: rows[0]!, index: 0 }, columns[2], 'R1', 250, draftRevisions, () => ++seq, options);

    const conflicts = buildRecordConflicts({
      drafts: Array.from(draftChanges.values()),
      conflicts: [
        {
          rowKey: 'R1',
          latestRevision: 2,
          latestRow: { id: 'R1', owner: 'Alice', amount: 100, notes: 'Server updated note', version: 2 },
        },
      ],
      rows,
      columns,
      options,
    });

    expect(conflicts).toHaveLength(1);
    const amountField = conflicts[0]!.fields.find((f) => f.columnKey === 'amount')!;
    const notesField = conflicts[0]!.fields.find((f) => f.columnKey === 'notes')!;
    expect(amountField.kind).toBe('disjoint-local');
    expect(amountField.choice).toBe('keep-local');
    expect(notesField.kind).toBe('disjoint-remote');
    expect(notesField.latestValue).toBe('Server updated note');

    const applied = applyConflictResolutions({
      recordConflicts: conflicts,
      rows,
      draftChanges,
      draftRevisions,
      nextRevision: () => ++seq,
      options,
    });
    expect(applied.retriedRowKeys).toEqual(['R1']);
    expect(applied.nextRows[0]).toEqual({
      id: 'R1',
      owner: 'Alice',
      amount: 100,
      notes: 'Server updated note',
      version: 2,
    });
    // Original row object was not mutated when mutateRows is false
    expect(rows[0]!.version).toBe(1);
    const rebasedDraft = draftChanges.get(makeTableCellKey('R1', 'amount'))!;
    expect(rebasedDraft.baseRevision).toBe(2);
    expect(rebasedDraft.draftValue).toBe(250);
    expect(rebasedDraft.originalValue).toBe(100);
  });

  it('supports same-field choice, deleted records, and keeps host authority on save retry', async () => {
    let serverRows: TableRow[] = [
      { id: 'R1', owner: 'Alice', amount: 100, notes: 'N1', version: 1 },
      { id: 'R2', owner: 'Bob', amount: 200, notes: 'N2', version: 1 },
    ];
    let localRows: TableRow[] = serverRows.map((r) => ({ ...r }));
    const draftChanges = new Map<string, TableDraftCellChange>();
    const draftRevisions = new Map<string, number>();
    let seq = 0;
    let attempt = 0;

    let opts: TableOptions = {
      rows: localRows,
      columns,
      rowKey: 'id',
      rowRevision: 'version',
      editMode: 'batch',
      onSaveDrafts: async (submitted) => {
        attempt += 1;
        if (attempt === 1) {
          // Simulate concurrent modification of R1.owner and server deletion of R2
          return {
            conflicts: [
              {
                rowKey: 'R1',
                latestRevision: 2,
                latestRow: { id: 'R1', owner: 'Alice Remote', amount: 100, notes: 'N1', version: 2 },
                message: 'Stale revision for R1',
              },
              {
                rowKey: 'R2',
                deleted: true,
                message: 'Record R2 was deleted on server',
              },
            ],
          };
        }
        // Host still rejects recreate of R2, accepts rebased R1 when baseRevision === 2
        const r1 = submitted.find((d) => d.rowKey === 'R1');
        const r2 = submitted.find((d) => d.rowKey === 'R2');
        const acceptedRowKeys: string[] = [];
        const rejectedRows: Record<string, string> = {};
        const acceptedRevisions: Record<string, number> = {};
        if (r1 && r1.baseRevision === 2) {
          acceptedRowKeys.push('R1');
          acceptedRevisions.R1 = 3;
        }
        if (r2) {
          rejectedRows.R2 = 'Host declined recreating deleted record';
        }
        return { acceptedRowKeys, rejectedRows, acceptedRevisions };
      },
    };

    stageDraftCellChange(draftChanges, { row: localRows[0]!, index: 0 }, columns[1], 'R1', 'Alice Local', draftRevisions, () => ++seq, opts);
    stageDraftCellChange(draftChanges, { row: localRows[1]!, index: 1 }, columns[2], 'R2', 999, draftRevisions, () => ++seq, opts);

    let saving = false;
    let epoch = 0;
    const history = new EditHistoryStack();
    const res1 = await commitDraftChanges({
      allDrafts: Array.from(draftChanges.values()),
      draftChanges,
      draftRevisions,
      editHistory: history,
      messages: defaultTableMessages,
      getOptions: () => opts,
      setOptions: (next) => {
        opts = next;
        localRows = next.rows;
      },
      getColumns: () => columns,
      getDataEpoch: () => epoch,
      isDestroyed: () => false,
      isSaving: () => saving,
      setSaving: (s) => { saving = s; },
      setStatusText: () => {},
      findDataRowByKey: (rk) => {
        const idx = localRows.findIndex((r) => r.id === rk);
        return idx === -1 ? null : { row: localRows[idx]!, index: idx };
      },
      recomputeRows: () => { epoch += 0; },
      renderDraftBar: () => {},
      renderVisibleRows: () => {},
      getDraftChangesSnapshot: () => Array.from(draftChanges.values()),
    });

    expect(res1.savedRowKeys).toEqual([]);
    expect(res1.conflicts).toHaveLength(2);
    const c1 = res1.conflicts![0]!;
    const c2 = res1.conflicts![1]!;
    expect(c1.fields[0]!).toMatchObject({
      columnKey: 'owner',
      kind: 'same-field',
      originalValue: 'Alice',
      localValue: 'Alice Local',
      latestValue: 'Alice Remote',
      choice: 'accept-latest',
    });
    expect(c2.deleted).toBe(true);

    // Choose keep-local on R1 and attempt recreate on deleted R2 -> host still rejects R2!
    const resolved = applyConflictResolutions({
      recordConflicts: res1.conflicts,
      resolutions: {
        R1: { fields: { owner: 'keep-local' } },
        R2: { deletedAction: 'recreate' },
      },
      rows: localRows,
      draftChanges,
      draftRevisions,
      nextRevision: () => ++seq,
      options: opts,
    });
    opts = { ...opts, rows: resolved.nextRows };
    localRows = resolved.nextRows;

    const res2 = await commitDraftChanges({
      allDrafts: Array.from(draftChanges.values()),
      draftChanges,
      draftRevisions,
      editHistory: history,
      messages: defaultTableMessages,
      getOptions: () => opts,
      setOptions: (next) => {
        opts = next;
        localRows = next.rows;
      },
      getColumns: () => columns,
      getDataEpoch: () => epoch,
      isDestroyed: () => false,
      isSaving: () => saving,
      setSaving: (s) => { saving = s; },
      setStatusText: () => {},
      findDataRowByKey: (rk) => {
        const idx = localRows.findIndex((r) => r.id === rk);
        return idx === -1 ? null : { row: localRows[idx]!, index: idx };
      },
      recomputeRows: () => {},
      renderDraftBar: () => {},
      renderVisibleRows: () => {},
      getDraftChangesSnapshot: () => Array.from(draftChanges.values()),
    });

    expect(res2.savedRowKeys).toEqual(['R1']);
    expect(res2.rejectedRows).toEqual({ R2: 'Host declined recreating deleted record' });
    expect(localRows[0]).toMatchObject({ owner: 'Alice Local', version: 3 });

    // Now discard the deleted record cleanly
    const discardStep = applyConflictResolutions({
      recordConflicts: [c2],
      resolutions: { R2: { deletedAction: 'discard' } },
      rows: localRows,
      draftChanges,
      draftRevisions,
      nextRevision: () => ++seq,
      options: opts,
    });
    expect(discardStep.removedRowKeys).toEqual(['R2']);
    expect(discardStep.nextRows.map((r) => r.id)).toEqual(['R1']);
    expect(discardStep.hasRemainingDrafts).toBe(false);
  });
});
