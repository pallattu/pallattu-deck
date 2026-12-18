import type { ResolvedTableMessages } from './messages.js';
import type { TableEditHistoryEntry, TableEditHistoryStatus } from './types.js';

export interface EditHistoryDialogHandle {
  update: (entries: TableEditHistoryEntry[]) => void;
  close: (restoreFocus?: boolean) => void;
}

export interface OpenEditHistoryDialogParams {
  rootEl: HTMLElement;
  entries: TableEditHistoryEntry[];
  messages: ResolvedTableMessages;
  restoreFocusTo?: HTMLElement | null;
  onJumpToCell: (rowKey: string, columnKey: string) => void;
  onUndoBatch: (entryId: string) => Promise<boolean>;
  onClosed?: () => void;
}

function getStatusLabel(status: TableEditHistoryStatus, messages: ResolvedTableMessages): string {
  switch (status) {
    case 'committed':
      return messages.editHistoryStatusCommitted;
    case 'pending-save':
      return messages.editHistoryStatusPending;
    case 'failed':
      return messages.editHistoryStatusFailed;
    case 'undone':
      return messages.editHistoryStatusUndone;
  }
}

function formatHistoryValue(val: unknown): string {
  if (val === null || val === undefined || val === '') return '(blank)';
  if (val instanceof Date) return val.toISOString().slice(0, 10);
  return String(val);
}

/**
 * Opens an accessible modal dialog reviewing recent cell/batch edits, pending saves,
 * failed saves, redacted fields, navigation links, and eligible batch undo controls.
 */
