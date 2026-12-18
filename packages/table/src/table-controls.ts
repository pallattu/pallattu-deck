import { formatTableCellValue } from './format.js';
import type { ResolvedTableMessages } from './messages.js';
import { clampViewportPopupPosition } from './popup-position.js';
import { applyPinnedBodyCellStyle } from './render-body-extras.js';
import type { PivotResultLike } from './table-controls-types.js';
import { computeColumnTotals } from './row-model.js';
import type {
  TableColumn,
  TableOptions,
  TablePaginationInfo,
  TablePinPosition,
  TablePivotConfig,
  TableRow,
} from './types.js';

export interface TableControlsState {
  options: TableOptions;
  messages: ResolvedTableMessages;
  searchQuery: string;
  findQuery: string;
  findReplaceOpen?: boolean;
  columns: TableColumn[];
  columnOrder: string[];
  hiddenColumns: Set<string>;
  pinnedColumns: Map<string, 'left' | 'right'>;
  pinnedRowKeys: Set<string>;
  hasRemoteModel: boolean;
  pivotPanelOpen: boolean;
  pivotActive: boolean;
  countEl: HTMLElement;
  summaryEl: HTMLElement;
  rowActionStatus: HTMLElement;
  selectedCount?: number;
}

export interface TableControlsCallbacks {
  onSearchInput: (query: string) => void;
  onFindQueryChange: (query: string) => void;
  getFindIndex: () => number;
  onFindNext: () => void;
  onFindPrevious: () => void;
  onToggleFindReplace?: () => void;
  onFocusScroller: () => void;
  onToggleFocusedRowPin: () => void;
  onMoveFocusedRow: (direction: 'up' | 'down') => void;
  onClearPinnedRows: () => void;
  onFitColumnsToContent: () => void;
  onFitColumnsToViewport: () => void;
  onSetColumnVisibility: (key: string, visible: boolean) => void;
  onMoveColumn: (key: string, toIndex: number) => void;
  onSetColumnPin: (key: string, pin: TablePinPosition) => void;
  onTogglePivotPanel: () => boolean;
  onOpenCalculatedColumns: () => void;
  onAddRow?: () => void;
  onDeleteSelectedRows?: () => void;
  onOpenEditHistory?: () => void;
  onDownloadCsv: () => void;
}

export interface TableControlsElements {
  searchInputEl: HTMLInputElement | null;
  findStatusEl: HTMLElement | null;
  rowActionButtons: HTMLButtonElement[];
  deleteSelectedBtn: HTMLButtonElement | null;
}

