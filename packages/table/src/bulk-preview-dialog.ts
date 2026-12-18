import type { ResolvedTableMessages } from './messages.js';
import type { TableBulkChangeItem, TableBulkChangeKind, TableBulkChangePreview } from './types.js';

export interface BulkPreviewDialogHandle {
  update: (preview: TableBulkChangePreview) => void;
  close: (restoreFocus?: boolean) => void;
}

function getKindLabel(kind: TableBulkChangeKind, messages: ResolvedTableMessages): string {
  switch (kind) {
    case 'paste':
      return messages.bulkPreviewKindPaste;
    case 'fill-down':
      return messages.bulkPreviewKindFillDown;
    case 'fill-right':
      return messages.bulkPreviewKindFillRight;
    case 'fill-range':
      return messages.bulkPreviewKindFillRange;
  }
}

function formatPreviewValue(val: unknown): string {
  if (val === null || val === undefined) return '';
  if (val instanceof Date) return Number.isNaN(val.getTime()) ? '' : val.toISOString();
  return String(val);
}

/**
 * Renders the accessible bulk-edit validation and diff preview dialog.
 */
export function openBulkPreviewDialog(params: {
  initialPreview: TableBulkChangePreview;
  isBatchMode: boolean;
  dir?: 'ltr' | 'rtl';
  openerEl: HTMLElement | null;
  messages: ResolvedTableMessages;
  onFixValue: (itemId: string, rawValue: string) => void;
  onApply: () => void;
  onCancel: () => void;
}): BulkPreviewDialogHandle {
  let currentPreview = params.initialPreview;
  const editableItemIds = new Set(
    params.initialPreview.items.filter((i) => i.status === 'invalid').map((i) => i.id)
  );
  const { messages, isBatchMode } = params;

  const backdrop = document.createElement('div');
  backdrop.dataset.ptBulkPreviewBackdrop = 'true';
  backdrop.style.cssText = [
    'position:fixed',
    'inset:0',
    'z-index:85',
    'background:rgba(15, 23, 42, 0.45)',
    'display:flex',
    'align-items:center',
    'justify-content:center',
    'padding:16px',
    'box-sizing:border-box',
  ].join(';');

  const dialog = document.createElement('div');
  dialog.setAttribute('role', 'dialog');
  dialog.setAttribute('aria-modal', 'true');
  dialog.dataset.ptBulkPreview = 'true';
  if (params.dir) dialog.dir = params.dir;
  dialog.style.cssText = [
    'width:min(760px, calc(100vw - 16px))',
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

  const titleEl = document.createElement('h2');
  titleEl.id = 'pt-bulk-preview-title';
  titleEl.style.cssText = 'margin:0;font-size:15px;font-weight:600';
  dialog.setAttribute('aria-labelledby', titleEl.id);

  const summaryEl = document.createElement('div');
  summaryEl.dataset.ptBulkSummary = 'true';
  summaryEl.setAttribute('role', 'status');
  summaryEl.style.cssText = 'font-size:12px;color:var(--pd-text-muted, #475569)';

  const tableWrap = document.createElement('div');
  tableWrap.style.cssText =
    'flex:1;min-height:0;overflow:auto;border:1px solid var(--pd-border, #e2e8f0);border-radius:6px';

  const table = document.createElement('table');
  table.style.cssText = 'width:100%;border-collapse:collapse;font-size:12px;text-align:start';
  const thead = table.createTHead();
  const hRow = thead.insertRow();
  for (const hLabel of [
    messages.bulkPreviewColRecord,
    messages.bulkPreviewColField,
    messages.bulkPreviewColCurrent,
    messages.bulkPreviewColProposed,
    messages.bulkPreviewColStatus,
  ]) {
    const th = document.createElement('th');
    th.scope = 'col';
    th.textContent = hLabel;
    th.style.cssText =
      'padding:6px 8px;text-align:start;background:var(--pd-surface-subtle, #f8fafc);border-bottom:1px solid var(--pd-border, #e2e8f0);position:sticky;top:0';
    hRow.appendChild(th);
  }
  const tbody = table.createTBody();
  tableWrap.appendChild(table);

  const footer = document.createElement('div');
  footer.style.cssText = 'display:flex;justify-content:flex-end;flex-wrap:wrap;gap:8px';

  const cancelBtn = document.createElement('button');
  cancelBtn.type = 'button';
  cancelBtn.className = 'pd-btn';
  cancelBtn.dataset.ptBulkCancel = 'true';
  cancelBtn.textContent = messages.bulkPreviewCancel;
  cancelBtn.style.cssText = 'min-height:28px;min-width:64px;padding:4px 12px';

  const applyBtn = document.createElement('button');
  applyBtn.type = 'button';
  applyBtn.className = 'pd-btn';
  applyBtn.dataset.ptBulkApply = 'true';
  applyBtn.style.cssText =
    'min-height:28px;min-width:64px;padding:4px 12px;background:var(--pd-accent, #2563eb);color:var(--pd-accent-text, #ffffff);border-color:var(--pd-accent, #2563eb)';

  footer.append(cancelBtn, applyBtn);
  dialog.append(titleEl, summaryEl, tableWrap, footer);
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

  cancelBtn.addEventListener('click', () => {
    close(true);
    params.onCancel();
  });

  applyBtn.addEventListener('click', () => {
    if (applyBtn.disabled) return;
    close(true);
    params.onApply();
  });

  backdrop.addEventListener('mousedown', (ev) => {
    if (ev.target === backdrop) {
      close(true);
      params.onCancel();
    }
  });

  const onKeyDown = (ev: KeyboardEvent) => {
    if (ev.key === 'Escape') {
      ev.preventDefault();
      ev.stopPropagation();
      close(true);
      params.onCancel();
    }
  };
  window.addEventListener('keydown', onKeyDown, true);

  const renderStatusCell = (td: HTMLTableCellElement, item: TableBulkChangeItem): void => {
    td.innerHTML = '';
    const badge = document.createElement('span');
    badge.dataset.ptBulkStatus = item.status;
    if (item.status === 'invalid') {
      badge.setAttribute('role', 'alert');
      badge.style.cssText =
        'display:inline-block;padding:2px 6px;border-radius:4px;font-weight:600;border:1px solid #ef4444;background:color-mix(in srgb, #dc2626 14%, var(--pd-surface, #ffffff));color:var(--pd-text, #0f172a)';
      badge.textContent = item.error
        ? `${messages.bulkPreviewStatusInvalid}: ${item.error}`
        : messages.bulkPreviewStatusInvalid;
    } else if (item.status === 'skipped-readonly') {
      badge.style.cssText = 'color:var(--pd-text-muted, #64748b)';
      badge.textContent = messages.bulkPreviewStatusReadOnly;
    } else {
      badge.style.cssText =
        'display:inline-block;padding:2px 6px;border-radius:4px;font-weight:600;border:1px solid #16a34a;background:color-mix(in srgb, #16a34a 14%, var(--pd-surface, #ffffff));color:var(--pd-text, #0f172a)';
      badge.textContent = messages.bulkPreviewStatusValid;
    }
    td.appendChild(badge);
  };

  const renderContent = (preview: TableBulkChangePreview): void => {
    currentPreview = preview;
    titleEl.textContent = messages.bulkPreviewTitle(getKindLabel(preview.kind, messages));
    summaryEl.textContent = messages.bulkPreviewSummary(
      preview.affectedRowKeys.length,
      preview.validCount,
      preview.invalidCount,
      preview.skippedReadOnlyCount
    );

    const activeEl = document.activeElement as HTMLElement | null;
    const activeFixId = activeEl?.dataset?.ptBulkFixInput ?? null;
    const selStart = activeEl instanceof HTMLInputElement ? activeEl.selectionStart : null;
    const selEnd = activeEl instanceof HTMLInputElement ? activeEl.selectionEnd : null;

    const existingRows = new Map<string, HTMLTableRowElement>();
    for (const tr of Array.from(tbody.rows)) {
      const id = tr.dataset.ptBulkItemId;
      if (id) existingRows.set(id, tr);
    }

    if (existingRows.size === 0) {
      for (const item of preview.items) {
        const tr = tbody.insertRow();
        tr.dataset.ptBulkItemId = item.id;
        const rkTd = tr.insertCell();
        rkTd.textContent = item.rowKey;
        rkTd.style.padding = '6px 8px';

        const colTd = tr.insertCell();
        colTd.textContent = item.columnLabel;
        colTd.style.padding = '6px 8px';

        const oldTd = tr.insertCell();
        oldTd.textContent = formatPreviewValue(item.oldValue);
        oldTd.style.padding = '6px 8px';

        const propTd = tr.insertCell();
        propTd.style.padding = '6px 8px';
        if (item.status === 'invalid' || editableItemIds.has(item.id)) {
          editableItemIds.add(item.id);
          const input = document.createElement('input');
          input.type = 'text';
          input.dataset.ptBulkFixInput = item.id;
          input.value = item.rawInput ?? formatPreviewValue(item.proposedValue);
          input.setAttribute('aria-label', messages.bulkPreviewFixLabel(item.rowKey, item.columnLabel));
          input.setAttribute('aria-invalid', item.status === 'invalid' ? 'true' : 'false');
          input.style.cssText =
            'width:100%;min-width:90px;box-sizing:border-box;padding:3px 6px;border-radius:4px;border:1px solid var(--pd-border, #cbd5e1);background:var(--pd-surface, #ffffff);color:var(--pd-text, #0f172a)';
          input.addEventListener('input', () => {
            params.onFixValue(item.id, input.value);
          });
          propTd.appendChild(input);
        } else {
          propTd.textContent = formatPreviewValue(item.proposedValue);
        }

        const statusTd = tr.insertCell();
        statusTd.style.padding = '6px 8px';
        renderStatusCell(statusTd, item);
      }
    } else {
      for (const item of preview.items) {
        const tr = existingRows.get(item.id);
        if (!tr) continue;
        const propCell = tr.cells[3];
        const statusCell = tr.cells[4];
        const input = propCell?.querySelector<HTMLInputElement>('[data-pt-bulk-fix-input]');
        if (input) {
          input.setAttribute('aria-invalid', item.status === 'invalid' ? 'true' : 'false');
          const desired = item.rawInput ?? formatPreviewValue(item.proposedValue);
          if (document.activeElement !== input && input.value !== desired) {
            input.value = desired;
          }
        }
        if (statusCell) renderStatusCell(statusCell, item);
      }
    }

    const rowCount = preview.validRowKeys.length;
    applyBtn.disabled = rowCount === 0;
    applyBtn.textContent = isBatchMode
      ? messages.bulkPreviewStageValid(rowCount)
      : messages.bulkPreviewApplyValid(rowCount);

    if (activeFixId) {
      const nextInput = dialog.querySelector<HTMLInputElement>(`[data-pt-bulk-fix-input="${activeFixId}"]`);
      if (nextInput && document.activeElement !== nextInput) {
        nextInput.focus();
        if (selStart !== null && selEnd !== null) {
          try {
            nextInput.setSelectionRange(selStart, selEnd);
          } catch {
            // Selection range not supported on all input configurations
          }
        }
      }
    }
  };

  renderContent(currentPreview);
  document.body.appendChild(backdrop);

  const firstFix = dialog.querySelector<HTMLElement>('[data-pt-bulk-fix-input]');
  if (firstFix) firstFix.focus();
  else applyBtn.focus();

  return {
    update: (nextPreview) => {
      if (!closed) renderContent(nextPreview);
    },
    close,
  };
}
