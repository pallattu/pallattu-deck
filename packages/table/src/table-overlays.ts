import { trailingColumnFlex } from './column-sizing.js';
import { formatTableCellValue } from './format.js';
import type { ResolvedTableMessages } from './messages.js';
import { clampViewportPopupPosition, reclampMountedPopupElement } from './popup-position.js';
import { getTableCellValue } from './row-model.js';
import type {
  TableColumn,
  TableColumnFilter,
  TableContextMenuItem,
  TableDraftCellChange,
  TableOptions,
  TableRow,
} from './types.js';

export function renderTableDraftBar(
  draftBarEl: HTMLElement,
  state: {
    drafts: TableDraftCellChange[];
    lastDraftStatusText: string | null;
    savingDrafts: boolean;
    conflictCount?: number;
    externalValidationErrorCount?: number;
  },
  messages: ResolvedTableMessages,
  callbacks: {
    onSaveDrafts: () => void;
    onDiscardDrafts: () => void;
    onDismissStatus: () => void;
    onFocusFirstInvalidCell?: () => void;
    onOpenConflicts?: () => void;
  }
): void {
  const { drafts, lastDraftStatusText, savingDrafts, conflictCount = 0, externalValidationErrorCount = 0 } = state;
  if (drafts.length === 0 && !lastDraftStatusText && conflictCount === 0 && externalValidationErrorCount === 0) {
    draftBarEl.style.display = 'none';
    draftBarEl.innerHTML = '';
    return;
  }

  draftBarEl.innerHTML = '';
  draftBarEl.setAttribute('aria-label', messages.draftStatusRegion);
  draftBarEl.style.display = 'flex';
  const rowKeys = new Set(drafts.map((d) => d.rowKey));
  const valErrCount = Math.max(
    drafts.filter((d) => d.validationError !== null).length,
    externalValidationErrorCount
  );
  const saveErrCount = drafts.filter((d) => d.saveError !== null).length;
  const hasError = valErrCount > 0 || saveErrCount > 0 || conflictCount > 0;

  draftBarEl.style.border = hasError
    ? '1px solid #ef4444'
    : drafts.length > 0
      ? '1px solid rgba(217, 119, 6, 0.45)'
      : '1px solid rgba(22, 163, 74, 0.45)';
  draftBarEl.style.background = hasError
    ? 'color-mix(in srgb, #dc2626 12%, var(--pd-surface, #ffffff))'
    : drafts.length > 0
      ? 'color-mix(in srgb, #f59e0b 12%, var(--pd-surface, #ffffff))'
      : 'color-mix(in srgb, #16a34a 10%, var(--pd-surface, #ffffff))';

  const msg = document.createElement('span');
  if (lastDraftStatusText) {
    msg.textContent = lastDraftStatusText;
  } else {
    msg.textContent = messages.draftCount(drafts.length, rowKeys.size, valErrCount);
  }

  const actions = document.createElement('div');
  actions.style.display = 'flex';
  actions.style.gap = '6px';

  if (drafts.length > 0) {
    if (conflictCount > 0 && callbacks.onOpenConflicts) {
      const resolveBtn = document.createElement('button');
      resolveBtn.type = 'button';
      resolveBtn.className = 'pd-btn';
      resolveBtn.setAttribute('data-pt-draft-resolve-conflicts', 'true');
      resolveBtn.textContent = messages.resolveConflicts;
      resolveBtn.disabled = savingDrafts;
      resolveBtn.addEventListener('click', callbacks.onOpenConflicts);
      actions.appendChild(resolveBtn);
    }
    if (hasError && callbacks.onFocusFirstInvalidCell) {
      const goBtn = document.createElement('button');
      goBtn.type = 'button';
      goBtn.className = 'pd-btn';
      goBtn.setAttribute('data-pt-draft-first-error', 'true');
      goBtn.textContent = messages.goToFirstError;
      goBtn.disabled = savingDrafts;
      goBtn.addEventListener('click', callbacks.onFocusFirstInvalidCell);
      actions.appendChild(goBtn);
    }

    const saveBtn = document.createElement('button');
    saveBtn.type = 'button';
    saveBtn.className = 'pd-btn';
    saveBtn.setAttribute('data-pt-draft-save', 'true');
    saveBtn.textContent = saveErrCount > 0 ? messages.retryFailed : messages.saveChanges;
    saveBtn.disabled = savingDrafts || valErrCount > 0;
    saveBtn.addEventListener('click', callbacks.onSaveDrafts);

    const discardBtn = document.createElement('button');
    discardBtn.type = 'button';
    discardBtn.className = 'pd-btn';
    discardBtn.setAttribute('data-pt-draft-discard', 'true');
    discardBtn.textContent = messages.discardAll;
    discardBtn.disabled = savingDrafts;
    discardBtn.addEventListener('click', callbacks.onDiscardDrafts);
    actions.append(saveBtn, discardBtn);
  } else {
    const dismissBtn = document.createElement('button');
    dismissBtn.type = 'button';
    dismissBtn.className = 'pd-btn';
    dismissBtn.textContent = messages.dismiss;
    dismissBtn.addEventListener('click', callbacks.onDismissStatus);
    actions.appendChild(dismissBtn);
  }

  draftBarEl.append(msg, actions);
}

