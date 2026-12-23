import {
  buildFillPreview,
  buildFillRangePreview,
  buildPastePreview,
  extractApplicableBulkChanges,
  shouldOpenBulkPreview,
  updateBulkPreviewItemValue,
} from './bulk-preview.js';
import { openBulkPreviewDialog } from './bulk-preview-dialog.js';
import {
  buildMultiRangeFillResult,
  buildPasteChanges,
  buildSelectionTsv,
  computeTableSelectionSummary,
  extractSelectedRangeData,
  resolveSelectedCellRange,
} from './cell-range.js';
import { buildSmartFillChanges } from './fill-series.js';
import { pickNextApplicableReplaceItem, previewTableReplace } from './find-replace.js';
import { renderFindReplacePanel } from './find-replace-panel.js';
import { findMaterializedDisplayRowIndex, forEachMaterializedDisplayRow } from './remote-view.js';
import { collectTreeDescendantRowKeys, getTableCellValue, getTableRowKey, makeTableCellKey } from './row-model.js';
import { updateTableSelectionSummaryUi } from './table-controls-bar.js';
import { collectClearedCellChanges } from './table-editing-helpers.js';
import { computePaginatedTableFindMatches, computeTableFindMatches, syncTableFindStatusText } from './table-find.js';
import {
  createTableRowLookup,
  findTableDataRowByKey,
  formatTableCount,
  getTableDisplayRowKey,
  getTableRemoteLoadedEntries,
  getTableRowSelectionMode,
  getTableTotalMatchingRows,
  getTableVisibleColumns,
  isTablePivotActive,
  isTableRowSelectable,
  type TableCoordinatorHooks,
  type TableRuntime,
} from './table-runtime.js';
import type {
  TableBulkChangePreview,
  TableCellCoords,
  TableCellRange,
  TableColumnFilter,
  TableRangeData,
  TableReplaceApplyResult,
  TableReplaceOptions,
  TableReplacePreview,
  TableReplaceScope,
  TableRow,
  TableSelectionDescriptor,
  TableSelectionSummary,
} from './types.js';

export function syncTableBulkActionBar(
  rt: TableRuntime,
  hooks: TableCoordinatorHooks
): void {
  const barEl = rt.dom.bulkActionBarEl;
  const actions = rt.options.bulkActions;
  if (!actions || actions.length === 0 || !rt.options.selectable) {
    barEl.style.display = 'none';
    barEl.replaceChildren();
    return;
  }
  const selectedCount = getTableSelectedCount(rt, false);
  const minCount = rt.options.bulkActionMinSelection ?? 2;
  if (selectedCount < minCount) {
    barEl.style.display = 'none';
    barEl.replaceChildren();
    return;
  }
  const countEl = document.createElement('span');
  countEl.className = 'pt-table-bulk-count';
  countEl.textContent = `${selectedCount} selected`;

  const btnsWrap = document.createElement('div');
  btnsWrap.className = 'pt-table-bulk-actions';

  for (const action of actions) {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'pt-table-bulk-btn';
    if (action.tone === 'primary') btn.classList.add('pt-table-bulk-btn--primary');
    if (action.tone === 'danger') btn.classList.add('pt-table-bulk-btn--danger');
    btn.setAttribute('data-pt-bulk-action', action.id);
    btn.textContent = action.label;
    btn.addEventListener('click', () => {
      void action.onAction({
        selectedRowKeys: getTableEffectiveSelectedRowKeys(rt),
        selectedCount: getTableSelectedCount(rt, false),
        descriptor: getTableSelectionDescriptor(rt, hooks, false),
      });
    });
    btnsWrap.appendChild(btn);
  }

  const clearBtn = document.createElement('button');
  clearBtn.type = 'button';
  clearBtn.className = 'pt-table-bulk-btn';
  clearBtn.setAttribute('data-pt-bulk-clear', 'true');
  clearBtn.textContent = 'Clear selection';
  clearBtn.addEventListener('click', () => {
    clearTableSelection(rt, hooks);
  });
  btnsWrap.appendChild(clearBtn);

  barEl.replaceChildren(countEl, btnsWrap);
  barEl.style.display = 'flex';
}

export function emitTableSelectionChange(
  rt: TableRuntime,
  hooks: TableCoordinatorHooks,
  enforce = true
): void {
  if (enforce) enforceTableSelectionRules(rt);
  syncTableBulkActionBar(rt, hooks);
  if (rt.options.onSelectionChange) {
    rt.options.onSelectionChange(getTableSelectedRows(rt, false));
  }
  if (rt.options.onSelectionDescriptorChange) {
    rt.options.onSelectionDescriptorChange(getTableSelectionDescriptor(rt, hooks, false));
  }
}

function buildLocalSourceIndexMap(rt: TableRuntime): Map<TableRow, number> {
  const map = new Map<TableRow, number>();
  for (let i = 0; i < rt.options.rows.length; i++) {
    map.set(rt.options.rows[i]!, i);
  }
  return map;
}

function buildRowByKeyIndex(rt: TableRuntime): Map<string, { row: TableRow; index: number }> {
  const byKey = new Map<string, { row: TableRow; index: number }>();
  if (!rt.remoteModel) {
    for (let i = 0; i < rt.options.rows.length; i++) {
      const row = rt.options.rows[i]!;
      const rk = getTableRowKey(rt.options, row, i);
      if (!byKey.has(rk)) byKey.set(rk, { row, index: i });
    }
    return byKey;
  }
  for (const entry of getTableRemoteLoadedEntries(rt)) {
    const rk = getTableRowKey(rt.options, entry.row, entry.index);
    if (!byKey.has(rk)) byKey.set(rk, entry);
  }
  return byKey;
}

function hasUnsafeRemoteEligibility(rt: TableRuntime): boolean {
  return Boolean(rt.remoteModel && rt.options.isRowSelectable && !rt.options.selectionEligibility);
}

function resolveMatchingRowIndex(
  row: TableRow,
  fallbackIdx: number,
  sourceMap: ReadonlyMap<TableRow, number> | null
): number {
  if (!sourceMap) return fallbackIdx;
  return sourceMap.get(row) ?? fallbackIdx;
}

function collectRemoteAllMatchingSelectedRows(rt: TableRuntime): TableRow[] {
  if (!rt.remoteModel) return [];
  const selected: TableRow[] = [];
  const seenKeys = new Set<string>();
  for (const entry of getTableRemoteLoadedEntries(rt)) {
    const rk = getTableRowKey(rt.options, entry.row, entry.index);
    if (seenKeys.has(rk)) continue;
    seenKeys.add(rk);
    if (!isTableRowSelectable(rt, entry.row, entry.index)) continue;
    if (!rt.excludedRowKeys.has(rk)) {
      selected.push(entry.row);
    }
  }
  if (rt.remoteModel.isGrouped()) {
    for (const entry of rt.remoteModel.getLoadedRowEntries()) {
      const rk = getTableRowKey(rt.options, entry.row, entry.index);
      if (seenKeys.has(rk)) continue;
      seenKeys.add(rk);
      if (!isTableRowSelectable(rt, entry.row, entry.index)) continue;
      if (!rt.excludedRowKeys.has(rk)) {
        selected.push(entry.row);
      }
    }
  }
  return selected;
}

function countLoadedSelectableNonExcluded(rt: TableRuntime): number {
  return collectRemoteAllMatchingSelectedRows(rt).length;
}

