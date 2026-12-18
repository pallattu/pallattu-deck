import { formatTableCellValue } from './format.js';
import type { ResolvedTableMessages } from './messages.js';
import { getTableCellValue } from './row-model.js';
import type {
  TableColumn,
  TablePivotDrillRequest,
  TablePivotDrillResult,
} from './types.js';

export interface PivotDrillDialogHandle {
  setLoading: (request: TablePivotDrillRequest) => void;
  setResult: (result: TablePivotDrillResult) => void;
  setError: (request: TablePivotDrillRequest, message: string, onRetry: () => void) => void;
  close: (restoreFocus?: boolean) => void;
}

function formatCell(val: unknown, col: TableColumn): string {
  if (val === null || val === undefined) return '';
  if (col.format) return col.format(val, {});
  if (col.valueFormat) return formatTableCellValue(val, col.valueFormat);
  if (val instanceof Date) return Number.isNaN(val.getTime()) ? '' : val.toISOString();
  return String(val);
}

function formatScopeTitle(req: TablePivotDrillRequest, messages: ResolvedTableMessages): string {
  const parts = [...req.rowDimensions, ...req.columnDimensions].map(
    (d) => `${d.label}: ${d.value === null || d.value === undefined || d.value === '' ? messages.emptyGroup : String(d.value)}`
  );
  if (req.kind === 'grand-total' && parts.length === 0) return messages.pivotDrillGrandTotalLabel;
  if (req.kind === 'grand-total') return `${messages.pivotDrillGrandTotalLabel} (${parts.join(' / ')})`;
  return parts.join(' / ');
}

function collectFilterChips(req: TablePivotDrillRequest, messages: ResolvedTableMessages): string[] {
  const chips: string[] = [];
  for (const d of req.rowDimensions) {
    chips.push(`${d.label}: ${String(d.value ?? messages.emptyGroup)}`);
  }
  for (const d of req.columnDimensions) {
    chips.push(`${d.label}: ${String(d.value ?? messages.emptyGroup)}`);
  }
  if (req.searchQuery) chips.push(`Search: "${req.searchQuery}"`);
  for (const [k, f] of Object.entries(req.columnFilters)) {
    chips.push(`Filter ${k}: ${typeof f === 'string' ? f : f.type}`);
  }
  if (req.filterExpression) chips.push('Expression filter active');
  if (req.excludedRowKeys.length > 0) {
    chips.push(`Excluded keys: ${req.excludedRowKeys.length}`);
  }
  return chips;
}

