import type {
  TableCellChange,
  TableDraftCellChange,
  TableEditHistoryChange,
  TableEditHistoryEntry,
  TableEditHistoryOptions,
  TableEditHistorySource,
  TableEditHistoryStatus,
} from './types.js';

interface InternalHistoryRecord {
  entry: TableEditHistoryEntry;
  rawChanges: TableCellChange[];
}

export interface EditHistoryLogConfig extends TableEditHistoryOptions {
  redactedPlaceholder?: string;
  onChange?: (entries: TableEditHistoryEntry[]) => void;
}

function invertCellChanges(changes: TableCellChange[]): TableCellChange[] {
  return [...changes].reverse().map((c) => ({
    rowKey: c.rowKey,
    columnKey: c.columnKey,
    previousValue: c.nextValue,
    nextValue: c.previousValue,
    row: c.row,
  }));
}

/**
 * Bounded in-memory reviewable edit history log. Stores redacted view snapshots
 * separately from internal inverse deltas so sensitive values remain masked in audit UIs
 * without breaking one-step batch undo. Durable audit storage belongs to the host.
 */
export class EditHistoryLog {
  private records: InternalHistoryRecord[] = [];
  private seq = 0;
  private maxEntries: number;
  private redactColumns: Set<string>;
  private redactValue?: (columnKey: string, value: unknown, rowKey: string) => unknown;
  private redactedPlaceholder: string;
  private onChange?: (entries: TableEditHistoryEntry[]) => void;

  constructor(config: EditHistoryLogConfig = {}) {
    this.maxEntries = Math.max(1, Math.floor(config.maxEntries ?? 100));
    this.redactColumns = new Set(config.redactColumns ?? []);
    this.redactValue = config.redactValue;
    this.redactedPlaceholder = config.redactedPlaceholder ?? '[Redacted]';
    this.onChange = config.onChange;
  }

  configure(config: EditHistoryLogConfig): void {
    this.maxEntries = Math.max(1, Math.floor(config.maxEntries ?? 100));
    this.redactColumns = new Set(config.redactColumns ?? []);
    this.redactValue = config.redactValue;
    if (config.redactedPlaceholder !== undefined) {
      this.redactedPlaceholder = config.redactedPlaceholder;
    }
    this.onChange = config.onChange;
    this.trimOverflow();
  }

  private trimOverflow(): void {
    if (this.records.length > this.maxEntries) {
      this.records = this.records.slice(this.records.length - this.maxEntries);
    }
  }

  private emit(): void {
    this.onChange?.(this.getEntries());
  }

  private toDisplayChange(
    rowKey: string,
    columnKey: string,
    columnLabel: string,
    beforeValue: unknown,
    afterValue: unknown
  ): TableEditHistoryChange {
    if (this.redactColumns.has(columnKey)) {
      return {
        rowKey,
        columnKey,
        columnLabel,
        beforeValue: this.redactedPlaceholder,
        afterValue: this.redactedPlaceholder,
        redacted: true,
      };
    }
    if (typeof this.redactValue === 'function') {
      const maskedBefore = this.redactValue(columnKey, beforeValue, rowKey);
      const maskedAfter = this.redactValue(columnKey, afterValue, rowKey);
      const redacted =
        !Object.is(maskedBefore, beforeValue) || !Object.is(maskedAfter, afterValue);
      return {
        rowKey,
        columnKey,
        columnLabel,
        beforeValue: maskedBefore,
        afterValue: maskedAfter,
        ...(redacted ? { redacted: true } : {}),
      };
    }
    return {
      rowKey,
      columnKey,
      columnLabel,
      beforeValue,
      afterValue,
    };
  }

  record(params: {
    source: TableEditHistorySource;
    status: TableEditHistoryStatus;
    changes: TableCellChange[];
    columnLabels?: ReadonlyMap<string, string>;
    error?: string;
    undoable?: boolean;
  }): string | null {
    if (params.changes.length === 0) return null;
    const id = `eh-${++this.seq}`;
    const displayChanges = params.changes.map((c) =>
      this.toDisplayChange(
        c.rowKey,
        c.columnKey,
        params.columnLabels?.get(c.columnKey) ?? c.columnKey,
        c.previousValue,
        c.nextValue
      )
    );
    const entry: TableEditHistoryEntry = {
      id,
      timestamp: Date.now(),
      source: params.source,
      status: params.status,
      ...(params.error ? { error: params.error } : {}),
      changes: displayChanges,
      undoable: params.undoable ?? params.status === 'committed',
    };
    this.records.push({
      entry,
      rawChanges: params.changes.map((c) => ({ ...c })),
    });
    this.trimOverflow();
    this.emit();
    return id;
  }

  syncPendingDrafts(
    drafts: TableDraftCellChange[],
    columnLabels?: ReadonlyMap<string, string>
  ): void {
    const existingIdx = this.records.findIndex((r) => r.entry.status === 'pending-save');
    if (drafts.length === 0) {
      if (existingIdx >= 0) {
        this.records.splice(existingIdx, 1);
        this.emit();
      }
      return;
    }

    const displayChanges = drafts.map((d) =>
      this.toDisplayChange(
        d.rowKey,
        d.columnKey,
        columnLabels?.get(d.columnKey) ?? d.columnKey,
        d.originalValue,
        d.draftValue
      )
    );
    const rawChanges: TableCellChange[] = drafts.map((d) => ({
      rowKey: d.rowKey,
      columnKey: d.columnKey,
      previousValue: d.originalValue,
      nextValue: d.draftValue,
      row: {},
    }));
    const firstError = drafts.find((d) => d.saveError || d.validationError);
    const errorMsg = firstError?.saveError ?? firstError?.validationError ?? undefined;

    if (existingIdx >= 0) {
      const existing = this.records[existingIdx]!;
      existing.entry = {
        ...existing.entry,
        timestamp: Date.now(),
        ...(errorMsg ? { error: errorMsg } : {}),
        changes: displayChanges,
        undoable: false,
      };
      existing.rawChanges = rawChanges;
    } else {
      this.records.push({
        entry: {
          id: `eh-${++this.seq}`,
          timestamp: Date.now(),
          source: 'batch-save',
          status: 'pending-save',
          ...(errorMsg ? { error: errorMsg } : {}),
          changes: displayChanges,
          undoable: false,
        },
        rawChanges,
      });
      this.trimOverflow();
    }
    this.emit();
  }