export function renderTableControls(
  controlsEl: HTMLElement,
  state: TableControlsState,
  callbacks: TableControlsCallbacks
): TableControlsElements {
  controlsEl.innerHTML = '';
  const rowActionButtons: HTMLButtonElement[] = [];
  let searchInputEl: HTMLInputElement | null = null;
  let findStatusEl: HTMLElement | null = null;

  const { options, messages } = state;
  const showSearch = options.searchable ?? true;
  const showExport = options.exportable ?? true;

  const left = document.createElement('div');
  left.style.display = 'flex';
  left.style.alignItems = 'center';
  left.style.gap = '8px';
  left.style.flexWrap = 'wrap';
  left.style.minWidth = '0';
  left.style.maxWidth = '100%';
  left.style.flex = '1 1 180px';

  if (showSearch) {
    const input = document.createElement('input');
    input.type = 'search';
    input.placeholder = messages.searchPlaceholder;
    input.setAttribute('aria-label', messages.searchPlaceholder);
    input.value = state.searchQuery;
    input.style.padding = '4px 8px';
    input.style.borderRadius = '5px';
    input.style.border = '1px solid var(--pd-border, #cbd5e1)';
    input.style.background = 'var(--pd-surface, #ffffff)';
    input.style.color = 'var(--pd-text, #0f172a)';
    input.style.fontSize = '12px';
    input.style.flex = '1 1 130px';
    input.style.minWidth = '0';
    input.style.maxWidth = '200px';
    input.style.boxSizing = 'border-box';
    input.addEventListener('input', () => {
      callbacks.onSearchInput(input.value.trim().toLowerCase());
    });
    searchInputEl = input;
    left.appendChild(input);
  }

  if (options.findable) {
    const input = document.createElement('input');
    input.type = 'search';
    input.setAttribute('data-pt-find-input', 'true');
    input.setAttribute('aria-label', messages.findLabel);
    input.placeholder = messages.findPlaceholder;
    input.value = state.findQuery;
    input.style.padding = '4px 8px';
    input.style.borderRadius = '5px';
    input.style.border = '1px solid var(--pd-border, #cbd5e1)';
    input.style.background = 'var(--pd-surface, #ffffff)';
    input.style.color = 'var(--pd-text, #0f172a)';
    input.style.fontSize = '12px';
    input.style.flex = '1 1 120px';
    input.style.minWidth = '0';
    input.style.maxWidth = '170px';
    input.style.boxSizing = 'border-box';
    const status = document.createElement('span');
    status.setAttribute('data-pt-find-status', 'true');
    status.setAttribute('role', 'status');
    status.setAttribute('aria-live', 'polite');
    status.style.fontSize = '12px';
    status.style.color = 'var(--pd-text-muted, #64748b)';
    status.style.minWidth = '56px';
    findStatusEl = status;
    input.addEventListener('input', () => {
      callbacks.onFindQueryChange(input.value);
    });
    input.addEventListener('keydown', (ev) => {
      ev.stopPropagation();
      if (ev.key === 'Enter') {
        ev.preventDefault();
        if (ev.shiftKey) callbacks.onFindPrevious();
        else if (callbacks.getFindIndex() < 0) callbacks.onFindQueryChange(input.value);
        else callbacks.onFindNext();
      } else if (ev.key === 'Escape') {
        input.value = '';
        callbacks.onFindQueryChange('');
        callbacks.onFocusScroller();
      }
    });
    left.append(input, status);
    if (!state.hasRemoteModel && !state.pivotActive && callbacks.onToggleFindReplace) {
      const replaceBtn = document.createElement('button');
      replaceBtn.type = 'button';
      replaceBtn.className = 'pd-btn';
      replaceBtn.dataset.ptReplaceToggle = 'true';
      replaceBtn.setAttribute('aria-expanded', String(Boolean(state.findReplaceOpen)));
      replaceBtn.textContent = messages.replaceToggle;
      replaceBtn.addEventListener('click', () => callbacks.onToggleFindReplace?.());
      left.append(replaceBtn);
    }
  }

  left.append(state.countEl, state.summaryEl);
  controlsEl.appendChild(left);

  const right = document.createElement('div');
  right.style.display = 'flex';
  right.style.alignItems = 'center';
  right.style.gap = '6px';
  right.style.flexWrap = 'wrap';
  right.style.minWidth = '0';
  right.style.maxWidth = '100%';

  if (options.rowActions && !state.hasRemoteModel) {
    const actions: Array<[string, () => void]> = [
      [messages.pinRow, callbacks.onToggleFocusedRowPin],
      [messages.moveRowUp, () => callbacks.onMoveFocusedRow('up')],
      [messages.moveRowDown, () => callbacks.onMoveFocusedRow('down')],
      [messages.clearPins, callbacks.onClearPinnedRows],
    ];
    for (const [label, action] of actions) {
      const button = document.createElement('button');
      button.type = 'button';
      button.textContent = label;
      button.addEventListener('click', action);
      rowActionButtons.push(button);
    }
    right.append(...rowActionButtons, state.rowActionStatus);
  }

  if (state.columns.length > 0) {
    const details = document.createElement('details');
    details.style.position = 'relative';

    const summary = document.createElement('summary');
    summary.className = 'pd-btn';
    summary.textContent = messages.columns;
    summary.style.listStyle = 'none';
    summary.style.padding = '4px 10px';
    summary.style.fontSize = '12px';

    const menu = document.createElement('div');
    menu.dataset.ptColumnsMenu = 'true';
    menu.style.position = 'fixed';
    menu.style.left = '8px';
    menu.style.top = '8px';
    menu.style.zIndex = '65';
    menu.style.minWidth = '180px';
    menu.style.maxWidth = 'calc(100vw - 16px)';
    menu.style.maxHeight = 'calc(100vh - 16px)';
    menu.style.overflow = 'auto';
    menu.style.boxSizing = 'border-box';
    menu.style.padding = '8px';
    menu.style.borderRadius = '6px';
    menu.style.border = '1px solid var(--pd-border, #cbd5e1)';
    menu.style.background = 'var(--pd-surface, #ffffff)';
    menu.style.boxShadow = '0 6px 18px rgba(15, 23, 42, 0.16)';
    menu.style.display = 'flex';
    menu.style.flexDirection = 'column';
    menu.style.gap = '6px';

    details.addEventListener('toggle', () => {
      if (!details.open) return;
      const vw = typeof window !== 'undefined' ? window.innerWidth : 1024;
      const vh = typeof window !== 'undefined' ? window.innerHeight : 768;
      const pos = clampViewportPopupPosition({
        anchorRect: summary.getBoundingClientRect(),
        preferredWidth: 240,
        preferredHeight: 320,
        viewportWidth: vw,
        viewportHeight: vh,
        dir: options.dir === 'rtl' ? 'rtl' : 'ltr',
      });
      menu.style.left = `${pos.left}px`;
      menu.style.top = `${pos.top}px`;
      menu.style.maxWidth = `${pos.maxWidth}px`;
      menu.style.maxHeight = `${pos.maxHeight}px`;
    });

    const content = document.createElement('button');
    content.type = 'button';
    content.textContent = messages.fitToContent;
    content.addEventListener('click', callbacks.onFitColumnsToContent);
    const viewport = document.createElement('button');
    viewport.type = 'button';
    viewport.textContent = messages.fitToViewport;
    viewport.addEventListener('click', callbacks.onFitColumnsToViewport);
    menu.append(content, viewport);

    const byKey = new Map(state.columns.map((c) => [c.key, c]));
    state.columnOrder.forEach((colKey, idx) => {
      const col = byKey.get(colKey);
      if (!col) return;

      const row = document.createElement('div');
      row.style.display = 'flex';
      row.style.alignItems = 'center';
      row.style.justifyContent = 'space-between';
      row.style.gap = '6px';

      const item = document.createElement('label');
      item.style.display = 'flex';
      item.style.alignItems = 'center';
      item.style.gap = '6px';
      item.style.fontSize = '12px';
      item.style.cursor = 'pointer';
      item.style.flex = '1';

      const chk = document.createElement('input');
      chk.type = 'checkbox';
      chk.checked = !state.hiddenColumns.has(col.key);
      chk.disabled = Boolean(col.lockVisible);
      chk.addEventListener('change', () => {
        callbacks.onSetColumnVisibility(col.key, chk.checked);
      });

      const text = document.createElement('span');
      text.textContent = col.label ?? col.key;
      item.append(chk, text);

      const actions = document.createElement('div');
      actions.style.display = 'flex';
      actions.style.gap = '4px';

      const upBtn = document.createElement('button');
      upBtn.type = 'button';
      upBtn.textContent = '↑';
      upBtn.title =
        options.dir === 'rtl'
          ? messages.moveColumnRight(col.label ?? col.key)
          : messages.moveColumnLeft(col.label ?? col.key);
      upBtn.setAttribute('aria-label', upBtn.title);
      upBtn.disabled = idx === 0 || Boolean(col.lockPosition);
      upBtn.style.cssText = 'font-size:11px;min-width:24px;min-height:24px;padding:2px 6px';
      upBtn.addEventListener('click', () => callbacks.onMoveColumn(col.key, idx - 1));

      const downBtn = document.createElement('button');
      downBtn.type = 'button';
      downBtn.textContent = '↓';
      downBtn.title =
        options.dir === 'rtl'
          ? messages.moveColumnLeft(col.label ?? col.key)
          : messages.moveColumnRight(col.label ?? col.key);
      downBtn.setAttribute('aria-label', downBtn.title);
      downBtn.disabled = idx === state.columnOrder.length - 1 || Boolean(col.lockPosition);
      downBtn.style.cssText = 'font-size:11px;min-width:24px;min-height:24px;padding:2px 6px';
      downBtn.addEventListener('click', () => callbacks.onMoveColumn(col.key, idx + 1));

      const pinBtn = document.createElement('button');
      pinBtn.type = 'button';
      const curPin = state.pinnedColumns.get(col.key);
      pinBtn.textContent =
        curPin === 'left' ? messages.pinLeft : curPin === 'right' ? messages.pinRight : '·';
      pinBtn.title = messages.cycleColumnPin;
      pinBtn.setAttribute('aria-label', pinBtn.title);
      pinBtn.disabled = Boolean(col.lockPinned);
      pinBtn.style.cssText = 'font-size:11px;min-width:24px;min-height:24px;padding:2px 6px';
      pinBtn.addEventListener('click', () => {
        const nextPin: TablePinPosition =
          curPin === undefined ? 'left' : curPin === 'left' ? 'right' : false;
        callbacks.onSetColumnPin(col.key, nextPin);
      });

      actions.append(upBtn, downBtn, pinBtn);
      row.append(item, actions);
      menu.appendChild(row);
    });

    details.append(summary, menu);
    right.appendChild(details);
  }

  if (options.pivotable && !state.hasRemoteModel) {
    const pivotBtn = document.createElement('button');
    pivotBtn.type = 'button';
    pivotBtn.className = 'pd-btn';
    pivotBtn.dataset.ptPivotToggle = 'true';
    pivotBtn.setAttribute('aria-expanded', String(state.pivotPanelOpen));
    pivotBtn.textContent = messages.pivotToggle;
    if (state.pivotActive) {
      pivotBtn.style.borderColor = 'var(--pd-accent, #2563eb)';
      pivotBtn.style.color = 'var(--pd-accent, #2563eb)';
    }
    pivotBtn.addEventListener('click', () => {
      const nextOpen = callbacks.onTogglePivotPanel();
      pivotBtn.setAttribute('aria-expanded', String(nextOpen));
      pivotBtn.focus();
    });
    right.append(pivotBtn);
  }

  if (options.editableCalculatedColumns && !options.remoteRowSource) {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'pd-btn';
    button.dataset.ptCalculatedColumns = 'true';
    button.textContent = messages.calculatedColumns;
    button.addEventListener('click', callbacks.onOpenCalculatedColumns);
    right.append(button);
  }

  if (options.allowRowAdd && !state.hasRemoteModel && callbacks.onAddRow) {
    const addBtn = document.createElement('button');
    addBtn.type = 'button';
    addBtn.className = 'pd-btn';
    addBtn.dataset.ptAddRow = 'true';
    addBtn.textContent = `+ ${messages.addRow}`;
    addBtn.addEventListener('click', callbacks.onAddRow);
    right.append(addBtn);
  }

  let deleteSelectedBtn: HTMLButtonElement | null = null;
  if (options.allowRowDelete && !state.hasRemoteModel && callbacks.onDeleteSelectedRows) {
    deleteSelectedBtn = document.createElement('button');
    deleteSelectedBtn.type = 'button';
    deleteSelectedBtn.className = 'pd-btn';
    deleteSelectedBtn.dataset.ptDeleteRows = 'true';
    deleteSelectedBtn.textContent = messages.deleteSelectedRows;
    deleteSelectedBtn.disabled = (state.selectedCount ?? 0) === 0;
    deleteSelectedBtn.addEventListener('click', callbacks.onDeleteSelectedRows);
    right.append(deleteSelectedBtn);
  }
  if (!options.rowActions && (options.allowRowAdd || options.allowRowDelete) && !state.hasRemoteModel) {
    state.rowActionStatus.style.cssText = 'position:absolute;width:1px;height:1px;overflow:hidden;clip-path:inset(50%)';
    right.append(state.rowActionStatus);
  }

  if (options.editHistory && !state.hasRemoteModel && callbacks.onOpenEditHistory) {
    const historyBtn = document.createElement('button');
    historyBtn.type = 'button';
    historyBtn.className = 'pd-btn';
    historyBtn.dataset.ptEditHistoryToggle = 'true';
    historyBtn.textContent = messages.editHistoryToggle;
    historyBtn.addEventListener('click', callbacks.onOpenEditHistory);
    right.append(historyBtn);
  }

  if (showExport) {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'pd-btn';
    btn.dataset.ptExportCsv = 'true';
    btn.textContent = messages.exportCsv;
    btn.title = messages.exportCsvDescription;
    btn.setAttribute('aria-description', messages.exportCsvDescription);
    btn.style.padding = '4px 10px';
    btn.style.fontSize = '12px';
    btn.addEventListener('click', callbacks.onDownloadCsv);
    right.appendChild(btn);
  }

  controlsEl.appendChild(right);
  return { searchInputEl, findStatusEl, rowActionButtons, deleteSelectedBtn };
}