export function enforceTableSelectionRules(rt: TableRuntime): boolean {
  let changed = false;
  if (!rt.options.selectable) {
    if (
      rt.selectionMode === 'allMatching' ||
      (rt.selectedRowKeys?.size ?? 0) > 0 ||
      (rt.excludedRowKeys?.size ?? 0) > 0 ||
      Boolean(rt.lastSelectedRowKey)
    ) {
      changed = true;
    }
    rt.selectionMode = 'explicit';
    rt.selectedRowKeys?.clear();
    rt.excludedRowKeys?.clear();
    rt.lastSelectedRowKey = null;
    return changed;
  }

  if (
    !rt.remoteModel &&
    (rt.selectedRowKeys.size > 0 || rt.excludedRowKeys.size > 0 || rt.lastSelectedRowKey !== null)
  ) {
    const validLocalKeys = new Set<string>();
    for (let i = 0; i < rt.options.rows.length; i++) {
      validLocalKeys.add(getTableRowKey(rt.options, rt.options.rows[i]!, i));
    }
    for (const rk of [...rt.selectedRowKeys]) {
      if (!validLocalKeys.has(rk)) {
        rt.selectedRowKeys.delete(rk);
        changed = true;
      }
    }
    for (const rk of [...rt.excludedRowKeys]) {
      if (!validLocalKeys.has(rk)) {
        rt.excludedRowKeys.delete(rk);
        changed = true;
      }
    }
    if (rt.lastSelectedRowKey && !validLocalKeys.has(rt.lastSelectedRowKey)) {
      rt.lastSelectedRowKey = null;
      changed = true;
    }
  }

  const mode = getTableRowSelectionMode(rt.options);
  const needsRowLookup =
    Boolean(rt.options.isRowSelectable) &&
    (rt.selectedRowKeys.size > 0 ||
      Boolean(rt.lastSelectedRowKey) ||
      (rt.remoteModel !== null && rt.selectionMode === 'allMatching' && rt.excludedRowKeys.size > 0));
  const rowByKey = needsRowLookup ? buildRowByKeyIndex(rt) : null;
  const isKeySelectable = (rk: string): boolean => {
    if (!rowByKey) return true;
    const entry = rowByKey.get(rk);
    return entry ? isTableRowSelectable(rt, entry.row, entry.index) : true;
  };

  if (mode === 'single') {
    let kept: string | null = null;
    for (const rk of rt.selectedRowKeys) {
      if (isKeySelectable(rk)) kept = rk;
    }
    if (
      rt.selectionMode !== 'explicit' ||
      rt.excludedRowKeys.size > 0 ||
      rt.selectedRowKeys.size !== (kept === null ? 0 : 1) ||
      (kept !== null && !rt.selectedRowKeys.has(kept)) ||
      rt.lastSelectedRowKey !== kept
    ) {
      changed = true;
    }
    rt.selectionMode = 'explicit';
    rt.excludedRowKeys.clear();
    rt.selectedRowKeys.clear();
    if (kept !== null) rt.selectedRowKeys.add(kept);
    rt.lastSelectedRowKey = kept;
    return changed;
  }

  if (rt.options.isRowSelectable) {
    for (const rk of [...rt.selectedRowKeys]) {
      if (!isKeySelectable(rk)) {
        rt.selectedRowKeys.delete(rk);
        changed = true;
      }
    }
    if (rt.lastSelectedRowKey && !isKeySelectable(rt.lastSelectedRowKey)) {
      rt.lastSelectedRowKey = null;
      changed = true;
    }
  }

  if (rt.selectionMode === 'allMatching') {
    if (!rt.remoteModel) {
      if (rt.options.isRowSelectable) {
        const sourceMap = buildLocalSourceIndexMap(rt);
        for (let i = 0; i < rt.processedRows.length; i++) {
          const row = rt.processedRows[i]!;
          const dataIndex = resolveMatchingRowIndex(row, i, sourceMap);
          if (!isTableRowSelectable(rt, row, dataIndex)) {
            const rk = getTableRowKey(rt.options, row, dataIndex);
            if (!rt.excludedRowKeys.has(rk)) {
              rt.excludedRowKeys.add(rk);
              changed = true;
            }
          }
        }
      }
      return changed;
    }

    if (hasUnsafeRemoteEligibility(rt)) {
      const priorExclusions = new Set(rt.excludedRowKeys);
      rt.selectionMode = 'explicit';
      rt.selectedRowKeys.clear();
      rt.excludedRowKeys.clear();
      for (const entry of getTableRemoteLoadedEntries(rt)) {
        if (!isTableRowSelectable(rt, entry.row, entry.index)) continue;
        const rk = getTableRowKey(rt.options, entry.row, entry.index);
        if (!priorExclusions.has(rk)) {
          rt.selectedRowKeys.add(rk);
        }
      }
      return true;
    }

    if (rt.options.isRowSelectable && rt.excludedRowKeys.size > 0) {
      for (const rk of [...rt.excludedRowKeys]) {
        if (!isKeySelectable(rk)) {
          rt.excludedRowKeys.delete(rk);
          changed = true;
        }
      }
    }
  }
  return changed;
}

export function clearTableAllMatchingSelectionState(rt: TableRuntime): boolean {
  if (rt.selectionMode !== 'allMatching') return false;
  rt.selectionMode = 'explicit';
  rt.selectedRowKeys.clear();
  rt.excludedRowKeys.clear();
  return true;
}

export function resetTableAllMatchingOnFilter(rt: TableRuntime, hooks: TableCoordinatorHooks): void {
  if (!clearTableAllMatchingSelectionState(rt)) return;
  hooks.emitSelectionChange();
}

export function toggleTableRowSelectionByKey(
  rt: TableRuntime,
  hooks: TableCoordinatorHooks,
  rowKey: string,
  checked: boolean,
  shiftKey = false
): void {
  if (!rt.options.selectable) return;
  const targetEntry = findTableDataRowByKey(rt, rowKey);
  if (targetEntry && !isTableRowSelectable(rt, targetEntry.row, targetEntry.index)) {
    return;
  }

  const mode = getTableRowSelectionMode(rt.options);
  if (mode === 'single') {
    rt.selectionMode = 'explicit';
    rt.excludedRowKeys.clear();
    rt.selectedRowKeys.clear();
    if (checked) rt.selectedRowKeys.add(rowKey);
    rt.lastSelectedRowKey = checked ? rowKey : null;
  } else if (shiftKey && rt.lastSelectedRowKey) {
    const anchorIdx = findMaterializedDisplayRowIndex(
      rt.displayRows,
      (e) => e.kind === 'data' && getTableRowKey(rt.options, e.row, e.dataIndex) === rt.lastSelectedRowKey
    );
    const targetIdx = findMaterializedDisplayRowIndex(
      rt.displayRows,
      (e) => e.kind === 'data' && getTableRowKey(rt.options, e.row, e.dataIndex) === rowKey
    );
    if (anchorIdx !== -1 && targetIdx !== -1) {
      const start = Math.min(anchorIdx, targetIdx);
      const end = Math.max(anchorIdx, targetIdx);
      for (let i = start; i <= end; i++) {
        const entry = rt.displayRows[i];
        if (!entry || entry.kind !== 'data') continue;
        if (!isTableRowSelectable(rt, entry.row, entry.dataIndex)) continue;
        const rk = getTableRowKey(rt.options, entry.row, entry.dataIndex);
        if (rt.selectionMode === 'allMatching') {
          if (checked) rt.excludedRowKeys.delete(rk);
          else rt.excludedRowKeys.add(rk);
        } else {
          if (checked) rt.selectedRowKeys.add(rk);
          else rt.selectedRowKeys.delete(rk);
        }
      }
      rt.lastSelectedRowKey = rowKey;
    } else {
      if (rt.selectionMode === 'allMatching') {
        if (checked) rt.excludedRowKeys.delete(rowKey);
        else rt.excludedRowKeys.add(rowKey);
      } else {
        if (checked) rt.selectedRowKeys.add(rowKey);
        else rt.selectedRowKeys.delete(rowKey);
      }
      rt.lastSelectedRowKey = rowKey;
    }
  } else if (rt.options.groupSelectsChildren && rt.options.treeData && !rt.remoteModel) {
    const descendantKeys = collectTreeDescendantRowKeys(
      rt.processedRows,
      rt.options.treeData,
      rowKey,
      rt.options
    );
    for (const rk of descendantKeys) {
      const item = findTableDataRowByKey(rt, rk);
      if (item && !isTableRowSelectable(rt, item.row, item.index)) continue;
      if (rt.selectionMode === 'allMatching') {
        if (checked) rt.excludedRowKeys.delete(rk);
        else rt.excludedRowKeys.add(rk);
      } else {
        if (checked) rt.selectedRowKeys.add(rk);
        else rt.selectedRowKeys.delete(rk);
      }
    }
    rt.lastSelectedRowKey = rowKey;
  } else {
    if (rt.selectionMode === 'allMatching') {
      if (checked) rt.excludedRowKeys.delete(rowKey);
      else rt.excludedRowKeys.add(rowKey);
    } else {
      if (checked) rt.selectedRowKeys.add(rowKey);
      else rt.selectedRowKeys.delete(rowKey);
    }
    rt.lastSelectedRowKey = rowKey;
  }
  hooks.updateCountText();
  hooks.renderHeader();
  hooks.renderVisibleRows();
  hooks.syncPanels();
  hooks.emitSelectionChange();
  hooks.emitStateChange();
}

export function toggleTableGroupSelection(
  rt: TableRuntime,
  hooks: TableCoordinatorHooks,
  groupRows: TableRow[],
  checked: boolean
): void {
  if (getTableRowSelectionMode(rt.options) === 'single') return;
  const sourceIndexMap = new Map<TableRow, number>();
  rt.options.rows.forEach((r, idx) => sourceIndexMap.set(r, idx));
  for (let i = 0; i < groupRows.length; i++) {
    const row = groupRows[i]!;
    const dataIndex = sourceIndexMap.get(row) ?? i;
    if (!isTableRowSelectable(rt, row, dataIndex)) continue;
    const rk = getTableRowKey(rt.options, row, dataIndex);
    if (rt.selectionMode === 'allMatching') {
      if (checked) rt.excludedRowKeys.delete(rk);
      else rt.excludedRowKeys.add(rk);
    } else {
      if (checked) rt.selectedRowKeys.add(rk);
      else rt.selectedRowKeys.delete(rk);
    }
  }
  hooks.updateCountText();
  hooks.renderHeader();
  hooks.renderVisibleRows();
  hooks.syncPanels();
  hooks.emitSelectionChange();
  hooks.emitStateChange();
}

export function setTableSelectedRowKeys(rt: TableRuntime, hooks: TableCoordinatorHooks, keys: string[]): void {
  if (!rt.options.selectable) {
    clearTableSelection(rt, hooks);
    return;
  }
  rt.selectionMode = 'explicit';
  rt.excludedRowKeys.clear();
  let allowed = keys;
  if (rt.options.isRowSelectable && keys.length > 0) {
    const rowByKey = buildRowByKeyIndex(rt);
    allowed = keys.filter((rk) => {
      const entry = rowByKey.get(rk);
      return entry ? isTableRowSelectable(rt, entry.row, entry.index) : true;
    });
  }
  if (getTableRowSelectionMode(rt.options) === 'single') {
    const last = allowed[allowed.length - 1];
    rt.selectedRowKeys = last !== undefined ? new Set([last]) : new Set();
    rt.lastSelectedRowKey = last ?? null;
  } else {
    rt.selectedRowKeys = new Set(allowed);
    rt.lastSelectedRowKey = allowed[allowed.length - 1] ?? null;
  }
  hooks.updateCountText();
  hooks.renderHeader();
  hooks.renderVisibleRows();
  hooks.syncPanels();
  emitTableSelectionChange(rt, hooks, false);
  hooks.emitStateChange();
}