export function openPivotDrillDialog(params: {
  initialRequest: TablePivotDrillRequest;
  dir?: 'ltr' | 'rtl';
  locale?: string;
  openerEl: HTMLElement | null;
  messages: ResolvedTableMessages;
  onClose: () => void;
}): PivotDrillDialogHandle {
  const { messages, locale } = params;

  const backdrop = document.createElement('div');
  backdrop.dataset.ptPivotDrillBackdrop = 'true';
  backdrop.style.cssText = [
    'position:fixed',
    'inset:0',
    'z-index:87',
    'background:rgba(15, 23, 42, 0.48)',
    'display:flex',
    'align-items:center',
    'justify-content:center',
    'padding:16px',
    'box-sizing:border-box',
  ].join(';');

  const dialog = document.createElement('div');
  dialog.setAttribute('role', 'dialog');
  dialog.setAttribute('aria-modal', 'true');
  dialog.dataset.ptPivotDrillDialog = 'true';
  if (params.dir) dialog.dir = params.dir;
  dialog.style.cssText = [
    'width:min(820px, calc(100vw - 16px))',
    'max-height:calc(100vh - 32px)',
    'display:flex',
    'flex-direction:column',
    'gap:10px',
    'padding:14px',
    'box-sizing:border-box',
    'border-radius:8px',
    'border:1px solid var(--pd-border, #cbd5e1)',
    'background:var(--pd-surface, #ffffff)',
    'color:var(--pd-text, #0f172a)',
    'box-shadow:0 16px 36px rgba(15, 23, 42, 0.24)',
    'font-size:13px',
  ].join(';');

  const hdr = document.createElement('div');
  hdr.style.cssText = 'display:flex;align-items:center;justify-content:space-between;gap:8px';
  const titleEl = document.createElement('h2');
  titleEl.id = 'pt-pivot-drill-title';
  titleEl.style.cssText = 'margin:0;font-size:15px;font-weight:600';
  dialog.setAttribute('aria-labelledby', titleEl.id);

  const closeBtn = document.createElement('button');
  closeBtn.type = 'button';
  closeBtn.className = 'pd-btn';
  closeBtn.dataset.ptPivotDrillClose = 'true';
  closeBtn.textContent = messages.pivotDrillClose;
  closeBtn.style.cssText = 'min-height:28px;min-width:64px;padding:4px 10px';
  hdr.append(titleEl, closeBtn);

  const filtersEl = document.createElement('div');
  filtersEl.dataset.ptPivotDrillFilters = 'true';
  filtersEl.setAttribute('aria-label', messages.pivotDrillFiltersLabel);
  filtersEl.style.cssText = 'display:none;flex-wrap:wrap;gap:6px;font-size:11px';

  const summaryEl = document.createElement('div');
  summaryEl.dataset.ptPivotDrillSummary = 'true';
  summaryEl.setAttribute('role', 'status');
  summaryEl.style.cssText = 'font-size:12px;color:var(--pd-text-muted, #475569)';

  const contentEl = document.createElement('div');
  contentEl.style.cssText =
    'flex:1;min-height:120px;overflow:auto;border:1px solid var(--pd-border, #e2e8f0);border-radius:6px';

  dialog.append(hdr, filtersEl, summaryEl, contentEl);
  backdrop.appendChild(dialog);

  let closed = false;
  const close = (restoreFocus = true): void => {
    if (closed) return;
    closed = true;
    window.removeEventListener('keydown', onKeyDown, true);
    backdrop.remove();
    if (restoreFocus && params.openerEl && params.openerEl.isConnected) {
      params.openerEl.focus();
    }
  };

  const triggerClose = () => {
    close(true);
    params.onClose();
  };

  closeBtn.addEventListener('click', triggerClose);
  backdrop.addEventListener('mousedown', (ev) => {
    if (ev.target === backdrop) triggerClose();
  });
  const onKeyDown = (ev: KeyboardEvent) => {
    if (ev.key === 'Escape') {
      ev.preventDefault();
      ev.stopPropagation();
      triggerClose();
    }
  };
  window.addEventListener('keydown', onKeyDown, true);

  const renderHeaderMeta = (req: TablePivotDrillRequest) => {
    titleEl.textContent = messages.pivotDrillTitle(
      req.measureLabel,
      formatScopeTitle(req, messages)
    );
    const chips = collectFilterChips(req, messages);
    filtersEl.innerHTML = '';
    if (chips.length > 0) {
      filtersEl.style.display = 'flex';
      for (const chipText of chips) {
        const span = document.createElement('span');
        span.style.cssText =
          'padding:2px 8px;border-radius:999px;border:1px solid var(--pd-border, #cbd5e1);background:var(--pd-surface-subtle, #f8fafc)';
        span.textContent = chipText;
        filtersEl.appendChild(span);
      }
    } else {
      filtersEl.style.display = 'none';
    }
  };

  const setLoading = (req: TablePivotDrillRequest) => {
    if (closed) return;
    renderHeaderMeta(req);
    summaryEl.textContent = messages.pivotDrillLoading;
    contentEl.innerHTML = '';
    const loadingDiv = document.createElement('div');
    loadingDiv.dataset.ptPivotDrillLoading = 'true';
    loadingDiv.style.cssText = 'padding:20px;text-align:center;color:var(--pd-text-muted, #64748b)';
    loadingDiv.textContent = messages.pivotDrillLoading;
    contentEl.appendChild(loadingDiv);
  };

  const setError = (req: TablePivotDrillRequest, message: string, onRetry: () => void) => {
    if (closed) return;
    renderHeaderMeta(req);
    summaryEl.textContent = '';
    contentEl.innerHTML = '';
    const box = document.createElement('div');
    box.setAttribute('role', 'alert');
    box.style.cssText =
      'padding:14px;display:flex;align-items:center;justify-content:space-between;gap:10px;background:color-mix(in srgb, #dc2626 10%, var(--pd-surface, #ffffff));color:var(--pd-text, #0f172a)';
    const msgSpan = document.createElement('span');
    msgSpan.textContent = message;
    const retryBtn = document.createElement('button');
    retryBtn.type = 'button';
    retryBtn.className = 'pd-btn';
    retryBtn.dataset.ptPivotDrillRetry = 'true';
    retryBtn.textContent = messages.pivotDrillRetry;
    retryBtn.style.cssText = 'min-height:28px;padding:4px 10px';
    retryBtn.addEventListener('click', onRetry);
    box.append(msgSpan, retryBtn);
    contentEl.appendChild(box);
  };

  const setResult = (res: TablePivotDrillResult) => {
    if (closed) return;
    renderHeaderMeta(res.request);
    const totalCount = res.totalRows ?? res.rows.length;
    const countText = totalCount.toLocaleString(locale);
    const aggText =
      res.recomputedAggregate !== null && Number.isFinite(res.recomputedAggregate)
        ? res.recomputedAggregate.toLocaleString(locale)
        : '';
    summaryEl.textContent = messages.pivotDrillSummary(countText, aggText);

    contentEl.innerHTML = '';
    if (res.rows.length === 0) {
      const emptyEl = document.createElement('div');
      emptyEl.style.cssText = 'padding:20px;text-align:center;color:var(--pd-text-muted, #64748b)';
      emptyEl.textContent = messages.pivotDrillEmpty;
      contentEl.appendChild(emptyEl);
      return;
    }

    const tbl = document.createElement('table');
    tbl.dataset.ptPivotDrillTable = 'true';
    tbl.style.cssText = 'width:100%;border-collapse:collapse;font-size:12px;text-align:start';
    const thRow = tbl.createTHead().insertRow();
    for (const col of res.columns) {
      const th = document.createElement('th');
      th.scope = 'col';
      th.textContent = col.label ?? col.key;
      th.style.cssText =
        'padding:6px 8px;border-bottom:1px solid var(--pd-border, #e2e8f0);background:var(--pd-surface-subtle, #f8fafc);position:sticky;top:0;white-space:nowrap';
      thRow.appendChild(th);
    }
    const tb = tbl.createTBody();
    for (const row of res.rows) {
      const tr = tb.insertRow();
      for (const col of res.columns) {
        const td = tr.insertCell();
        td.style.cssText = 'padding:5px 8px;border-bottom:1px solid var(--pd-border, #e2e8f0)';
        td.textContent = formatCell(getTableCellValue(row, col), col);
      }
    }
    contentEl.appendChild(tbl);
  };

  renderHeaderMeta(params.initialRequest);
  document.body.appendChild(backdrop);
  closeBtn.focus();

  return { setLoading, setResult, setError, close };
}