export function openEditHistoryDialog(
  params: OpenEditHistoryDialogParams
): EditHistoryDialogHandle {
  const { rootEl, messages, restoreFocusTo } = params;

  const backdrop = document.createElement('div');
  backdrop.dataset.ptEditHistoryDialog = 'true';
  backdrop.setAttribute('role', 'dialog');
  backdrop.setAttribute('aria-modal', 'true');
  backdrop.setAttribute('aria-label', messages.editHistoryTitle);
  backdrop.style.cssText =
    'position:fixed;inset:0;z-index:85;display:flex;align-items:center;justify-content:center;padding:16px;background:rgba(15,23,42,0.45);box-sizing:border-box';

  const card = document.createElement('div');
  card.style.cssText = [
    'width:min(620px, 100%)',
    'max-height:85vh',
    'overflow:auto',
    'display:flex',
    'flex-direction:column',
    'gap:10px',
    'padding:16px',
    'border-radius:8px',
    'border:1px solid var(--pd-border, #cbd5e1)',
    'background:var(--pd-surface, #ffffff)',
    'color:var(--pd-text, #0f172a)',
    'box-shadow:0 18px 40px rgba(15,23,42,0.22)',
    'box-sizing:border-box',
    'font-size:13px',
  ].join(';');

  const header = document.createElement('div');
  header.style.cssText = 'display:flex;align-items:center;justify-content:space-between;gap:8px';
  const titleEl = document.createElement('h3');
  titleEl.style.cssText = 'margin:0;font-size:15px;font-weight:600';
  titleEl.textContent = messages.editHistoryTitle;

  const closeBtn = document.createElement('button');
  closeBtn.type = 'button';
  closeBtn.className = 'pd-btn';
  closeBtn.dataset.ptEditHistoryClose = 'true';
  closeBtn.textContent = messages.editHistoryClose;
  header.append(titleEl, closeBtn);

  const listEl = document.createElement('div');
  listEl.dataset.ptEditHistoryList = 'true';
  listEl.style.cssText = 'display:flex;flex-direction:column;gap:8px';

  card.append(header, listEl);
  backdrop.appendChild(card);

  const renderEntries = (entries: TableEditHistoryEntry[]): void => {
    listEl.innerHTML = '';
    if (entries.length === 0) {
      const emptyEl = document.createElement('div');
      emptyEl.dataset.ptEditHistoryEmpty = 'true';
      emptyEl.style.cssText = 'padding:12px;color:var(--pd-text-muted, #64748b);text-align:center';
      emptyEl.textContent = messages.editHistoryEmpty;
      listEl.appendChild(emptyEl);
      return;
    }

    for (const entry of entries) {
      const row = document.createElement('div');
      row.dataset.ptEditHistoryEntry = entry.id;
      row.dataset.ptEditHistoryStatus = entry.status;
      row.style.cssText =
        'display:flex;flex-direction:column;gap:6px;padding:8px 10px;border-radius:6px;border:1px solid var(--pd-border, #e2e8f0);background:var(--pd-surface-subtle, #f8fafc)';

      const meta = document.createElement('div');
      meta.style.cssText = 'display:flex;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap';

      const leftMeta = document.createElement('div');
      leftMeta.style.cssText = 'display:flex;align-items:center;gap:6px;flex-wrap:wrap';

      const badge = document.createElement('span');
      badge.dataset.ptEditHistoryBadge = entry.status;
      badge.style.cssText = 'font-size:11px;font-weight:600;padding:2px 6px;border-radius:4px';
      badge.textContent = getStatusLabel(entry.status, messages);
      if (entry.status === 'committed') {
        badge.style.background = 'rgba(37,99,235,0.12)';
        badge.style.color = 'var(--pd-accent, #2563eb)';
      } else if (entry.status === 'pending-save') {
        badge.style.background = 'rgba(245,158,11,0.16)';
        badge.style.color = '#b45309';
      } else if (entry.status === 'failed') {
        badge.style.background = 'rgba(220,38,38,0.12)';
        badge.style.color = 'var(--pd-danger, #dc2626)';
      } else {
        badge.style.background = 'rgba(100,116,139,0.15)';
        badge.style.color = 'var(--pd-text-muted, #64748b)';
      }

      const sourceSpan = document.createElement('span');
      sourceSpan.style.cssText = 'font-size:11px;color:var(--pd-text-muted, #64748b)';
      sourceSpan.textContent = `${entry.source} (${entry.changes.length})`;

      leftMeta.append(badge, sourceSpan);

      const undoBtn = document.createElement('button');
      undoBtn.type = 'button';
      undoBtn.className = 'pd-btn';
      undoBtn.dataset.ptHistoryUndo = entry.id;
      undoBtn.textContent = messages.editHistoryUndoBatch;
      undoBtn.disabled = !entry.undoable || entry.status !== 'committed';
      undoBtn.addEventListener('click', () => {
        void params.onUndoBatch(entry.id);
      });

      meta.append(leftMeta, undoBtn);
      row.appendChild(meta);

      if (entry.error) {
        const errEl = document.createElement('div');
        errEl.dataset.ptEditHistoryError = 'true';
        errEl.setAttribute('role', 'alert');
        errEl.style.cssText = 'font-size:12px;color:var(--pd-danger, #dc2626)';
        errEl.textContent = entry.error;
        row.appendChild(errEl);
      }

      const changesWrap = document.createElement('div');
      changesWrap.style.cssText = 'display:flex;flex-direction:column;gap:4px';
      for (const ch of entry.changes) {
        const chRow = document.createElement('div');
        chRow.style.cssText =
          'display:flex;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap;font-size:12px;padding:3px 6px;border-radius:4px;background:var(--pd-surface, #ffffff);border:1px solid var(--pd-border, #e2e8f0)';
        const detail = document.createElement('span');
        detail.textContent = `${ch.rowKey} · ${ch.columnLabel}: ${formatHistoryValue(ch.beforeValue)} -> ${formatHistoryValue(ch.afterValue)}`;
        const jumpBtn = document.createElement('button');
        jumpBtn.type = 'button';
        jumpBtn.className = 'pd-btn';
        jumpBtn.dataset.ptHistoryJump = `${ch.rowKey}::${ch.columnKey}`;
        jumpBtn.textContent = messages.editHistoryJumpToCell;
        jumpBtn.addEventListener('click', () => {
          close(false);
          params.onJumpToCell(ch.rowKey, ch.columnKey);
        });
        chRow.append(detail, jumpBtn);
        changesWrap.appendChild(chRow);
      }
      row.appendChild(changesWrap);
      listEl.appendChild(row);
    }
  };

  let closed = false;
  const onKeyDown = (ev: KeyboardEvent): void => {
    if (ev.key === 'Escape') {
      ev.preventDefault();
      ev.stopPropagation();
      close(true);
    }
  };
  const close = (restoreFocus = true): void => {
    if (closed) return;
    closed = true;
    window.removeEventListener('keydown', onKeyDown, true);
    backdrop.remove();
    if (restoreFocus && restoreFocusTo && restoreFocusTo.isConnected) {
      restoreFocusTo.focus();
    }
    params.onClosed?.();
  };

  closeBtn.addEventListener('click', () => close(true));
  backdrop.addEventListener('mousedown', (ev) => {
    if (ev.target === backdrop) close(true);
  });
  window.addEventListener('keydown', onKeyDown, true);

  renderEntries(params.entries);
  rootEl.appendChild(backdrop);
  closeBtn.focus();

  return {
    update: renderEntries,
    close,
  };
}