export function selectAllTableMatching(rt: TableRuntime, hooks: TableCoordinatorHooks): void {
  if (!rt.options.selectable || getTableRowSelectionMode(rt.options) === 'single') return;
  if (rt.remoteModel && !rt.remoteModel.isInitialized()) return;
  rt.excludedRowKeys.clear();
  rt.selectedRowKeys.clear();
  if (hasUnsafeRemoteEligibility(rt) && rt.remoteModel) {
    rt.selectionMode = 'explicit';
    for (const entry of getTableRemoteLoadedEntries(rt)) {
      if (!isTableRowSelectable(rt, entry.row, entry.index)) continue;
      rt.selectedRowKeys.add(getTableRowKey(rt.options, entry.row, entry.index));
    }
  } else {
    rt.selectionMode = 'allMatching';
    enforceTableSelectionRules(rt);
  }
  hooks.updateCountText();
  hooks.renderHeader();
  hooks.renderVisibleRows();
  hooks.syncPanels();
  emitTableSelectionChange(rt, hooks, false);
  hooks.emitStateChange();
}

export function clearTableSelection(rt: TableRuntime, hooks: TableCoordinatorHooks): void {
  rt.selectionMode = 'explicit';
  rt.selectedRowKeys.clear();
  rt.excludedRowKeys.clear();
  rt.lastSelectedRowKey = null;
  hooks.updateCountText();
  hooks.renderHeader();
  hooks.renderVisibleRows();
  hooks.syncPanels();
  hooks.emitSelectionChange();
  hooks.emitStateChange();
}

function findLocalProcessedRowByKey(rt: TableRuntime, rowKey: string): { row: TableRow; index: number } | null {
  const sourceMap = buildLocalSourceIndexMap(rt);
  for (let idx = 0; idx < rt.processedRows.length; idx++) {
    const candidate = rt.processedRows[idx]!;
    const dataIndex = resolveMatchingRowIndex(candidate, idx, sourceMap);
    if (getTableRowKey(rt.options, candidate, dataIndex) === rowKey) {
      return { row: candidate, index: dataIndex };
    }
  }
  return null;
}

export function isTableRowSelected(
  rt: TableRuntime,
  rowKey: string,
  row?: TableRow,
  rowIndex?: number
): boolean {
  if (!rt.options.selectable) return false;
  if (rt.options.isRowSelectable) {
    if (row !== undefined && rowIndex !== undefined) {
      if (!isTableRowSelectable(rt, row, rowIndex)) return false;
    } else {
      const entry = findTableDataRowByKey(rt, rowKey);
      if (entry && !isTableRowSelectable(rt, entry.row, entry.index)) return false;
    }
  }
  if (getTableRowSelectionMode(rt.options) === 'single') {
    return rt.selectedRowKeys.has(rowKey);
  }
  if (rt.selectionMode === 'allMatching') {
    if (!rt.remoteModel) {
      const match = findLocalProcessedRowByKey(rt, rowKey);
      if (!match) return false;
      if (!isTableRowSelectable(rt, match.row, match.index)) return false;
    }
    return !rt.excludedRowKeys.has(rowKey);
  }
  return rt.selectedRowKeys.has(rowKey);
}

export function getTableSelectedRowKeys(rt: TableRuntime): string[] {
  enforceTableSelectionRules(rt);
  return [...rt.selectedRowKeys];
}

export function getTableEffectiveSelectedRowKeys(rt: TableRuntime): string[] {
  enforceTableSelectionRules(rt);
  if (!rt.options.selectable) return [];
  if (rt.selectionMode === 'allMatching') {
    if (rt.remoteModel) return [];
    const keys: string[] = [];
    const seen = new Set<string>();
    const sourceMap = buildLocalSourceIndexMap(rt);
    for (let i = 0; i < rt.processedRows.length; i++) {
      const row = rt.processedRows[i]!;
      const dataIndex = resolveMatchingRowIndex(row, i, sourceMap);
      if (!isTableRowSelectable(rt, row, dataIndex)) continue;
      const rk = getTableRowKey(rt.options, row, dataIndex);
      if (seen.has(rk) || rt.excludedRowKeys.has(rk)) continue;
      seen.add(rk);
      keys.push(rk);
    }
    return keys;
  }
  if (rt.remoteModel) return [...rt.selectedRowKeys];
  const keys: string[] = [];
  const seen = new Set<string>();
  for (let i = 0; i < rt.options.rows.length; i++) {
    const row = rt.options.rows[i]!;
    if (!isTableRowSelectable(rt, row, i)) continue;
    const rk = getTableRowKey(rt.options, row, i);
    if (!rt.selectedRowKeys.has(rk) || seen.has(rk)) continue;
    seen.add(rk);
    keys.push(rk);
  }
  return keys;
}

export function getTableSelectedCount(rt: TableRuntime, enforce = true): number {
  if (enforce) enforceTableSelectionRules(rt);
  if (!rt.options.selectable) return 0;
  if (rt.selectionMode === 'allMatching') {
    if (!rt.remoteModel) {
      if (!rt.options.isRowSelectable) {
        return Math.max(0, rt.processedRows.length - rt.excludedRowKeys.size);
      }
      const sourceMap = buildLocalSourceIndexMap(rt);
      let count = 0;
      for (let i = 0; i < rt.processedRows.length; i++) {
        const row = rt.processedRows[i]!;
        const dataIndex = resolveMatchingRowIndex(row, i, sourceMap);
        if (!isTableRowSelectable(rt, row, dataIndex)) continue;
        if (!rt.excludedRowKeys.has(getTableRowKey(rt.options, row, dataIndex))) count += 1;
      }
      return count;
    }
    if (rt.options.isRowSelectable && rt.options.selectionEligibility) {
      const selectableTotal = rt.remoteModel.getSelectableTotalRows();
      if (selectableTotal !== null) {
        return Math.max(0, selectableTotal - rt.excludedRowKeys.size);
      }
      return countLoadedSelectableNonExcluded(rt);
    }
    return Math.max(0, getTableTotalMatchingRows(rt) - rt.excludedRowKeys.size);
  }
  return rt.selectedRowKeys.size;
}

export function getTableSelectionDescriptor(
  rt: TableRuntime,
  _hooks: TableCoordinatorHooks,
  enforce = true
): TableSelectionDescriptor {
  if (enforce) enforceTableSelectionRules(rt);
  const columnFilters: Record<string, TableColumnFilter> = {};
  for (const [k, v] of rt.columnFilterValues.entries()) columnFilters[k] = structuredClone(v);
  const groupKeys = rt.groupBy ? (Array.isArray(rt.groupBy) ? [...rt.groupBy] : [rt.groupBy]) : undefined;
  const remoteEligibility = rt.remoteModel ? rt.options.selectionEligibility : undefined;
  const remoteSelectableTotal =
    rt.remoteModel && remoteEligibility ? rt.remoteModel.getSelectableTotalRows() : null;
  const unsafeRemote = hasUnsafeRemoteEligibility(rt);
  const selectedCountExact =
    rt.selectionMode === 'allMatching' && rt.remoteModel && rt.options.isRowSelectable
      ? remoteSelectableTotal !== null
      : true;
  const selectionScope: 'allMatching' | 'loaded' | undefined = unsafeRemote
    ? 'loaded'
    : rt.selectionMode === 'allMatching'
      ? 'allMatching'
      : undefined;

  return {
    mode: rt.selectionMode,
    includedRowKeys: rt.selectionMode === 'explicit' ? [...rt.selectedRowKeys] : [],
    excludedRowKeys: rt.selectionMode === 'allMatching' ? [...rt.excludedRowKeys] : [],
    query: {
      sorts: rt.sorts.map((s) => ({ ...s })),
      searchQuery: rt.searchQuery,
      columnFilters,
      filterExpression: structuredClone(rt.filterExpression),
      ...(groupKeys && groupKeys.length > 0 ? { groupKeys } : {}),
    },
    totalMatchingRows: getTableTotalMatchingRows(rt),
    selectedCount: getTableSelectedCount(rt, false),
    ...(remoteEligibility ? { eligibility: structuredClone(remoteEligibility) } : {}),
    ...(remoteSelectableTotal !== null ? { selectableTotalRows: remoteSelectableTotal } : {}),
    selectedCountExact,
    ...(selectionScope ? { selectionScope } : {}),
  };
}