export function renderTablePagination(
  paginationEl: HTMLElement,
  info: TablePaginationInfo,
  options: TableOptions,
  messages: ResolvedTableMessages,
  formatCount: (count: number) => string,
  callbacks: {
    onSetPage: (page: number) => void;
    onSetPageSize: (pageSize: number) => void;
  }
): void {
  if (!info.enabled) {
    paginationEl.style.display = 'none';
    paginationEl.innerHTML = '';
    return;
  }

  paginationEl.style.display = 'flex';
  const focusedControl = paginationEl.contains(document.activeElement)
    ? (document.activeElement as HTMLElement).dataset.ptPageControl
    : undefined;
  paginationEl.innerHTML = '';

  const left = document.createElement('span');
  const startRow = info.totalRows === 0 ? 0 : info.page * info.pageSize + 1;
  const endRow = Math.min(info.totalRows, (info.page + 1) * info.pageSize);
  left.textContent = messages.paginationSummary(
    formatCount(startRow),
    formatCount(endRow),
    formatCount(info.totalRows),
    formatCount(info.page + 1),
    formatCount(info.totalPages)
  );

  const right = document.createElement('div');
  right.style.display = 'flex';
  right.style.alignItems = 'center';
  right.style.flexWrap = 'wrap';
  right.style.minWidth = '0';
  right.style.maxWidth = '100%';
  right.style.gap = '6px';

  const sizeOpts =
    typeof options.pagination === 'object' && Array.isArray(options.pagination?.pageSizeOptions)
      ? options.pagination.pageSizeOptions
      : [25, 50, 100, 250];
  const sizeSelect = document.createElement('select');
  sizeSelect.dataset.ptPageControl = 'size';
  sizeSelect.setAttribute('aria-label', messages.rowsPerPage);
  sizeSelect.style.padding = '3px 6px';
  sizeSelect.style.fontSize = '12px';
  sizeSelect.style.borderRadius = '4px';
  sizeSelect.style.border = '1px solid var(--pd-border, #cbd5e1)';
  sizeSelect.style.background = 'var(--pd-surface, #ffffff)';
  sizeSelect.style.color = 'var(--pd-text, #0f172a)';
  for (const sz of sizeOpts) {
    const opt = document.createElement('option');
    opt.value = String(sz);
    opt.textContent = messages.pageSize(formatCount(sz));
    if (sz === info.pageSize) opt.selected = true;
    sizeSelect.appendChild(opt);
  }
  sizeSelect.addEventListener('change', () => callbacks.onSetPageSize(Number(sizeSelect.value)));

  const prevBtn = document.createElement('button');
  prevBtn.type = 'button';
  prevBtn.dataset.ptPageControl = 'prev';
  prevBtn.className = 'pd-btn';
  prevBtn.textContent = messages.previousPage;
  prevBtn.disabled = info.page <= 0;
  prevBtn.addEventListener('click', () => callbacks.onSetPage(info.page - 1));

  const nextBtn = document.createElement('button');
  nextBtn.type = 'button';
  nextBtn.dataset.ptPageControl = 'next';
  nextBtn.className = 'pd-btn';
  nextBtn.textContent = messages.nextPage;
  nextBtn.disabled = info.page >= info.totalPages - 1;
  nextBtn.addEventListener('click', () => callbacks.onSetPage(info.page + 1));

  right.append(sizeSelect, prevBtn, nextBtn);
  paginationEl.append(left, right);
  if (focusedControl === 'size') sizeSelect.focus();
  else if (focusedControl === 'prev' || focusedControl === 'next') {
    const requested = focusedControl === 'prev' ? prevBtn : nextBtn;
    const other = focusedControl === 'prev' ? nextBtn : prevBtn;
    if (!requested.disabled) requested.focus();
    else if (!other.disabled) other.focus();
    else sizeSelect.focus();
  }
}

