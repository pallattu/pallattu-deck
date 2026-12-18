import { describe, expect, it, vi } from 'vitest';
import { EditHistoryLog } from '../src/edit-history-log.js';

describe('T6.8 reviewable edit history log', () => {
  it('enforces bounded maxEntries capacity and notifies subscribers on mutations', () => {
    const snapshots: number[] = [];
    const log = new EditHistoryLog({
      maxEntries: 2,
      onChange: (entries) => snapshots.push(entries.length),
    });

    log.record({
      source: 'cell',
      status: 'committed',
      changes: [{ rowKey: 'R1', columnKey: 'name', previousValue: 'A', nextValue: 'B', row: {} }],
    });
    log.record({
      source: 'cell',
      status: 'committed',
      changes: [{ rowKey: 'R2', columnKey: 'name', previousValue: 'C', nextValue: 'D', row: {} }],
    });
    log.record({
      source: 'cell',
      status: 'committed',
      changes: [{ rowKey: 'R3', columnKey: 'name', previousValue: 'E', nextValue: 'F', row: {} }],
    });

    const entries = log.getEntries();
    expect(entries).toHaveLength(2);
    expect(entries.map((e) => e.changes[0]?.rowKey)).toEqual(['R3', 'R2']);
    expect(snapshots).toEqual([1, 2, 2]);
  });

  it('masks redacted columns and custom redactValue while keeping real inverse deltas for undo', () => {
    const log = new EditHistoryLog({
      redactColumns: ['ssn'],
      redactValue: (colKey, val) => (colKey === 'salary' && typeof val === 'number' ? '***' : val),
      redactedPlaceholder: '[Masked]',
    });

    const entryId = log.record({
      source: 'cell',
      status: 'committed',
      changes: [
        { rowKey: 'R1', columnKey: 'ssn', previousValue: '111-11-1111', nextValue: '222-22-2222', row: {} },
        { rowKey: 'R1', columnKey: 'salary', previousValue: 90000, nextValue: 110000, row: {} },
        { rowKey: 'R1', columnKey: 'title', previousValue: 'Eng', nextValue: 'Staff', row: {} },
      ],
    })!;

    const entries = log.getEntries();
    expect(entries[0]?.changes).toEqual([
      { rowKey: 'R1', columnKey: 'ssn', columnLabel: 'ssn', beforeValue: '[Masked]', afterValue: '[Masked]', redacted: true },
      { rowKey: 'R1', columnKey: 'salary', columnLabel: 'salary', beforeValue: '***', afterValue: '***', redacted: true },
      { rowKey: 'R1', columnKey: 'title', columnLabel: 'title', beforeValue: 'Eng', afterValue: 'Staff' },
    ]);

    const inverse = log.getUndoChanges(entryId);
    expect(inverse).toHaveLength(3);
    expect(inverse?.find((c) => c.columnKey === 'ssn')?.nextValue).toBe('111-11-1111');
    expect(inverse?.find((c) => c.columnKey === 'salary')?.nextValue).toBe(90000);
    expect(inverse?.find((c) => c.columnKey === 'title')?.nextValue).toBe('Eng');

    expect(log.markEntryUndone(entryId)).toBe(true);
    expect(log.getUndoChanges(entryId)).toBeNull();
    expect(log.getEntries()[0]?.status).toBe('undone');
  });

  it('tracks pending batch drafts, split saved and failed saves, and prunes deleted row keys', () => {
    const onChange = vi.fn();
    const log = new EditHistoryLog({ onChange });

    log.syncPendingDrafts([
      { rowKey: 'R1', columnKey: 'score', originalValue: 10, draftValue: 20, validationError: null, saveError: null },
      { rowKey: 'R2', columnKey: 'score', originalValue: 30, draftValue: 40, validationError: null, saveError: null },
    ]);
    expect(log.getEntries()[0]).toMatchObject({ status: 'pending-save', undoable: false });

    log.resolvePendingDraftSave({
      savedChanges: [{ rowKey: 'R1', columnKey: 'score', previousValue: 10, nextValue: 20, row: {} }],
      failedDrafts: [
        {
          draft: { rowKey: 'R2', columnKey: 'score', originalValue: 30, draftValue: 40, validationError: null, saveError: 'Locked' },
          error: 'Locked by another user',
        },
      ],
      remainingDrafts: [
        { rowKey: 'R2', columnKey: 'score', originalValue: 30, draftValue: 40, validationError: null, saveError: 'Locked' },
      ],
    });

    const entries = log.getEntries();
    expect(entries.map((e) => e.status)).toEqual(['pending-save', 'failed', 'committed']);
    expect(entries.find((e) => e.status === 'failed')?.error).toBe('Locked by another user');
    expect(entries.find((e) => e.status === 'committed')?.undoable).toBe(true);

    log.pruneRowKeys(new Set(['R2']));
    expect(log.getEntries().every((e) => e.changes.every((c) => c.rowKey === 'R1'))).toBe(true);
  });
});