export function getTableSelectedRows(rt: TableRuntime, enforce = true): TableRow[] {
  if (enforce) enforceTableSelectionRules(rt);
  if (!rt.options.selectable) return [];
  if (rt.selectionMode === 'allMatching') {
    if (rt.remoteModel) {
      return collectRemoteAllMatchingSelectedRows(rt);
    }
    const sourceMap = buildLocalSourceIndexMap(rt);
    return rt.processedRows.filter((row, idx) => {
      const dataIndex = resolveMatchingRowIndex(row, idx, sourceMap);
      if (!isTableRowSelectable(rt, row, dataIndex)) return false;
      return !rt.excludedRowKeys.has(getTableRowKey(rt.options, row, dataIndex));
    });
  }
  if (rt.selectedRowKeys.size === 0) return [];
  if (rt.remoteModel) {
    const selected: TableRow[] = [];
    const seenKeys = new Set<string>();
    for (const entry of getTableRemoteLoadedEntries(rt)) {
      const rk = getTableRowKey(rt.options, entry.row, entry.index);
      if (seenKeys.has(rk)) continue;
      seenKeys.add(rk);
      if (!isTableRowSelectable(rt, entry.row, entry.index)) continue;
      if (rt.selectedRowKeys.has(rk)) {
        selected.push(entry.row);
      }
    }
    if (rt.remoteModel.isGrouped() && selected.length < rt.selectedRowKeys.size) {
      for (const entry of rt.remoteModel.getLoadedRowEntries()) {
        const rk = getTableRowKey(rt.options, entry.row, entry.index);
        if (seenKeys.has(rk)) continue;
        seenKeys.add(rk);
        if (rt.selectedRowKeys.has(rk)) {
          selected.push(entry.row);
        }
      }
    }
    return selected;
  }
  return rt.options.rows.filter((row, idx) => {
    if (!isTableRowSelectable(rt, row, idx)) return false;
    return rt.selectedRowKeys.has(getTableRowKey(rt.options, row, idx));
  });
}

export function setTableCellRange(
  rt: TableRuntime,
  hooks: TableCoordinatorHooks,
  anchor: TableCellCoords,
  focus: TableCellCoords
): void {
  const prevFocusedRowKey = rt.focusedRowKey;
  rt.rangeAnchor = anchor;
  rt.activeCell = focus;
  rt.cellRanges = [{ start: anchor, end: focus }];
  rt.focusedRowKey = focus.rowKey;
  hooks.syncFocusedIndexFromKey();
  hooks.updateSelectionSummary();
  hooks.renderVisibleRows();
  if (rt.focusedRowKey !== prevFocusedRowKey) hooks.emitStateChange?.();
}

export function addTableCellRange(
  rt: TableRuntime,
  hooks: TableCoordinatorHooks,
  anchor: TableCellCoords,
  focus: TableCellCoords
): void {
  const prevFocusedRowKey = rt.focusedRowKey;
  rt.rangeAnchor = anchor;
  rt.activeCell = focus;
  rt.cellRanges = [...rt.cellRanges, { start: anchor, end: focus }];
  rt.focusedRowKey = focus.rowKey;
  hooks.syncFocusedIndexFromKey();
  hooks.updateSelectionSummary();
  hooks.renderVisibleRows();
  if (rt.focusedRowKey !== prevFocusedRowKey) hooks.emitStateChange?.();
}

export function setTableCellRanges(
  rt: TableRuntime,
  hooks: TableCoordinatorHooks,
  ranges: TableCellRange[]
): void {
  const prevFocusedRowKey = rt.focusedRowKey;
  rt.cellRanges = ranges.map((r) => ({ start: { ...r.start }, end: { ...r.end } }));
  const last = rt.cellRanges[rt.cellRanges.length - 1];
  rt.rangeAnchor = last ? { ...last.start } : null;
  rt.activeCell = last ? { ...last.end } : null;
  rt.focusedRowKey = rt.activeCell?.rowKey ?? null;
  hooks.syncFocusedIndexFromKey();
  hooks.updateSelectionSummary();
  hooks.renderVisibleRows();
  if (rt.focusedRowKey !== prevFocusedRowKey) hooks.emitStateChange?.();
}

export function reconcileTableCellSelection(rt: TableRuntime, hooks?: TableCoordinatorHooks): void {
  if (rt.cellRanges.length === 0 && !rt.activeCell && !rt.rangeAnchor) return;
  const visibleCols = getTableVisibleColumns(rt);
  const visibleColKeys = new Set(visibleCols.map((c) => c.key));
  const visibleRowKeys = new Set<string>();
  forEachMaterializedDisplayRow(rt.displayRows, (entry) => {
    if (entry.kind === 'data') {
      visibleRowKeys.add(getTableDisplayRowKey(rt, entry.row, entry.dataIndex));
    }
  });
  const isCoordVisible = (c: TableCellCoords | null): boolean =>
    Boolean(c && visibleRowKeys.has(c.rowKey) && visibleColKeys.has(c.columnKey));

  let changed = false;
  if (rt.cellRanges.length > 0) {
    const kept = rt.cellRanges.filter((r) => isCoordVisible(r.start) && isCoordVisible(r.end));
    if (kept.length !== rt.cellRanges.length) {
      rt.cellRanges = kept;
      const last = kept[kept.length - 1];
      rt.rangeAnchor = last ? { ...last.start } : null;
      rt.activeCell = last ? { ...last.end } : null;
      changed = true;
    }
  }
  if (rt.activeCell && !isCoordVisible(rt.activeCell)) {
    rt.activeCell = null;
    changed = true;
  }
  if (rt.rangeAnchor && !isCoordVisible(rt.rangeAnchor)) {
    rt.rangeAnchor = null;
    changed = true;
  }
  if (changed) {
    hooks?.updateSelectionSummary();
  }
}

export function getTableSelectedCellRange(rt: TableRuntime): TableCellCoords[] {
  return resolveSelectedCellRange(
    rt.cellRanges,
    rt.activeCell,
    rt.rangeAnchor,
    getTableVisibleColumns(rt),
    rt.displayRows,
    rt.options,
    (row, idx) => getTableDisplayRowKey(rt, row, idx)
  );
}

export function getTableSelectionSummary(rt: TableRuntime, hooks: TableCoordinatorHooks): TableSelectionSummary {
  const cols = isTablePivotActive(rt) && rt.pivotResult ? rt.pivotResult.columns : rt.columns;
  return computeTableSelectionSummary(hooks.getSelectedCellRange(), cols, createTableRowLookup(rt, true));
}

export function getTableSelectedRangeData(
  rt: TableRuntime,
  hooks: TableCoordinatorHooks,
  override?: { rowKeys?: string[]; columnKeys?: string[] }
): TableRangeData {
  const coords = override?.rowKeys && override?.columnKeys ? [] : hooks.getSelectedCellRange();
  let resolveRowKey: (row: TableRow, fallbackIndex: number) => string;
  if (rt.remoteModel) {
    const remoteIndexMap = new Map<TableRow, number>();
    for (const entry of getTableRemoteLoadedEntries(rt)) {
      remoteIndexMap.set(entry.row, entry.index);
    }
    resolveRowKey = (row, fallbackIndex) =>
      getTableRowKey(rt.options, row, remoteIndexMap.get(row) ?? fallbackIndex);
  } else if (isTablePivotActive(rt)) {
    resolveRowKey = (row, fallbackIndex) => getTableDisplayRowKey(rt, row, fallbackIndex);
  } else {
    const sourceIndexMap = buildLocalSourceIndexMap(rt);
    resolveRowKey = (row, fallbackIndex) =>
      getTableDisplayRowKey(rt, row, sourceIndexMap.get(row) ?? fallbackIndex);
  }
  return extractSelectedRangeData({
    coords,
    override,
    visibleCols: getTableVisibleColumns(rt),
    processedRows: isTablePivotActive(rt) && rt.pivotResult ? rt.pivotResult.rows : rt.processedRows,
    options: rt.options,
    resolveRowKey,
  });
}

export function copyTableSelectionToTsv(
  rt: TableRuntime,
  hooks: TableCoordinatorHooks,
  includeHeaders = false
): string {
  const cols = isTablePivotActive(rt) && rt.pivotResult ? rt.pivotResult.columns : rt.columns;
  return buildSelectionTsv(
    hooks.getSelectedCellRange(),
    cols,
    createTableRowLookup(rt, true),
    includeHeaders
  );
}

function rejectRemoteEdit(rt: TableRuntime, hooks: TableCoordinatorHooks): string {
  const errMsg = rt.messages.remoteEditingUnsupported;
  rt.lastFailedBatch = null;
  rt.lastFailedBatchEpoch = null;
  rt.lastEditError = errMsg;
  hooks.renderEditBanner();
  rt.options.onEditError?.(new Error(errMsg), []);
  return errMsg;
}

export async function clearTableSelectedCells(rt: TableRuntime, hooks: TableCoordinatorHooks): Promise<boolean> {
  if (isTablePivotActive(rt)) return false;
  if (rt.remoteModel) {
    rejectRemoteEdit(rt, hooks);
    return false;
  }
  const coords = hooks.getSelectedCellRange();
  if (coords.length === 0) return false;
  if (rt.options.editMode === 'batch') {
    const batchChanges: import('./types.js').TableCellChange[] = [];
    const colByKey = new Map(rt.columns.map((c) => [c.key, c]));
    collectClearedCellChanges(
      coords,
      rt.columns,
      rt.options,
      (rk) => findTableDataRowByKey(rt, rk),
      (rk, ck, nextVal) => {
        const entry = findTableDataRowByKey(rt, rk);
        if (entry) {
          const col = colByKey.get(ck);
          batchChanges.push({
            rowKey: rk,
            columnKey: ck,
            previousValue: col ? getTableCellValue(entry.row, col) : entry.row[ck],
            nextValue: nextVal,
            row: entry.row,
          });
        }
      },
      rt.draftChanges
    );
    return hooks.stageDraftChanges(batchChanges) > 0;
  }
  const changes = collectClearedCellChanges(
    coords,
    rt.columns,
    rt.options,
    (rk) => findTableDataRowByKey(rt, rk),
    hooks.stageDraftChange,
    rt.draftChanges
  );
  if (changes.length === 0) return false;
  if (rt.options.editMode === 'row') {
    const res = await hooks.commitBulkRowEditChanges(changes);
    return res.applied > 0;
  }
  return hooks.commitCellChanges(changes, true);
}