export function renderTableTotalsRow(
  totalsEl: HTMLElement,
  params: {
    pivotActive: boolean;
    pivotConfig: TablePivotConfig | null;
    pivotResult: PivotResultLike | null;
    pinnedTotals: boolean;
    hasRemoteModel: boolean;
    remoteAggs: Record<string, number> | null;
    remoteTotalRows: number;
    processedRows: TableRow[];
    visibleCols: TableColumn[];
    activePins: ReadonlyMap<string, 'left' | 'right'>;
    selectable: boolean;
    selectColWidth: number;
    dragColWidth?: number;
    totalWidth: number;
    scrollerClientWidth: number;
    getColumnWidth: (col: TableColumn) => number;
    formatCount: (count: number) => string;
    messages: ResolvedTableMessages;
    pivotDrillableCols?: ReadonlySet<string>;
    onDrillGrandTotal?: (columnKey: string, openerEl: HTMLElement) => void;
  }
): void {
  totalsEl.innerHTML = '';
  const showTotals = params.pivotActive
    ? params.pivotConfig?.showGrandTotals !== false
    : params.pinnedTotals;
  if (!showTotals) {
    totalsEl.style.display = 'none';
    return;
  }
  if (params.hasRemoteModel && !params.remoteAggs) {
    totalsEl.style.display = 'none';
    return;
  }
  const totals =
    params.pivotActive && params.pivotResult
      ? params.pivotResult.grandTotals
      : params.remoteAggs ?? computeColumnTotals(params.processedRows, params.visibleCols);
  const totalCount = params.hasRemoteModel
    ? params.remoteTotalRows
    : params.pivotActive && params.pivotResult
      ? params.pivotResult.dataRowCount
      : params.processedRows.length;

  const leftOffsets = new Map<string, number>();
  let leftOffset = (params.dragColWidth ?? 0) + (params.selectable ? params.selectColWidth : 0);
  for (const col of params.visibleCols) {
    if (params.activePins.get(col.key) === 'left') {
      leftOffsets.set(col.key, leftOffset);
      leftOffset += params.getColumnWidth(col);
    }
  }
  const rightOffsets = new Map<string, number>();
  let rightOffset = 0;
  for (let i = params.visibleCols.length - 1; i >= 0; i--) {
    const col = params.visibleCols[i]!;
    if (params.activePins.get(col.key) === 'right') {
      rightOffsets.set(col.key, rightOffset);
      rightOffset += params.getColumnWidth(col);
    }
  }
  const totalsBg = 'var(--pd-surface-subtle, #f1f5f9)';

  totalsEl.style.display = 'flex';
  totalsEl.style.minWidth = `${Math.max(params.totalWidth, params.scrollerClientWidth)}px`;

  if ((params.dragColWidth ?? 0) > 0) {
    const dsp = document.createElement('div');
    dsp.style.width = `${params.dragColWidth}px`;
    dsp.style.minWidth = `${params.dragColWidth}px`;
    dsp.style.flex = '0 0 auto';
    if (leftOffsets.size > 0) {
      dsp.style.position = 'sticky';
      dsp.style.insetInlineStart = '0px';
      dsp.style.zIndex = '1';
      dsp.style.background = totalsBg;
    }
    totalsEl.appendChild(dsp);
  }

  if (params.selectable) {
    const sp = document.createElement('div');
    sp.style.width = `${params.selectColWidth}px`;
    sp.style.minWidth = `${params.selectColWidth}px`;
    sp.style.flex = '0 0 auto';
    if (leftOffsets.size > 0) {
      sp.style.position = 'sticky';
      sp.style.insetInlineStart = `${params.dragColWidth ?? 0}px`;
      sp.style.zIndex = '1';
      sp.style.background = totalsBg;
    }
    totalsEl.appendChild(sp);
  }

  params.visibleCols.forEach((col, idx) => {
    const cell = document.createElement('div');
    cell.setAttribute('role', 'gridcell');
    cell.dataset.ptTotalCol = col.key;
    const w = params.getColumnWidth(col);
    cell.style.width = `${w}px`;
    cell.style.minWidth = `${w}px`;
    cell.style.boxSizing = 'border-box';
    cell.style.flex =
      idx === params.visibleCols.length - 1 &&
      !params.activePins.has(col.key) &&
      col.maxWidth === undefined
        ? '1 0 auto'
        : '0 0 auto';
    cell.style.padding = '0 10px';
    cell.style.overflow = 'hidden';
    cell.style.textOverflow = 'ellipsis';
    cell.style.whiteSpace = 'nowrap';
    cell.style.textAlign = col.align ?? 'start';
    applyPinnedBodyCellStyle(cell, col.key, leftOffsets, rightOffsets, totalsBg, 'var(--pd-border, #cbd5e1)');

    if (idx === 0 && !(col.key in totals)) {
      cell.textContent = params.messages.totals(params.formatCount(totalCount));
    } else if (col.key in totals) {
      const val = totals[col.key]!;
      const isCountAgg = col.aggFunc === 'count' || col.aggFunc === 'countDistinct';
      cell.textContent = isCountAgg
        ? params.formatCount(val)
        : col.format
          ? col.format(val, {})
          : col.valueFormat
            ? formatTableCellValue(val, col.valueFormat)
            : params.formatCount(val);
      if (params.pivotActive && params.pivotDrillableCols?.has(col.key) && params.onDrillGrandTotal) {
        cell.dataset.ptTotalDrill = 'true';
        cell.tabIndex = 0;
        cell.setAttribute('role', 'button');
        cell.title = params.messages.pivotDrillCellHint;
        cell.style.cursor = 'pointer';
        cell.style.textDecoration = 'underline dotted';
        const trigger = () => params.onDrillGrandTotal?.(col.key, cell);
        cell.addEventListener('click', trigger);
        cell.addEventListener('keydown', (ev) => {
          if (ev.key === 'Enter' || ev.key === ' ') {
            ev.preventDefault();
            trigger();
          }
        });
      }
    }
    totalsEl.appendChild(cell);
  });
}
