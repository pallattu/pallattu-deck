import {
  applyChangesToRows,
  findIdentityMutatingRowKey,
  isRowKeyColumn,
  type EditHistoryStack,
} from './edit-engine.js';
import type { ResolvedTableMessages } from './messages.js';
import { getTableCellValue, getTableRowKey, makeTableCellKey } from './row-model.js';
import { classifyTableOperationError } from './table-editing-helpers.js';
import type {
  TableCellChange,
  TableColumn,
  TableDraftCellChange,
  TableOperationError,
  TableOptions,
  TableRow,
} from './types.js';

function setOwnStringProp(target: Record<string, string>, key: string, value: string): void {
  Object.defineProperty(target, key, {
    value,
    enumerable: true,
    configurable: true,
    writable: true,
  });
}

export function stageDraftCellChange(
  draftChanges: Map<string, TableDraftCellChange>,
  rowEntry: { row: TableRow; index: number } | null,
  col: TableColumn | undefined,
  rowKey: string,
  nextValue: unknown,
  draftRevisions?: Map<string, number>,
  nextRevision?: () => number,
  options?: TableOptions,
  messages?: ResolvedTableMessages
): boolean {
  if (!rowEntry || !col) return false;
  const cellKey = makeTableCellKey(rowKey, col.key);
  const existing = draftChanges.get(cellKey);
  const originalValue = existing ? existing.originalValue : getTableCellValue(rowEntry.row, col);
  if (nextValue === originalValue) {
    draftChanges.delete(cellKey);
    draftRevisions?.delete(cellKey);
  } else {
    let identityError: string | null = null;
    if (options) {
      const candidateRow = applyChangesToRows(
        [rowEntry.row],
        { ...options, rowKey: () => rowKey },
        [
          {
            rowKey,
            columnKey: col.key,
            previousValue: originalValue,
            nextValue,
            row: rowEntry.row,
          },
        ],
        false,
        new Map([[col.key, col]])
      )[0]!;
      if (isRowKeyColumn(options, col.key) || getTableRowKey(options, candidateRow, rowEntry.index) !== rowKey) {
        identityError =
          messages?.rowKeyEditNotSupported(rowKey) ??
          `Row key "${rowKey}" cannot be changed during editing.`;
      }
    }
    const validationRes =
      identityError ??
      (col.validate
        ? col.validate(nextValue, {
            value: nextValue,
            row: rowEntry.row,
            rowKey,
            column: col,
            rowIndex: rowEntry.index,
          })
        : null);
    const validationError =
      typeof validationRes === 'string' && validationRes.length > 0 ? validationRes : null;
    draftChanges.set(cellKey, {
      rowKey,
      columnKey: col.key,
      originalValue,
      draftValue: nextValue,
      validationError,
      saveError: null,
    });
    if (draftRevisions && nextRevision) {
      draftRevisions.set(cellKey, nextRevision());
    }
  }
  return true;
}