export function previewTablePasteTsv(rt: TableRuntime, text: string): TableBulkChangePreview {
  if (isTablePivotActive(rt) || rt.remoteModel || !rt.activeCell) {
    return buildPastePreview({
      text: '',
      activeCell: rt.activeCell ?? { rowKey: '', columnKey: '' },
      visibleCols: getTableVisibleColumns(rt),
      displayRows: rt.displayRows,
      options: rt.options,
      messages: rt.messages,
      draftChanges: rt.draftChanges,
    });
  }
  return buildPastePreview({
    text,
    activeCell: rt.activeCell,
    visibleCols: getTableVisibleColumns(rt),
    displayRows: rt.displayRows,
    options: rt.options,
    messages: rt.messages,
    draftChanges: rt.draftChanges,
  });
}

export function previewTableFillDirection(
  rt: TableRuntime,
  direction: 'down' | 'right'
): TableBulkChangePreview {
  return buildFillPreview({
    ranges: getEffectiveFillRanges(rt),
    direction,
    visibleCols: getTableVisibleColumns(rt),
    displayRows: rt.displayRows,
    columns: rt.columns,
    options: rt.options,
    findDataRowByKey: createTableRowLookup(rt, false),
    draftChanges: rt.draftChanges,
    messages: rt.messages,
  });
}

export function previewTableFillRange(
  rt: TableRuntime,
  sourceRange: TableCellRange,
  targetRange: TableCellRange
): TableBulkChangePreview {
  return buildFillRangePreview({
    sourceRange,
    targetRange,
    visibleCols: getTableVisibleColumns(rt),
    displayRows: rt.displayRows,
    options: rt.options,
    findDataRowByKey: createTableRowLookup(rt, false),
    draftChanges: rt.draftChanges,
    messages: rt.messages,
  });
}

export function updateTableBulkPreviewCell(
  rt: TableRuntime,
  itemId: string,
  rawValue: string
): TableBulkChangePreview | null {
  if (!rt.pendingBulkPreview) return null;
  const next = updateBulkPreviewItemValue(
    rt.pendingBulkPreview,
    itemId,
    rawValue,
    rt.columns,
    rt.options,
    rt.messages
  );
  rt.pendingBulkPreview = next;
  rt.bulkPreviewDialog?.update(next);
  return next;
}

export function cancelTableBulkPreview(rt: TableRuntime, hooks?: TableCoordinatorHooks): void {
  const hadPending = Boolean(rt.pendingBulkPreview);
  const dialog = rt.bulkPreviewDialog;
  const resolve = rt.bulkPreviewResolver;
  rt.pendingBulkPreview = null;
  rt.bulkPreviewDialog = null;
  rt.bulkPreviewResolver = null;
  dialog?.close(true);
  resolve?.({ applied: 0, rejected: [] });
  if (hadPending) hooks?.announceStatus?.(rt.messages.bulkPreviewCancelled);
}

export async function applyTableBulkPreview(
  rt: TableRuntime,
  hooks: TableCoordinatorHooks
): Promise<{ applied: number; rejected: string[] }> {
  const preview = rt.pendingBulkPreview;
  const resolve = rt.bulkPreviewResolver;
  const dialog = rt.bulkPreviewDialog;
  rt.pendingBulkPreview = null;
  rt.bulkPreviewDialog = null;
  rt.bulkPreviewResolver = null;
  dialog?.close(true);

  if (!preview) {
    const empty = { applied: 0, rejected: [] as string[] };
    resolve?.(empty);
    return empty;
  }

  const changes = extractApplicableBulkChanges(preview, 'valid-rows-only');
  const rejected = preview.items
    .filter((i) => i.status !== 'valid')
    .map((i) => `Row ${i.rowKey} (${i.columnKey}): ${i.error ?? ''}`.trim());

  let applied = 0;
  if (changes.length > 0) {
    if (rt.options.editMode === 'batch') {
      applied = hooks.stageDraftChanges(changes);
    } else if (rt.options.editMode === 'row') {
      const res = await hooks.commitBulkRowEditChanges(changes);
      applied = res.applied;
      rejected.push(...res.rejected);
    } else {
      const ok = await hooks.commitCellChanges(changes, true);
      applied = ok ? changes.length : 0;
    }
  }

  const skippedCount = preview.invalidCount + preview.skippedReadOnlyCount;
  hooks.announceStatus?.(rt.messages.bulkPreviewAnnounced(applied, skippedCount));
  const outcome = { applied, rejected };
  resolve?.(outcome);
  return outcome;
}

function promptTableBulkPreview(
  rt: TableRuntime,
  hooks: TableCoordinatorHooks,
  preview: TableBulkChangePreview
): Promise<{ applied: number; rejected: string[] }> {
  cancelTableBulkPreview(rt, hooks);
  rt.pendingBulkPreview = preview;
  return new Promise((resolve) => {
    rt.bulkPreviewResolver = resolve;
    if (typeof document !== 'undefined') {
      const opener =
        (document.activeElement as HTMLElement | null) ?? rt.dom?.scrollerEl ?? null;
      rt.bulkPreviewDialog = openBulkPreviewDialog({
        initialPreview: preview,
        isBatchMode: rt.options.editMode === 'batch',
        dir: rt.options.dir === 'rtl' ? 'rtl' : 'ltr',
        openerEl: opener,
        messages: rt.messages,
        onFixValue: (itemId, rawValue) => {
          updateTableBulkPreviewCell(rt, itemId, rawValue);
        },
        onApply: () => {
          void applyTableBulkPreview(rt, hooks);
        },
        onCancel: () => {
          cancelTableBulkPreview(rt, hooks);
        },
      });
    }
  });
}

export async function pasteTableTsv(
  rt: TableRuntime,
  hooks: TableCoordinatorHooks,
  text: string
): Promise<{ applied: number; rejected: string[] }> {
  if (isTablePivotActive(rt)) return { applied: 0, rejected: [] };
  if (rt.remoteModel) return { applied: 0, rejected: [rejectRemoteEdit(rt, hooks)] };
  if (!rt.activeCell) return { applied: 0, rejected: ['No active cell selected.'] };
  const preview = buildPastePreview({
    text,
    activeCell: rt.activeCell,
    visibleCols: getTableVisibleColumns(rt),
    displayRows: rt.displayRows,
    options: rt.options,
    messages: rt.messages,
    draftChanges: rt.draftChanges,
  });
  if (shouldOpenBulkPreview(preview, rt.options.bulkEditPreview)) {
    return promptTableBulkPreview(rt, hooks, preview);
  }
  const built = buildPasteChanges({
    text,
    activeCell: rt.activeCell,
    visibleCols: getTableVisibleColumns(rt),
    displayRows: rt.displayRows,
    options: rt.options,
    messages: rt.messages,
    draftChanges: rt.draftChanges,
  });
  if (built.earlyResult) return built.earlyResult;
  if (built.changes.length === 0) return { applied: 0, rejected: built.rejected };
  if (rt.options.editMode === 'batch') {
    const staged = hooks.stageDraftChanges(built.changes);
    return { applied: staged, rejected: built.rejected };
  }
  if (rt.options.editMode === 'row') {
    const res = await hooks.commitBulkRowEditChanges(built.changes);
    return { applied: res.applied, rejected: [...built.rejected, ...res.rejected] };
  }
  const ok = await hooks.commitCellChanges(built.changes, true);
  return { applied: ok ? built.changes.length : 0, rejected: built.rejected };
}

async function applyFillResult(
  rt: TableRuntime,
  hooks: TableCoordinatorHooks,
  changes: import('./types.js').TableCellChange[],
  rejected: string[]
): Promise<boolean> {
  let committed = false;
  if (changes.length > 0) {
    if (rt.options.editMode === 'batch') {
      committed = hooks.stageDraftChanges(changes) > 0;
    } else if (rt.options.editMode === 'row') {
      const res = await hooks.commitBulkRowEditChanges(changes);
      committed = res.applied > 0;
    } else {
      committed = await hooks.commitCellChanges(changes, true);
    }
  }
  if (rejected.length > 0) {
    const errMsg = rejected.join('; ');
    rt.lastFailedBatch = null;
    rt.lastFailedBatchEpoch = null;
    rt.lastEditError = errMsg;
    hooks.renderEditBanner();
    rt.options.onEditError?.(new Error(errMsg), []);
  }
  return committed;
}

function getEffectiveFillRanges(rt: TableRuntime): TableCellRange[] {
  if (rt.cellRanges.length > 0) return rt.cellRanges;
  if (rt.activeCell) {
    return [{ start: rt.rangeAnchor ?? rt.activeCell, end: rt.activeCell }];
  }
  return [];
}

export async function fillTableDown(rt: TableRuntime, hooks: TableCoordinatorHooks): Promise<boolean> {
  if (isTablePivotActive(rt)) return false;
  if (rt.remoteModel) {
    rejectRemoteEdit(rt, hooks);
    return false;
  }
  const ranges = getEffectiveFillRanges(rt);
  const preview = buildFillPreview({
    ranges,
    direction: 'down',
    visibleCols: getTableVisibleColumns(rt),
    displayRows: rt.displayRows,
    columns: rt.columns,
    options: rt.options,
    findDataRowByKey: createTableRowLookup(rt, false),
    draftChanges: rt.draftChanges,
    messages: rt.messages,
  });
  if (shouldOpenBulkPreview(preview, rt.options.bulkEditPreview)) {
    const out = await promptTableBulkPreview(rt, hooks, preview);
    return out.applied > 0;
  }
  const { changes, rejected } = buildMultiRangeFillResult({
    ranges,
    direction: 'down',
    visibleCols: getTableVisibleColumns(rt),
    displayRows: rt.displayRows,
    columns: rt.columns,
    options: rt.options,
    findDataRowByKey: createTableRowLookup(rt, false),
    draftChanges: rt.draftChanges,
    messages: rt.messages,
  });
  return applyFillResult(rt, hooks, changes, rejected);
}