export function renderTableEditBanner(
  editBannerEl: HTMLElement,
  errorText: string | null,
  hasRetry: boolean,
  messages: ResolvedTableMessages,
  callbacks: {
    onRetry: () => void;
    onDismiss: () => void;
  },
  rawMessage = false
): void {
  if (!errorText) {
    editBannerEl.style.display = 'none';
    editBannerEl.innerHTML = '';
    return;
  }
  editBannerEl.innerHTML = '';
  editBannerEl.style.display = 'flex';
  const msg = document.createElement('span');
  msg.textContent = rawMessage ? errorText : messages.editFailed(errorText);
  const actions = document.createElement('div');
  actions.style.display = 'flex';
  actions.style.gap = '6px';
  if (hasRetry) {
    const retryBtn = document.createElement('button');
    retryBtn.type = 'button';
    retryBtn.className = 'pd-btn';
    retryBtn.setAttribute('data-pt-edit-retry', 'true');
    retryBtn.textContent = messages.retry;
    retryBtn.addEventListener('click', callbacks.onRetry);
    actions.appendChild(retryBtn);
  }
  const dismissBtn = document.createElement('button');
  dismissBtn.type = 'button';
  dismissBtn.className = 'pd-btn';
  dismissBtn.setAttribute('data-pt-edit-dismiss', 'true');
  dismissBtn.textContent = messages.dismiss;
  dismissBtn.addEventListener('click', callbacks.onDismiss);
  actions.appendChild(dismissBtn);
  editBannerEl.append(msg, actions);
}