  resolvePendingDraftSave(params: {
    savedChanges: TableCellChange[];
    failedDrafts: Array<{ draft: TableDraftCellChange; error: string }>;
    remainingDrafts: TableDraftCellChange[];
    columnLabels?: ReadonlyMap<string, string>;
  }): void {
    const existingIdx = this.records.findIndex((r) => r.entry.status === 'pending-save');
    if (existingIdx >= 0) {
      this.records.splice(existingIdx, 1);
    }

    if (params.savedChanges.length > 0) {
      this.records.push({
        entry: {
          id: `eh-${++this.seq}`,
          timestamp: Date.now(),
          source: 'batch-save',
          status: 'committed',
          changes: params.savedChanges.map((c) =>
            this.toDisplayChange(
              c.rowKey,
              c.columnKey,
              params.columnLabels?.get(c.columnKey) ?? c.columnKey,
              c.previousValue,
              c.nextValue
            )
          ),
          undoable: true,
        },
        rawChanges: params.savedChanges.map((c) => ({ ...c })),
      });
    }

    if (params.failedDrafts.length > 0) {
      const errorText = params.failedDrafts.map((f) => f.error).find(Boolean) ?? 'Save failed';
      this.records.push({
        entry: {
          id: `eh-${++this.seq}`,
          timestamp: Date.now(),
          source: 'batch-save',
          status: 'failed',
          error: errorText,
          changes: params.failedDrafts.map(({ draft }) =>
            this.toDisplayChange(
              draft.rowKey,
              draft.columnKey,
              params.columnLabels?.get(draft.columnKey) ?? draft.columnKey,
              draft.originalValue,
              draft.draftValue
            )
          ),
          undoable: false,
        },
        rawChanges: [],
      });
    }

    if (params.remainingDrafts.length > 0) {
      this.records.push({
        entry: {
          id: `eh-${++this.seq}`,
          timestamp: Date.now(),
          source: 'batch-save',
          status: 'pending-save',
          changes: params.remainingDrafts.map((d) =>
            this.toDisplayChange(
              d.rowKey,
              d.columnKey,
              params.columnLabels?.get(d.columnKey) ?? d.columnKey,
              d.originalValue,
              d.draftValue
            )
          ),
          undoable: false,
        },
        rawChanges: params.remainingDrafts.map((d) => ({
          rowKey: d.rowKey,
          columnKey: d.columnKey,
          previousValue: d.originalValue,
          nextValue: d.draftValue,
          row: {},
        })),
      });
    }

    this.trimOverflow();
    this.emit();
  }

  getUndoChanges(entryId: string): TableCellChange[] | null {
    const rec = this.records.find((r) => r.entry.id === entryId);
    if (!rec || rec.entry.status !== 'committed' || !rec.entry.undoable || rec.rawChanges.length === 0) {
      return null;
    }
    return invertCellChanges(rec.rawChanges);
  }

  markEntryUndone(entryId: string): boolean {
    const rec = this.records.find((r) => r.entry.id === entryId);
    if (!rec || rec.entry.status !== 'committed') return false;
    rec.entry = {
      ...rec.entry,
      status: 'undone',
      undoable: false,
    };
    this.emit();
    return true;
  }

  markLatestCommittedUndone(): boolean {
    for (let i = this.records.length - 1; i >= 0; i--) {
      const rec = this.records[i]!;
      if (rec.entry.status === 'committed' && rec.entry.undoable) {
        rec.entry = {
          ...rec.entry,
          status: 'undone',
          undoable: false,
        };
        this.emit();
        return true;
      }
    }
    return false;
  }

  getEntries(): TableEditHistoryEntry[] {
    return [...this.records]
      .reverse()
      .map((rec) => ({
        ...rec.entry,
        changes: rec.entry.changes.map((c) => ({ ...c })),
      }));
  }

  pruneRowKeys(removedKeys: ReadonlySet<string>): void {
    if (removedKeys.size === 0) return;
    let changed = false;
    const next: InternalHistoryRecord[] = [];
    for (const rec of this.records) {
      const filteredDisplay = rec.entry.changes.filter((c) => !removedKeys.has(c.rowKey));
      const filteredRaw = rec.rawChanges.filter((c) => !removedKeys.has(c.rowKey));
      if (filteredDisplay.length !== rec.entry.changes.length) {
        changed = true;
      }
      if (filteredDisplay.length > 0) {
        next.push({
          entry: { ...rec.entry, changes: filteredDisplay },
          rawChanges: filteredRaw,
        });
      }
    }
    if (changed) {
      this.records = next;
      this.emit();
    }
  }

  clear(): void {
    if (this.records.length === 0) return;
    this.records = [];
    this.emit();
  }
}