export async function fillTableRight(rt: TableRuntime, hooks: TableCoordinatorHooks): Promise<boolean> {
  if (isTablePivotActive(rt)) return false;
  if (rt.remoteModel) {
    rejectRemoteEdit(rt, hooks);
    return false;
  }
  const ranges = getEffectiveFillRanges(rt);
  const preview = buildFillPreview({
    ranges,
    direction: 'right',
    visibleCols: getTableVisibleColumns(rt),
    displayRows: rt.displayRows,
    columns: rt.columns,
    options: rt.options,
    findDataRowByKey: createTableRowLookup(rt, false),
    draftChanges: rt.draftChanges,
    messages: rt.messages,
  });
  if (shouldOpenBulkPreview(preview, rt.options.bulkEditPreview)) {
    const out = await promptTableBulkPreview(rt, hooks, preview);
    return out.applied > 0;
  }
  const { changes, rejected } = buildMultiRangeFillResult({
    ranges,
    direction: 'right',
    visibleCols: getTableVisibleColumns(rt),
    displayRows: rt.displayRows,
    columns: rt.columns,
    options: rt.options,
    findDataRowByKey: createTableRowLookup(rt, false),
    draftChanges: rt.draftChanges,
    messages: rt.messages,
  });
  return applyFillResult(rt, hooks, changes, rejected);
}

export async function fillTableRange(
  rt: TableRuntime,
  hooks: TableCoordinatorHooks,
  sourceRange: TableCellRange,
  targetRange: TableCellRange
): Promise<boolean> {
  if (isTablePivotActive(rt)) return false;
  if (rt.remoteModel) {
    rejectRemoteEdit(rt, hooks);
    return false;
  }
  hooks.setCellRange(targetRange.start, targetRange.end);
  const preview = buildFillRangePreview({
    sourceRange,
    targetRange,
    visibleCols: getTableVisibleColumns(rt),
    displayRows: rt.displayRows,
    options: rt.options,
    findDataRowByKey: createTableRowLookup(rt, false),
    draftChanges: rt.draftChanges,
    messages: rt.messages,
  });
  if (shouldOpenBulkPreview(preview, rt.options.bulkEditPreview)) {
    const out = await promptTableBulkPreview(rt, hooks, preview);
    return out.applied > 0;
  }
  const changes = buildSmartFillChanges({
    sourceRange,
    targetRange,
    visibleCols: getTableVisibleColumns(rt),
    displayRows: rt.displayRows,
    options: rt.options,
    findDataRowByKey: createTableRowLookup(rt, false),
    draftChanges: rt.draftChanges,
  });
  if (changes.length === 0) return false;
  if (rt.options.editMode === 'batch') {
    return hooks.stageDraftChanges(changes) > 0;
  }
  if (rt.options.editMode === 'row') {
    const res = await hooks.commitBulkRowEditChanges(changes);
    return res.applied > 0;
  }
  return hooks.commitCellChanges(changes, true);
}

export async function smartFillTableSelection(
  rt: TableRuntime,
  hooks: TableCoordinatorHooks,
  direction: 'down' | 'right' = 'down'
): Promise<boolean> {
  if (isTablePivotActive(rt)) return false;
  if (rt.remoteModel) {
    rejectRemoteEdit(rt, hooks);
    return false;
  }
  const activeRange =
    rt.cellRanges[0] ?? (rt.activeCell ? { start: rt.activeCell, end: rt.activeCell } : null);
  if (!activeRange) return false;

  const visibleCols = getTableVisibleColumns(rt);
  const dataRowKeys: string[] = [];
  const rowIndexByKey = new Map<string, number>();
  for (const entry of rt.displayRows) {
    if (entry.kind === 'data') {
      const rk = getTableRowKey(rt.options, entry.row, entry.dataIndex);
      rowIndexByKey.set(rk, dataRowKeys.length);
      dataRowKeys.push(rk);
    }
  }
  const colIndexByKey = new Map(visibleCols.map((c, idx) => [c.key, idx]));

  const r1 = rowIndexByKey.get(activeRange.start.rowKey) ?? -1;
  const r2 = rowIndexByKey.get(activeRange.end.rowKey) ?? -1;
  const c1 = colIndexByKey.get(activeRange.start.columnKey) ?? -1;
  const c2 = colIndexByKey.get(activeRange.end.columnKey) ?? -1;
  if (r1 === -1 || r2 === -1 || c1 === -1 || c2 === -1) return false;

  const rMin = Math.min(r1, r2);
  const rMax = Math.max(r1, r2);
  const cMin = Math.min(c1, c2);
  const cMax = Math.max(c1, c2);

  const isCellEmpty = (rIdx: number, cIdx: number): boolean => {
    const rk = dataRowKeys[rIdx]!;
    const col = visibleCols[cIdx]!;
    const ck = col.key;
    const draft = rt.draftChanges.get(makeTableCellKey(rk, ck));
    const entry = draft ? null : findTableDataRowByKey(rt, rk);
    const val = draft ? draft.draftValue : entry ? getTableCellValue(entry.row, col) : undefined;
    return val === null || val === undefined || val === '';
  };

  if (direction === 'down') {
    if (rMax <= rMin) return false;
    let firstEmptyRow = -1;
    for (let r = rMin; r <= rMax; r++) {
      let rowEmpty = true;
      for (let c = cMin; c <= cMax; c++) {
        if (!isCellEmpty(r, c)) {
          rowEmpty = false;
          break;
        }
      }
      if (rowEmpty) {
        firstEmptyRow = r;
        break;
      }
    }
    const seedEnd =
      firstEmptyRow > rMin
        ? firstEmptyRow - 1
        : rMax - rMin + 1 >= 3
          ? rMin + 1
          : rMin;
    const sourceRange: TableCellRange = {
      start: { rowKey: dataRowKeys[rMin]!, columnKey: visibleCols[cMin]!.key },
      end: { rowKey: dataRowKeys[seedEnd]!, columnKey: visibleCols[cMax]!.key },
    };
    const targetRange: TableCellRange = {
      start: { rowKey: dataRowKeys[rMin]!, columnKey: visibleCols[cMin]!.key },
      end: { rowKey: dataRowKeys[rMax]!, columnKey: visibleCols[cMax]!.key },
    };
    return fillTableRange(rt, hooks, sourceRange, targetRange);
  }

  if (cMax <= cMin) return false;
  let firstEmptyCol = -1;
  for (let c = cMin; c <= cMax; c++) {
    let colEmpty = true;
    for (let r = rMin; r <= rMax; r++) {
      if (!isCellEmpty(r, c)) {
        colEmpty = false;
        break;
      }
    }
    if (colEmpty) {
      firstEmptyCol = c;
      break;
    }
  }
  const seedEndCol =
    firstEmptyCol > cMin
      ? firstEmptyCol - 1
      : cMax - cMin + 1 >= 3
        ? cMin + 1
        : cMin;
  const sourceRange: TableCellRange = {
    start: { rowKey: dataRowKeys[rMin]!, columnKey: visibleCols[cMin]!.key },
    end: { rowKey: dataRowKeys[rMax]!, columnKey: visibleCols[seedEndCol]!.key },
  };
  const targetRange: TableCellRange = {
    start: { rowKey: dataRowKeys[rMin]!, columnKey: visibleCols[cMin]!.key },
    end: { rowKey: dataRowKeys[rMax]!, columnKey: visibleCols[cMax]!.key },
  };
  return fillTableRange(rt, hooks, sourceRange, targetRange);
}

export function updateTableSelectionSummary(rt: TableRuntime, hooks: TableCoordinatorHooks): void {
  updateTableSelectionSummaryUi({
    summaryEl: rt.dom.summaryEl,
    range: hooks.getSelectedCellRange(),
    summary: getTableSelectionSummary(rt, hooks),
    messages: rt.messages,
    locale: rt.options.locale,
    formatCount: (count) => formatTableCount(rt, count),
    onCellSelectionChange: rt.options.onCellSelectionChange,
    onSyncPanels: hooks.syncPanels,
  });
}

export function setTableFindQuery(rt: TableRuntime, hooks: TableCoordinatorHooks, query: string): number {
  rt.findQuery = query.trim().toLowerCase();
  recomputeTableFindMatches(rt, hooks, true);
  if (rt.findMatches.length > 0) goToTableFindMatch(rt, hooks, 0);
  else hooks.renderVisibleRows();
  return rt.findMatches.length;
}

export function stepTableFind(rt: TableRuntime, hooks: TableCoordinatorHooks, delta: 1 | -1): boolean {
  if (!rt.findQuery) return false;
  if (rt.findDirty) recomputeTableFindMatches(rt, hooks, false);
  const n = rt.findMatches.length;
  if (n === 0) return false;
  const next = rt.findIndex < 0 ? (delta === 1 ? 0 : n - 1) : (rt.findIndex + delta + n) % n;
  goToTableFindMatch(rt, hooks, next);
  return true;
}