export function openTableContextMenu(
  ev: MouseEvent,
  row: TableRow,
  rowKey: string,
  column: TableColumn,
  params: {
    options: TableOptions;
    isDetailExpanded: boolean;
    onSetColumnFilter: (key: string, filter: TableColumnFilter) => void;
    onToggleRowDetail: (rowKey: string) => void;
    onCopyText?: (text: string) => Promise<boolean> | void;
    onClosed?: () => void;
  }
): { menuEl: HTMLElement; close: () => void } | null {
  ev.preventDefault();
  const ctx = { row, rowKey, column, value: row[column.key] };
  const items: TableContextMenuItem[] = params.options.getContextMenuItems
    ? params.options.getContextMenuItems(ctx)
    : [
        {
          id: 'filter-value',
          label: `Filter by "${String(ctx.value ?? '')}"`,
          onSelect: () => {
            params.onSetColumnFilter(column.key, {
              type: 'text',
              operator: 'eq',
              value: String(ctx.value ?? ''),
            });
          },
        },
        {
          id: 'copy-cell',
          label: 'Copy cell value',
          onSelect: () => {
            const text = String(ctx.value ?? '');
            if (params.onCopyText) {
              void params.onCopyText(text);
            } else if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
              void navigator.clipboard.writeText(text).catch(() => {});
            }
          },
        },
        ...(params.options.detailRenderer || params.options.detailTable
          ? [
              {
                id: 'toggle-detail',
                label: params.isDetailExpanded ? 'Hide details' : 'Show details',
                onSelect: () => {
                  params.onToggleRowDetail(rowKey);
                },
              },
            ]
          : []),
      ];
  if (items.length === 0) return null;

  const vw = typeof window !== 'undefined' ? window.innerWidth : 1024;
  const vh = typeof window !== 'undefined' ? window.innerHeight : 768;
  const pos = clampViewportPopupPosition({
    anchorRect: { left: ev.clientX, right: ev.clientX, top: ev.clientY, bottom: ev.clientY },
    preferredWidth: 196,
    preferredHeight: 160,
    viewportWidth: vw,
    viewportHeight: vh,
    dir: params.options.dir === 'rtl' ? 'rtl' : 'ltr',
    coords: { x: ev.clientX, y: ev.clientY },
  });

  const menu = document.createElement('div');
  menu.setAttribute('role', 'menu');
  menu.setAttribute('data-pt-context-menu', 'true');
  if (params.options.dir) menu.dir = params.options.dir;
  menu.style.position = 'fixed';
  menu.style.left = `${pos.left}px`;
  menu.style.top = `${pos.top}px`;
  menu.style.maxWidth = `${pos.maxWidth}px`;
  menu.style.maxHeight = `${pos.maxHeight}px`;
  menu.style.overflow = 'auto';
  menu.style.boxSizing = 'border-box';
  menu.style.zIndex = '60';
  menu.style.minWidth = '160px';
  menu.style.padding = '4px';
  menu.style.borderRadius = '6px';
  menu.style.border = '1px solid var(--pd-border, #cbd5e1)';
  menu.style.background = 'var(--pd-surface, #ffffff)';
  menu.style.color = 'var(--pd-text, #0f172a)';
  menu.style.boxShadow = '0 8px 24px rgba(15, 23, 42, 0.16)';
  menu.style.display = 'flex';
  menu.style.flexDirection = 'column';
  menu.style.gap = '2px';

  let closed = false;
  const close = (): void => {
    if (closed) return;
    closed = true;
    menu.remove();
    window.removeEventListener('mousedown', onOutside);
    window.removeEventListener('keydown', onEsc);
    params.onClosed?.();
  };

  for (const item of items) {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.setAttribute('role', 'menuitem');
    btn.dataset.ptMenuItem = item.id;
    btn.disabled = Boolean(item.disabled);
    btn.textContent = item.label;
    btn.style.textAlign = 'left';
    btn.style.padding = '6px 10px';
    btn.style.border = 'none';
    btn.style.borderRadius = '4px';
    btn.style.background = 'transparent';
    btn.style.color = 'inherit';
    btn.style.fontSize = '12px';
    btn.style.cursor = item.disabled ? 'not-allowed' : 'pointer';
    btn.addEventListener('click', () => {
      close();
      item.onSelect(ctx);
    });
    menu.appendChild(btn);
  }

  const onOutside = (e: MouseEvent) => {
    if (!menu.contains(e.target as Node)) {
      close();
    }
  };
  const onEsc = (e: KeyboardEvent) => {
    if (e.key === 'Escape') {
      close();
    }
  };
  window.addEventListener('mousedown', onOutside);
  window.addEventListener('keydown', onEsc);

  document.body.appendChild(menu);
  reclampMountedPopupElement(menu, {
    anchorRect: { left: ev.clientX, right: ev.clientX, top: ev.clientY, bottom: ev.clientY },
    dir: params.options.dir === 'rtl' ? 'rtl' : 'ltr',
    coords: { x: ev.clientX, y: ev.clientY },
  });
  return { menuEl: menu, close };
}