export async function commitDraftChanges(params: {
  allDrafts: TableDraftCellChange[];
  draftChanges: Map<string, TableDraftCellChange>;
  draftRevisions?: Map<string, number>;
  editHistory: EditHistoryStack;
  messages: ResolvedTableMessages;
  getOptions: () => TableOptions;
  setOptions: (next: TableOptions) => void;
  getColumns?: () => TableColumn[];
  getDataEpoch: () => number;
  isDestroyed: () => boolean;
  isSaving: () => boolean;
  setSaving: (saving: boolean) => void;
  beginSave?: () => number;
  getActiveSaveId?: () => number | null;
  endSave?: (saveId: number) => void;
  setStatusText: (text: string | null) => void;
  announceStatus?: (text: string | null) => void;
  findDataRowByKey: (rowKey: string) => { row: TableRow; index: number } | null;
  recomputeRows: () => void;
  renderDraftBar: () => void;
  renderVisibleRows: () => void;
  getDraftChangesSnapshot: () => TableDraftCellChange[];
  reportOperationError?: (error: TableOperationError) => void;
}): Promise<{
  savedRowKeys: string[];
  rejectedRows: Record<string, string>;
  validationErrors: number;
}> {
  const { allDrafts, draftChanges, editHistory, messages } = params;
  if (allDrafts.length === 0 || params.isSaving()) {
    return { savedRowKeys: [], rejectedRows: {}, validationErrors: 0 };
  }
  const validationErrors = allDrafts.filter((d) => d.validationError !== null).length;
  if (validationErrors > 0) {
    const errText = messages.fixValidationErrors(validationErrors);
    params.setStatusText(errText);
    params.renderDraftBar();
    params.announceStatus?.(errText);
    params.reportOperationError?.({
      operation: 'draft-save',
      reason: 'validation',
      message: errText,
      retryable: false,
      rowKeys: Array.from(new Set(allDrafts.filter((d) => d.validationError !== null).map((d) => d.rowKey))),
    });
    return { savedRowKeys: [], rejectedRows: {}, validationErrors };
  }

  const initialOpts = params.getOptions();
  const initialCols = params.getColumns ? params.getColumns() : (initialOpts.columns ?? []);
  const initialColByKey = new Map(initialCols.map((c) => [c.key, c]));
  const candidateChanges: TableCellChange[] = allDrafts.map((d) => ({
    rowKey: d.rowKey,
    columnKey: d.columnKey,
    previousValue: d.originalValue,
    nextValue: d.draftValue,
    row: params.findDataRowByKey(d.rowKey)?.row ?? {},
  }));
  const mutatedKey = findIdentityMutatingRowKey(
    initialOpts.rows,
    initialOpts,
    candidateChanges,
    initialColByKey
  );
  if (mutatedKey !== null) {
    const errMsg = messages.rowKeyEditNotSupported(mutatedKey);
    const rejectedRows: Record<string, string> = {};
    for (const draft of allDrafts) {
      const cellKey = makeTableCellKey(draft.rowKey, draft.columnKey);
      const liveDraft = draftChanges.get(cellKey);
      if (liveDraft) liveDraft.validationError = errMsg;
      setOwnStringProp(rejectedRows, draft.rowKey, errMsg);
    }
    params.setStatusText(errMsg);
    params.renderDraftBar();
    params.announceStatus?.(errMsg);
    params.renderVisibleRows();
    params.getOptions().onDraftsChange?.(params.getDraftChangesSnapshot());
    params.reportOperationError?.({
      operation: 'draft-save',
      reason: 'validation',
      message: errMsg,
      retryable: false,
      rowKeys: [mutatedKey],
    });
    return { savedRowKeys: [], rejectedRows, validationErrors: allDrafts.length };
  }

  const saveId = params.beginSave ? params.beginSave() : 1;
  params.setSaving(true);
  params.setStatusText(messages.draftSaving);
  params.renderDraftBar();

  let didRenderOutcome = false;
  const finishSaveState = () => {
    if (!params.getActiveSaveId || params.getActiveSaveId() === saveId) {
      if (params.endSave) {
        params.endSave(saveId);
      } else {
        params.setSaving(false);
      }
    }
  };

  const epoch = params.getDataEpoch();
  const isCurrentSave = () =>
    !params.isDestroyed() &&
    epoch === params.getDataEpoch() &&
    (!params.getActiveSaveId || params.getActiveSaveId() === saveId);

  const submittedRevs = new Map<string, number | undefined>();
  for (const draft of allDrafts) {
    const cellKey = makeTableCellKey(draft.rowKey, draft.columnKey);
    submittedRevs.set(cellKey, params.draftRevisions?.get(cellKey));
  }
  try {
    const currentOpts = params.getOptions();
    const result = currentOpts.onSaveDrafts ? await currentOpts.onSaveDrafts(allDrafts) : undefined;
    if (!isCurrentSave()) {
      return { savedRowKeys: [], rejectedRows: {}, validationErrors: 0 };
    }

    const rejectedMap = new Map<string, string>(Object.entries(result?.rejectedRows ?? {}));
    const allRowKeys = Array.from(new Set(allDrafts.map((d) => d.rowKey)));
    const acceptedSet = new Set<string>(
      result?.acceptedRowKeys
        ? result.acceptedRowKeys.filter((rk) => !rejectedMap.has(rk))
        : allRowKeys.filter((rk) => !rejectedMap.has(rk))
    );

    const acceptedChanges: TableCellChange[] = [];
    for (const draft of allDrafts) {
      const cellKey = makeTableCellKey(draft.rowKey, draft.columnKey);
      const liveDraft = draftChanges.get(cellKey);
      const isSameRevision = params.draftRevisions
        ? params.draftRevisions.get(cellKey) === submittedRevs.get(cellKey)
        : liveDraft?.draftValue === draft.draftValue;
      if (acceptedSet.has(draft.rowKey)) {
        const entry = params.findDataRowByKey(draft.rowKey);
        if (entry) {
          acceptedChanges.push({
            rowKey: draft.rowKey,
            columnKey: draft.columnKey,
            previousValue: draft.originalValue,
            nextValue: draft.draftValue,
            row: entry.row,
          });
        }
        if (liveDraft && !isSameRevision) {
          liveDraft.originalValue = draft.draftValue;
          liveDraft.saveError = null;
          if (Object.is(liveDraft.draftValue, liveDraft.originalValue)) {
            draftChanges.delete(cellKey);
            params.draftRevisions?.delete(cellKey);
          }
        } else if (isSameRevision) {
          draftChanges.delete(cellKey);
          params.draftRevisions?.delete(cellKey);
        }
      } else {
        const reason = rejectedMap.get(draft.rowKey) ?? messages.saveRejected;
        rejectedMap.set(draft.rowKey, reason);
        if (liveDraft && isSameRevision) {
          liveDraft.saveError = reason;
        }
      }
    }

    const rejectedRows: Record<string, string> = {};
    for (const [rk, msg] of rejectedMap.entries()) {
      setOwnStringProp(rejectedRows, rk, msg);
    }

    const latestOpts = params.getOptions();
    if (acceptedChanges.length > 0) {
      const cols = params.getColumns ? params.getColumns() : (latestOpts.columns ?? []);
      const colByKey = new Map(cols.map((c) => [c.key, c]));
      params.setOptions({
        ...latestOpts,
        rows: applyChangesToRows(
          latestOpts.rows,
          latestOpts,
          acceptedChanges,
          latestOpts.mutateRows ?? false,
          colByKey
        ),
      });
      editHistory.push(acceptedChanges);
      params.recomputeRows();
      latestOpts.onCellEdit?.(acceptedChanges);
    }

    const savedRowKeys = Array.from(acceptedSet);
    const rejectedEntries = Object.entries(rejectedRows);
    let announcementText: string | null = null;
    if (rejectedEntries.length > 0) {
      const summary = rejectedEntries.map(([rk, msg]) => messages.draftRowError(rk, msg)).join('; ');
      const errText =
        savedRowKeys.length > 0
          ? messages.draftsPartiallySaved(savedRowKeys.length, rejectedEntries.length, summary)
          : messages.draftRowsFailed(rejectedEntries.length, summary);
      params.setStatusText(errText);
      announcementText = errText;
      params.reportOperationError?.({
        operation: 'draft-save',
        reason: 'rejected',
        message: errText,
        retryable: true,
        rowKeys: rejectedEntries.map(([rk]) => rk),
      });
    } else if (draftChanges.size > 0) {
      params.setStatusText(null);
    } else {
      const savedText = messages.draftsSaved(savedRowKeys.length);
      params.setStatusText(savedText);
      announcementText = savedText;
    }

    finishSaveState();
    didRenderOutcome = true;
    params.renderDraftBar();
    params.renderVisibleRows();
    params.getOptions().onDraftsChange?.(params.getDraftChangesSnapshot());
    if (announcementText) params.announceStatus?.(announcementText);
    return { savedRowKeys, rejectedRows, validationErrors: 0 };
  } catch (err) {
    if (!isCurrentSave()) {
      return { savedRowKeys: [], rejectedRows: {}, validationErrors: 0 };
    }
    const classified = classifyTableOperationError(err, 'rejected');
    const msg = classified.message || messages.saveRejected;
    const rejectedRows: Record<string, string> = {};
    for (const draft of allDrafts) {
      const cellKey = makeTableCellKey(draft.rowKey, draft.columnKey);
      const liveDraft = draftChanges.get(cellKey);
      const isSameRevision = params.draftRevisions
        ? params.draftRevisions.get(cellKey) === submittedRevs.get(cellKey)
        : liveDraft?.draftValue === draft.draftValue;
      if (liveDraft && isSameRevision) {
        liveDraft.saveError = msg;
      }
      setOwnStringProp(rejectedRows, draft.rowKey, msg);
    }
    const errText = messages.draftSaveError(msg);
    params.setStatusText(errText);
    finishSaveState();
    didRenderOutcome = true;
    params.renderDraftBar();
    params.renderVisibleRows();
    params.getOptions().onDraftsChange?.(params.getDraftChangesSnapshot());
    params.reportOperationError?.({
      operation: 'draft-save',
      reason: classified.reason,
      message: errText,
      retryable: classified.retryable,
      cause: err,
      rowKeys: Array.from(new Set(allDrafts.map((d) => d.rowKey))),
    });
    params.announceStatus?.(errText);
    return { savedRowKeys: [], rejectedRows, validationErrors: 0 };
  } finally {
    if (!params.getActiveSaveId || params.getActiveSaveId() === saveId) {
      finishSaveState();
      if (!didRenderOutcome && !params.isDestroyed()) {
        params.renderDraftBar();
      }
    }
  }
}