export function recomputeTableFindMatches(rt: TableRuntime, hooks: TableCoordinatorHooks, announce: boolean): void {
  rt.findDirty = false;
  const prevIndex = rt.findIndex;
  const prev = prevIndex >= 0 ? rt.findMatches[prevIndex] : undefined;
  const visibleCols = getTableVisibleColumns(rt);
  const resolveKey = (row: TableRow, idx: number) => getTableDisplayRowKey(rt, row, idx);
  const pageInfo = hooks.getPaginationInfo?.();
  if (!rt.remoteModel && pageInfo?.enabled && pageInfo.totalPages > 1 && hooks.getDisplayRowsForPage) {
    const sourceIndexMap = new Map<TableRow, number>();
    for (let i = 0; i < rt.options.rows.length; i++) sourceIndexMap.set(rt.options.rows[i]!, i);
    rt.findMatches = computePaginatedTableFindMatches(
      rt.findQuery,
      pageInfo.totalPages,
      (p) => (p === pageInfo.page ? rt.displayRows : hooks.getDisplayRowsForPage!(p, pageInfo.pageSize, sourceIndexMap)),
      visibleCols,
      rt.options,
      resolveKey
    );
  } else {
    rt.findMatches = computeTableFindMatches(rt.findQuery, rt.displayRows, visibleCols, rt.options, resolveKey);
  }
  if (rt.findMatches.length === 0) {
    rt.findIndex = -1;
  } else if (prev) {
    const matchedIdx = rt.findMatches.findIndex((m) => m.rowKey === prev.rowKey && m.columnKey === prev.columnKey);
    rt.findIndex = matchedIdx >= 0 ? matchedIdx : Math.min(Math.max(0, prevIndex), rt.findMatches.length - 1);
  } else {
    rt.findIndex = 0;
  }
  if (announce) hooks.updateFindStatus();
}

export function goToTableFindMatch(rt: TableRuntime, hooks: TableCoordinatorHooks, index: number): void {
  const m = rt.findMatches[index];
  if (!m) return;
  const prevFocusedRowKey = rt.focusedRowKey;
  rt.findIndex = index;
  let targetDisplayIndex = m.displayIndex;
  if (typeof m.page === 'number' && m.page !== rt.currentPage) {
    rt.currentPage = m.page;
    hooks.rebuildDisplayRows();
    rt.findDirty = false;
    const resolved = rt.displayRows.findIndex(
      (entry) => entry.kind === 'data' && getTableDisplayRowKey(rt, entry.row, entry.dataIndex) === m.rowKey
    );
    if (resolved >= 0) targetDisplayIndex = resolved;
    hooks.renderPagination?.();
    hooks.updateCountText?.();
  }
  rt.focusedDisplayIndex = targetDisplayIndex;
  rt.focusedRowKey = m.rowKey;
  const cell = { rowKey: m.rowKey, columnKey: m.columnKey };
  rt.rangeAnchor = cell;
  rt.activeCell = cell;
  rt.cellRanges = [{ start: cell, end: cell }];
  const prevScrollLeft = rt.dom?.scrollerEl?.scrollLeft ?? 0;
  hooks.ensureRowVisible(targetDisplayIndex);
  hooks.ensureColumnVisible(m.columnKey, getTableVisibleColumns(rt));
  if (rt.dom?.scrollerEl && rt.dom.scrollerEl.scrollLeft !== prevScrollLeft) {
    hooks.renderHeader();
  }
  hooks.updateFindStatus();
  hooks.renderVisibleRows();
  if (rt.focusedRowKey !== prevFocusedRowKey) hooks.emitStateChange?.();
}

export function updateTableFindStatus(rt: TableRuntime): void {
  syncTableFindStatusText(
    rt.findStatusEl,
    rt.findQuery,
    rt.findMatches.length,
    rt.findIndex,
    rt.messages,
    (count) => formatTableCount(rt, count)
  );
}

function resolveFindReplaceColumnKey(rt: TableRuntime, explicit?: string): string | undefined {
  const visibleCols = getTableVisibleColumns(rt);
  if (explicit && visibleCols.some((col) => col.key === explicit)) return explicit;
  if (rt.findReplaceColumnKey && visibleCols.some((col) => col.key === rt.findReplaceColumnKey)) {
    return rt.findReplaceColumnKey;
  }
  if (rt.activeCell && visibleCols.some((col) => col.key === rt.activeCell!.columnKey)) {
    return rt.activeCell.columnKey;
  }
  return visibleCols[0]?.key;
}

function buildEffectiveReplaceOptions(
  rt: TableRuntime,
  overrides?: Partial<TableReplaceOptions>
): TableReplaceOptions {
  const scope: TableReplaceScope = overrides?.scope ?? rt.findReplaceScope ?? 'filtered';
  return {
    find: overrides?.find ?? rt.findReplaceQuery ?? '',
    replaceWith: overrides?.replaceWith ?? rt.findReplaceWith ?? '',
    scope,
    columnKey:
      scope === 'column' ? resolveFindReplaceColumnKey(rt, overrides?.columnKey) : overrides?.columnKey,
    matchCase: overrides?.matchCase ?? rt.findReplaceMatchCase ?? false,
    wholeCell: overrides?.wholeCell ?? rt.findReplaceWholeCell ?? false,
  };
}

export function previewTableReplaceScoped(
  rt: TableRuntime,
  overrides?: Partial<TableReplaceOptions>
): TableReplacePreview {
  const replaceOptions = buildEffectiveReplaceOptions(rt, overrides);
  const visibleCols = getTableVisibleColumns(rt);
  const selectedCells = replaceOptions.scope === 'selection' ? getTableSelectedCellRange(rt) : [];
  return previewTableReplace({
    replaceOptions,
    processedRows: rt.processedRows,
    displayRows: rt.displayRows,
    visibleCols,
    tableOptions: rt.options,
    messages: rt.messages,
    draftChanges: rt.draftChanges,
    activeCell: rt.activeCell,
    selectedCells,
    resolveRowKey: (row, idx) => getTableDisplayRowKey(rt, row, idx),
    hasRemoteModel: Boolean(rt.remoteModel),
    isPivotActive: isTablePivotActive(rt),
  });
}

async function applyReplaceChangeBatch(
  rt: TableRuntime,
  hooks: TableCoordinatorHooks,
  changes: import('./types.js').TableCellChange[]
): Promise<{ applied: number; ok: boolean; errors: Array<{ rowKey: string; columnKey: string; message: string }> }> {
  if (changes.length === 0) return { applied: 0, ok: false, errors: [] };
  if (rt.options.editMode === 'batch') {
    const staged = hooks.stageDraftChanges(changes);
    return { applied: staged, ok: staged > 0, errors: [] };
  }
  if (rt.options.editMode === 'row') {
    const res = await hooks.commitBulkRowEditChanges(changes);
    const errs = res.rejected.map((msg) => ({
      rowKey: changes[0]?.rowKey ?? '',
      columnKey: changes[0]?.columnKey ?? '',
      message: msg,
    }));
    return { applied: res.applied, ok: res.applied > 0, errors: errs };
  }
  const ok = await hooks.commitCellChanges(changes, true);
  return {
    applied: ok ? changes.length : 0,
    ok,
    errors: ok || !rt.lastEditError ? [] : [{ rowKey: changes[0]?.rowKey ?? '', columnKey: changes[0]?.columnKey ?? '', message: rt.lastEditError }],
  };
}

export function syncTableFindReplacePanelUi(
  rt: TableRuntime,
  hooks: TableCoordinatorHooks
): void {
  const panelEl = rt.dom?.findReplacePanelEl;
  if (!panelEl) return;
  const open = Boolean(rt.findReplaceOpen) && !rt.remoteModel && !isTablePivotActive(rt);
  if (!open) {
    renderFindReplacePanel({
      panelEl,
      open: false,
      messages: rt.messages,
      find: '',
      replaceWith: '',
      scope: 'filtered',
      matchCase: false,
      wholeCell: false,
      preview: previewTableReplaceScoped(rt, { find: '' }),
      onFindChange: () => {},
      onReplaceWithChange: () => {},
      onScopeChange: () => {},
      onMatchCaseChange: () => {},
      onWholeCellChange: () => {},
      onReplaceNext: () => {},
      onReplaceAll: () => {},
      onCancel: () => {},
    });
    return;
  }

  const effective = buildEffectiveReplaceOptions(rt);
  const preview = previewTableReplaceScoped(rt, effective);
  const scopedCol = effective.columnKey
    ? rt.columns.find((col) => col.key === effective.columnKey)
    : undefined;

  renderFindReplacePanel({
    panelEl,
    open: true,
    messages: rt.messages,
    find: effective.find,
    replaceWith: effective.replaceWith,
    scope: effective.scope ?? 'filtered',
    columnLabel: scopedCol?.label ?? scopedCol?.key,
    matchCase: Boolean(effective.matchCase),
    wholeCell: Boolean(effective.wholeCell),
    preview,
    onFindChange: (nextFind) => {
      rt.findReplaceQuery = nextFind;
      rt.findQuery = nextFind.trim().toLowerCase();
      recomputeTableFindMatches(rt, hooks, true);
      if (rt.dom.controlsEl) {
        const findInput = rt.dom.controlsEl.querySelector<HTMLInputElement>('[data-pt-find-input="true"]');
        if (findInput && findInput.value !== nextFind) findInput.value = nextFind;
      }
      syncTableFindReplacePanelUi(rt, hooks);
    },
    onReplaceWithChange: (nextReplace) => {
      rt.findReplaceWith = nextReplace;
      syncTableFindReplacePanelUi(rt, hooks);
    },
    onScopeChange: (nextScope) => {
      rt.findReplaceScope = nextScope;
      syncTableFindReplacePanelUi(rt, hooks);
    },
    onMatchCaseChange: (nextMatchCase) => {
      rt.findReplaceMatchCase = nextMatchCase;
      syncTableFindReplacePanelUi(rt, hooks);
    },
    onWholeCellChange: (nextWholeCell) => {
      rt.findReplaceWholeCell = nextWholeCell;
      syncTableFindReplacePanelUi(rt, hooks);
    },
    onReplaceNext: () => {
      void replaceTableNext(rt, hooks);
    },
    onReplaceAll: () => {
      void replaceTableAll(rt, hooks);
    },
    onCancel: () => {
      closeTableFindReplace(rt, hooks, true);
    },
  });
}