export function renderTablePinnedRecords(
  pinnedRecordsEl: HTMLElement,
  params: {
    columns: TableColumn[];
    hasRemoteModel: boolean;
    pinnedRowKeys: Set<string>;
    findDataRowByKey: (rowKey: string) => { row: TableRow; index: number } | null;
    messages: ResolvedTableMessages;
    currentSignature: string;
  }
): string {
  const records = document.createElement('table');
  const caption = records.createCaption();
  caption.textContent = params.messages.pinnedRecords;
  records.style.cssText =
    'border-collapse:collapse;width:100%;text-align:start;background:var(--pd-surface-subtle, #f1f5f9)';
  const header = records.createTHead().insertRow();
  for (const column of params.columns) {
    const cell = document.createElement('th');
    cell.scope = 'col';
    cell.style.padding = '4px 8px';
    cell.style.textAlign = 'start';
    cell.textContent = column.label ?? column.key;
    header.append(cell);
  }
  const body = records.createTBody();
  if (!params.hasRemoteModel) {
    for (const key of params.pinnedRowKeys) {
      const record = params.findDataRowByKey(key);
      if (!record) continue;
      const row = body.insertRow();
      for (const column of params.columns) {
        const value = getTableCellValue(record.row, column);
        const cell = row.insertCell();
        cell.style.padding = '4px 8px';
        cell.textContent = column.format
          ? column.format(value, record.row)
          : formatTableCellValue(value, column.valueFormat);
      }
    }
  }
  const hidden = !body.rows.length;
  const signature = hidden ? '' : records.outerHTML;
  if (signature === params.currentSignature) return params.currentSignature;
  pinnedRecordsEl.hidden = hidden;
  pinnedRecordsEl.replaceChildren(...(hidden ? [] : [records]));
  return signature;
}

export function renderTablePinnedBottomRows(
  containerEl: HTMLElement,
  params: {
    rows: TableRow[] | undefined;
    visibleCols: TableColumn[];
    activePins: ReadonlyMap<string, 'left' | 'right'>;
    leftOffsets: Map<string, number>;
    rightOffsets: Map<string, number>;
    selectable: boolean;
    selectColWidth: number;
    showRowDragHandle: boolean;
    dragColWidth: number;
    totalWidth: number;
    scrollerClientWidth: number;
    getColumnWidth: (col: TableColumn) => number;
  }
): void {
  const rows = params.rows ?? [];
  if (rows.length === 0) {
    containerEl.style.display = 'none';
    containerEl.innerHTML = '';
    return;
  }

  const trailingFlex = trailingColumnFlex({
    visibleCols: params.visibleCols,
    leftOffsets: params.leftOffsets,
    rightOffsets: params.rightOffsets,
  });

  containerEl.innerHTML = '';
  containerEl.style.display = 'flex';
  containerEl.style.flexDirection = 'column';
  containerEl.style.minWidth = `${Math.max(params.totalWidth, params.scrollerClientWidth)}px`;

  for (const row of rows) {
    const rowEl = document.createElement('div');
    rowEl.setAttribute('role', 'row');
    rowEl.dataset.ptPinnedBottomRow = 'true';
    rowEl.style.cssText =
      'display:flex;align-items:center;height:32px;font-size:12px;font-weight:500;background:var(--pd-surface-subtle, #f8fafc);border-top:1px solid var(--pd-border, #e2e8f0)';

    if (params.showRowDragHandle) {
      const sp = document.createElement('div');
      sp.style.cssText = `width:${params.dragColWidth}px;min-width:${params.dragColWidth}px;flex:0 0 auto`;
      rowEl.appendChild(sp);
    }
    if (params.selectable) {
      const sp = document.createElement('div');
      sp.style.cssText = `width:${params.selectColWidth}px;min-width:${params.selectColWidth}px;flex:0 0 auto`;
      rowEl.appendChild(sp);
    }

    params.visibleCols.forEach((col, idx) => {
      const cell = document.createElement('div');
      cell.setAttribute('role', 'gridcell');
      cell.dataset.ptColKey = col.key;
      const w = params.getColumnWidth(col);
      const isLast = idx === params.visibleCols.length - 1;
      cell.style.width = `${w}px`;
      cell.style.minWidth = `${w}px`;
      cell.style.boxSizing = 'border-box';
      cell.style.flex = isLast ? trailingFlex : '0 0 auto';
      cell.style.padding = '0 10px';
      cell.style.overflow = 'hidden';
      cell.style.textOverflow = 'ellipsis';
      cell.style.whiteSpace = 'nowrap';
      cell.style.textAlign = col.align ?? 'start';

      const val = getTableCellValue(row, col);
      cell.textContent = col.format
        ? col.format(val, row)
        : col.valueFormat
          ? formatTableCellValue(val, col.valueFormat)
          : val === null || val === undefined
            ? ''
            : String(val);
      rowEl.appendChild(cell);
    });

    containerEl.appendChild(rowEl);
  }
}