export function openTableFindReplace(
  rt: TableRuntime,
  hooks: TableCoordinatorHooks,
  initial?: Partial<TableReplaceOptions>
): void {
  if (rt.remoteModel || isTablePivotActive(rt)) return;
  rt.findReplaceOpen = true;
  if (initial?.find !== undefined) {
    rt.findReplaceQuery = initial.find;
  } else if (!rt.findReplaceQuery && rt.findQuery) {
    const rawToolbarFind = rt.dom?.controlsEl?.querySelector<HTMLInputElement>('[data-pt-find-input="true"]')?.value;
    rt.findReplaceQuery = rawToolbarFind ?? rt.findQuery;
  }
  if (initial?.replaceWith !== undefined) rt.findReplaceWith = initial.replaceWith;
  if (initial?.scope !== undefined) rt.findReplaceScope = initial.scope;
  if (initial?.columnKey !== undefined) rt.findReplaceColumnKey = initial.columnKey;
  if (initial?.matchCase !== undefined) rt.findReplaceMatchCase = initial.matchCase;
  if (initial?.wholeCell !== undefined) rt.findReplaceWholeCell = initial.wholeCell;

  const toggleBtn = rt.dom?.controlsEl?.querySelector<HTMLButtonElement>('[data-pt-replace-toggle="true"]');
  if (toggleBtn) toggleBtn.setAttribute('aria-expanded', 'true');
  syncTableFindReplacePanelUi(rt, hooks);

  const panelEl = rt.dom?.findReplacePanelEl;
  if (panelEl) {
    const targetInput = rt.findReplaceQuery
      ? panelEl.querySelector<HTMLInputElement>('[data-pt-replace-input="true"]')
      : panelEl.querySelector<HTMLInputElement>('[data-pt-replace-find="true"]');
    targetInput?.focus();
  }
}

export function closeTableFindReplace(
  rt: TableRuntime,
  hooks: TableCoordinatorHooks,
  restoreFocus = true
): void {
  const wasOpen = Boolean(rt.findReplaceOpen);
  rt.findReplaceOpen = false;
  const toggleBtn = rt.dom?.controlsEl?.querySelector<HTMLButtonElement>('[data-pt-replace-toggle="true"]');
  if (toggleBtn) toggleBtn.setAttribute('aria-expanded', 'false');
  syncTableFindReplacePanelUi(rt, hooks);
  if (wasOpen) {
    hooks.announceStatus?.(rt.messages.replaceCancelledAnnouncement);
  }
  if (restoreFocus && wasOpen) {
    if (toggleBtn && toggleBtn.isConnected) toggleBtn.focus();
    else rt.dom?.scrollerEl?.focus();
  }
}

export async function replaceTableNext(
  rt: TableRuntime,
  hooks: TableCoordinatorHooks,
  overrides?: Partial<TableReplaceOptions>
): Promise<TableReplaceApplyResult> {
  if (overrides?.find !== undefined) rt.findReplaceQuery = overrides.find;
  if (overrides?.replaceWith !== undefined) rt.findReplaceWith = overrides.replaceWith;
  if (overrides?.scope !== undefined) rt.findReplaceScope = overrides.scope;
  if (overrides?.columnKey !== undefined) rt.findReplaceColumnKey = overrides.columnKey;
  if (overrides?.matchCase !== undefined) rt.findReplaceMatchCase = overrides.matchCase;
  if (overrides?.wholeCell !== undefined) rt.findReplaceWholeCell = overrides.wholeCell;

  const preview = previewTableReplaceScoped(rt, overrides);
  const picked = pickNextApplicableReplaceItem(preview, rt.activeCell);
  if (!picked) {
    if (rt.findReplaceOpen) syncTableFindReplacePanelUi(rt, hooks);
    return {
      replacedCount: 0,
      skippedProtectedCount: preview.skippedProtectedCount,
      skippedInvalidCount: preview.skippedInvalidCount,
      errors: [],
      applied: false,
    };
  }

  const targetCell = { rowKey: picked.item.rowKey, columnKey: picked.item.columnKey };
  rt.activeCell = targetCell;
  rt.rangeAnchor = targetCell;
  if (preview.scope !== 'selection') {
    rt.cellRanges = [{ start: targetCell, end: targetCell }];
  }
  rt.focusedRowKey = targetCell.rowKey;

  const outcome = await applyReplaceChangeBatch(rt, hooks, [picked.change]);
  if (rt.destroyed) {
    return {
      replacedCount: 0,
      skippedProtectedCount: preview.skippedProtectedCount,
      skippedInvalidCount: preview.skippedInvalidCount,
      errors: outcome.errors,
      applied: false,
      cancelled: true,
    };
  }

  if (rt.findQuery) recomputeTableFindMatches(rt, hooks, true);

  if (outcome.applied > 0) {
    const afterPreview = previewTableReplaceScoped(rt, overrides);
    const nextRemaining = afterPreview.items.find((item) => item.applicable);
    if (nextRemaining) {
      const nextCoords = { rowKey: nextRemaining.rowKey, columnKey: nextRemaining.columnKey };
      rt.activeCell = nextCoords;
      rt.rangeAnchor = nextCoords;
      if (afterPreview.scope !== 'selection') {
        rt.cellRanges = [{ start: nextCoords, end: nextCoords }];
      }
      rt.focusedRowKey = nextRemaining.rowKey;
      const resolvedIdx = rt.displayRows.findIndex(
        (entry) => entry.kind === 'data' && getTableDisplayRowKey(rt, entry.row, entry.dataIndex) === nextRemaining.rowKey
      );
      if (resolvedIdx >= 0) {
        rt.focusedDisplayIndex = resolvedIdx;
        hooks.ensureRowVisible(resolvedIdx);
      }
      hooks.ensureColumnVisible(nextRemaining.columnKey, getTableVisibleColumns(rt));
      hooks.renderVisibleRows();
    }
    hooks.announceStatus?.(rt.messages.replaceAppliedAnnouncement(formatTableCount(rt, outcome.applied)));
  }

  if (rt.findReplaceOpen) syncTableFindReplacePanelUi(rt, hooks);
  return {
    replacedCount: outcome.applied,
    skippedProtectedCount: preview.skippedProtectedCount,
    skippedInvalidCount: preview.skippedInvalidCount,
    errors: outcome.errors,
    applied: outcome.applied > 0,
  };
}

export async function replaceTableAll(
  rt: TableRuntime,
  hooks: TableCoordinatorHooks,
  overrides?: Partial<TableReplaceOptions>
): Promise<TableReplaceApplyResult> {
  if (overrides?.find !== undefined) rt.findReplaceQuery = overrides.find;
  if (overrides?.replaceWith !== undefined) rt.findReplaceWith = overrides.replaceWith;
  if (overrides?.scope !== undefined) rt.findReplaceScope = overrides.scope;
  if (overrides?.columnKey !== undefined) rt.findReplaceColumnKey = overrides.columnKey;
  if (overrides?.matchCase !== undefined) rt.findReplaceMatchCase = overrides.matchCase;
  if (overrides?.wholeCell !== undefined) rt.findReplaceWholeCell = overrides.wholeCell;

  const preview = previewTableReplaceScoped(rt, overrides);
  if (preview.changes.length === 0) {
    if (rt.findReplaceOpen) syncTableFindReplacePanelUi(rt, hooks);
    return {
      replacedCount: 0,
      skippedProtectedCount: preview.skippedProtectedCount,
      skippedInvalidCount: preview.skippedInvalidCount,
      errors: [],
      applied: false,
    };
  }

  const outcome = await applyReplaceChangeBatch(rt, hooks, preview.changes);
  if (rt.destroyed) {
    return {
      replacedCount: 0,
      skippedProtectedCount: preview.skippedProtectedCount,
      skippedInvalidCount: preview.skippedInvalidCount,
      errors: outcome.errors,
      applied: false,
      cancelled: true,
    };
  }

  if (rt.findQuery) recomputeTableFindMatches(rt, hooks, true);
  if (outcome.applied > 0) {
    hooks.announceStatus?.(rt.messages.replaceAppliedAnnouncement(formatTableCount(rt, outcome.applied)));
  }
  if (rt.findReplaceOpen) syncTableFindReplacePanelUi(rt, hooks);

  return {
    replacedCount: outcome.applied,
    skippedProtectedCount: preview.skippedProtectedCount,
    skippedInvalidCount: preview.skippedInvalidCount,
    errors: outcome.errors,
    applied: outcome.applied > 0,
  };
}
