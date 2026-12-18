import type { ResolvedTableMessages } from './messages.js';
import type {
  TableConflictFieldChoice,
  TableConflictResolutionChoice,
  TableFieldConflict,
  TableRecordConflict,
} from './types.js';

export interface ConflictDialogHandle {
  update: (conflicts: TableRecordConflict[]) => void;
  close: (restoreFocus?: boolean) => void;
}

function formatConflictVal(val: unknown): string {
  if (val === undefined) return '';
  if (val === null) return '(blank)';
  if (val instanceof Date) return Number.isNaN(val.getTime()) ? '' : val.toISOString();
  return String(val);
}

function kindBadgeLabel(field: TableFieldConflict, messages: ResolvedTableMessages): string {
  switch (field.kind) {
    case 'same-field':
      return messages.conflictSameField;
    case 'disjoint-local':
      return messages.conflictDisjointLocal;
    case 'disjoint-remote':
      return messages.conflictDisjointRemote;
    case 'deleted':
      return messages.conflictDeletedTag;
  }
}

/**
 * Renders an accessible modal dialog for inspecting and resolving concurrent save conflicts.
 */
export function openConflictResolutionDialog(params: {
  initialConflicts: TableRecordConflict[];
  dir?: 'ltr' | 'rtl';
  openerEl: HTMLElement | null;
  messages: ResolvedTableMessages;
  onResolve: (
    resolutions: Record<string, TableConflictResolutionChoice>,
    retrySave: boolean
  ) => void;
  onCancel: () => void;
}): ConflictDialogHandle {
  const { messages } = params;
  let conflicts = params.initialConflicts.map((c) => ({
    ...c,
    fields: c.fields.map((f) => ({ ...f })),
  }));
  const choicesByRow = new Map<string, { deletedAction: 'discard' | 'recreate'; fields: Map<string, TableConflictFieldChoice> }>();

  const syncChoicesMap = (list: TableRecordConflict[]) => {
    for (const c of list) {
      if (!choicesByRow.has(c.rowKey)) {
        const fmap = new Map<string, TableConflictFieldChoice>();
        for (const f of c.fields) fmap.set(f.columnKey, f.choice);
        choicesByRow.set(c.rowKey, { deletedAction: c.deletedAction, fields: fmap });
      }
    }
  };
  syncChoicesMap(conflicts);

  const backdrop = document.createElement('div');
  backdrop.dataset.ptConflictBackdrop = 'true';
  backdrop.style.cssText = [
    'position:fixed',
    'inset:0',
    'z-index:86',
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
  dialog.dataset.ptConflictDialog = 'true';
  if (params.dir) dialog.dir = params.dir;
  dialog.style.cssText = [
    'width:min(780px, calc(100vw - 16px))',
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
  titleEl.id = 'pt-conflict-dialog-title';
  titleEl.textContent = messages.conflictDialogTitle;
  titleEl.style.cssText = 'margin:0;font-size:15px;font-weight:600';
  dialog.setAttribute('aria-labelledby', titleEl.id);

  const summaryEl = document.createElement('div');
  summaryEl.dataset.ptConflictSummary = 'true';
  summaryEl.setAttribute('role', 'status');
  summaryEl.style.cssText = 'font-size:12px;color:var(--pd-text-muted, #475569)';

  const bodyEl = document.createElement('div');
  bodyEl.style.cssText = 'flex:1;min-height:0;overflow:auto;display:flex;flex-direction:column;gap:12px';

  const footer = document.createElement('div');
  footer.style.cssText = 'display:flex;justify-content:flex-end;flex-wrap:wrap;gap:8px';

  const cancelBtn = document.createElement('button');
  cancelBtn.type = 'button';
  cancelBtn.className = 'pd-btn';
  cancelBtn.dataset.ptConflictCancel = 'true';
  cancelBtn.textContent = messages.bulkPreviewCancel;
  cancelBtn.style.cssText = 'min-height:28px;padding:4px 12px';

  const applyOnlyBtn = document.createElement('button');
  applyOnlyBtn.type = 'button';
  applyOnlyBtn.className = 'pd-btn';
  applyOnlyBtn.dataset.ptConflictApply = 'true';
  applyOnlyBtn.textContent = messages.conflictApplyOnly;
  applyOnlyBtn.style.cssText = 'min-height:28px;padding:4px 12px';

  const retryBtn = document.createElement('button');
  retryBtn.type = 'button';
  retryBtn.className = 'pd-btn';
  retryBtn.dataset.ptConflictRetry = 'true';
  retryBtn.textContent = messages.conflictApplyAndRetry;
  retryBtn.style.cssText =
    'min-height:28px;padding:4px 12px;background:var(--pd-accent, #2563eb);color:var(--pd-accent-text, #ffffff);border-color:var(--pd-accent, #2563eb)';

  footer.append(cancelBtn, applyOnlyBtn, retryBtn);
  dialog.append(titleEl, summaryEl, bodyEl, footer);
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

  const buildChoicePayload = (): Record<string, TableConflictResolutionChoice> => {
    const res: Record<string, TableConflictResolutionChoice> = {};
    for (const c of conflicts) {
      const state = choicesByRow.get(c.rowKey);
      if (!state) continue;
      res[c.rowKey] = {
        deletedAction: state.deletedAction,
        fields: Object.fromEntries(state.fields.entries()),
      };
    }
    return res;
  };

  cancelBtn.addEventListener('click', () => {
    close(true);
    params.onCancel();
  });
  applyOnlyBtn.addEventListener('click', () => {
    close(true);
    params.onResolve(buildChoicePayload(), false);
  });
  retryBtn.addEventListener('click', () => {
    close(true);
    params.onResolve(buildChoicePayload(), true);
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

  const renderBody = () => {
    summaryEl.textContent = messages.conflictSummary(conflicts.length);
    bodyEl.innerHTML = '';

    for (const conflict of conflicts) {
      const state = choicesByRow.get(conflict.rowKey)!;
      const card = document.createElement('section');
      card.dataset.ptConflictRow = conflict.rowKey;
      card.style.cssText =
        'border:1px solid var(--pd-border, #e2e8f0);border-radius:6px;padding:10px;display:flex;flex-direction:column;gap:8px';

      const hdr = document.createElement('div');
      hdr.style.cssText = 'display:flex;justify-content:space-between;flex-wrap:wrap;gap:6px;font-weight:600';
      const revInfo = conflict.deleted
        ? messages.conflictDeletedTag
        : `${conflict.baseRevision ?? '?'} -> ${conflict.latestRevision ?? '?'}`;
      const leftSpan = document.createElement('span');
      leftSpan.textContent = `${messages.bulkPreviewColRecord}: ${conflict.rowKey}`;
      const revSpan = document.createElement('span');
      revSpan.dataset.ptConflictRevision = conflict.rowKey;
      revSpan.style.cssText = 'font-size:12px;color:var(--pd-text-muted, #475569)';
      revSpan.textContent = revInfo;
      hdr.append(leftSpan, revSpan);
      card.appendChild(hdr);

      if (conflict.message) {
        const msgEl = document.createElement('div');
        msgEl.setAttribute('role', 'alert');
        msgEl.style.cssText =
          'padding:4px 8px;border-radius:4px;font-size:12px;border:1px solid #ef4444;background:color-mix(in srgb, #dc2626 12%, var(--pd-surface, #ffffff));color:var(--pd-text, #0f172a)';
        msgEl.textContent = conflict.message;
        card.appendChild(msgEl);
      }

      if (conflict.deleted) {
        const delBanner = document.createElement('div');
        delBanner.dataset.ptConflictDeletedBanner = 'true';
        delBanner.style.cssText = 'display:flex;flex-wrap:wrap;gap:10px;align-items:center;font-size:12px';
        const info = document.createElement('span');
        info.textContent = messages.conflictDeletedBanner;
        const discardBtn = document.createElement('button');
        discardBtn.type = 'button';
        discardBtn.className = 'pd-btn';
        discardBtn.dataset.ptConflictDeletedAction = 'discard';
        discardBtn.setAttribute('aria-pressed', String(state.deletedAction === 'discard'));
        discardBtn.textContent = messages.conflictDiscardDeleted;
        discardBtn.style.cssText = `min-height:24px;padding:3px 8px;${
          state.deletedAction === 'discard'
            ? 'border-color:var(--pd-accent, #2563eb);background:color-mix(in srgb, var(--pd-accent, #2563eb) 14%, var(--pd-surface, #ffffff))'
            : ''
        }`;
        discardBtn.addEventListener('click', () => {
          state.deletedAction = 'discard';
          renderBody();
        });

        const recreateBtn = document.createElement('button');
        recreateBtn.type = 'button';
        recreateBtn.className = 'pd-btn';
        recreateBtn.dataset.ptConflictDeletedAction = 'recreate';
        recreateBtn.setAttribute('aria-pressed', String(state.deletedAction === 'recreate'));
        recreateBtn.textContent = messages.conflictRecreateDeleted;
        recreateBtn.style.cssText = `min-height:24px;padding:3px 8px;${
          state.deletedAction === 'recreate'
            ? 'border-color:var(--pd-accent, #2563eb);background:color-mix(in srgb, var(--pd-accent, #2563eb) 14%, var(--pd-surface, #ffffff))'
            : ''
        }`;
        recreateBtn.addEventListener('click', () => {
          state.deletedAction = 'recreate';
          renderBody();
        });
        delBanner.append(info, discardBtn, recreateBtn);
        card.appendChild(delBanner);
      }

      const tbl = document.createElement('table');
      tbl.style.cssText = 'width:100%;border-collapse:collapse;font-size:12px;text-align:start';
      const thRow = tbl.createTHead().insertRow();
      for (const h of [
        messages.bulkPreviewColField,
        messages.conflictOriginal,
        messages.conflictLocal,
        messages.conflictLatest,
        messages.bulkPreviewColStatus,
      ]) {
        const th = document.createElement('th');
        th.scope = 'col';
        th.textContent = h;
        th.style.cssText =
          'padding:4px 6px;border-bottom:1px solid var(--pd-border, #e2e8f0);background:var(--pd-surface-subtle, #f8fafc)';
        thRow.appendChild(th);
      }
      const tb = tbl.createTBody();
      for (const f of conflict.fields) {
        const tr = tb.insertRow();
        tr.dataset.ptConflictField = f.columnKey;
        const cLabel = tr.insertCell();
        cLabel.textContent = f.columnLabel;
        cLabel.style.padding = '4px 6px';
        const cOrig = tr.insertCell();
        cOrig.textContent = formatConflictVal(f.originalValue);
        cOrig.style.padding = '4px 6px';
        const cLocal = tr.insertCell();
        cLocal.textContent = formatConflictVal(f.localValue);
        cLocal.style.padding = '4px 6px';
        const cLatest = tr.insertCell();
        cLatest.textContent = conflict.deleted ? '-' : formatConflictVal(f.latestValue);
        cLatest.style.padding = '4px 6px';
        const cAction = tr.insertCell();
        cAction.style.padding = '4px 6px';

        if (!conflict.deleted && (f.kind === 'same-field' || f.kind === 'disjoint-local')) {
          const curChoice = state.fields.get(f.columnKey) ?? f.choice;
          const wrap = document.createElement('div');
          wrap.style.cssText = 'display:flex;gap:4px;flex-wrap:wrap;align-items:center';
          const badge = document.createElement('span');
          badge.dataset.ptConflictKind = f.kind;
          badge.textContent = kindBadgeLabel(f, messages);
          badge.style.cssText =
            f.kind === 'same-field'
              ? 'padding:1px 5px;border-radius:4px;border:1px solid #ef4444;background:color-mix(in srgb, #dc2626 14%, var(--pd-surface, #ffffff));color:var(--pd-text, #0f172a)'
              : 'padding:1px 5px;border-radius:4px;border:1px solid var(--pd-border, #cbd5e1);color:var(--pd-text-muted, #475569)';

          const keepBtn = document.createElement('button');
          keepBtn.type = 'button';
          keepBtn.className = 'pd-btn';
          keepBtn.dataset.ptConflictChoice = 'keep-local';
          keepBtn.setAttribute('aria-pressed', String(curChoice === 'keep-local'));
          keepBtn.textContent = messages.conflictKeepMine;
          keepBtn.style.cssText = `min-height:24px;padding:2px 6px;${
            curChoice === 'keep-local'
              ? 'border-color:var(--pd-accent, #2563eb);background:color-mix(in srgb, var(--pd-accent, #2563eb) 14%, var(--pd-surface, #ffffff))'
              : ''
          }`;
          keepBtn.addEventListener('click', () => {
            state.fields.set(f.columnKey, 'keep-local');
            renderBody();
          });

          const latestBtn = document.createElement('button');
          latestBtn.type = 'button';
          latestBtn.className = 'pd-btn';
          latestBtn.dataset.ptConflictChoice = 'accept-latest';
          latestBtn.setAttribute('aria-pressed', String(curChoice === 'accept-latest'));
          latestBtn.textContent = messages.conflictUseLatest;
          latestBtn.style.cssText = `min-height:24px;padding:2px 6px;${
            curChoice === 'accept-latest'
              ? 'border-color:var(--pd-accent, #2563eb);background:color-mix(in srgb, var(--pd-accent, #2563eb) 14%, var(--pd-surface, #ffffff))'
              : ''
          }`;
          latestBtn.addEventListener('click', () => {
            state.fields.set(f.columnKey, 'accept-latest');
            renderBody();
          });
          wrap.append(badge, keepBtn, latestBtn);
          cAction.appendChild(wrap);
        } else {
          const badge = document.createElement('span');
          badge.dataset.ptConflictKind = f.kind;
          badge.textContent = kindBadgeLabel(f, messages);
          cAction.appendChild(badge);
        }
      }

      card.appendChild(tbl);
      bodyEl.appendChild(card);
    }
  };

  renderBody();
  document.body.appendChild(backdrop);
  retryBtn.focus();

  return {
    update: (next) => {
      if (closed) return;
      conflicts = next.map((c) => ({ ...c, fields: c.fields.map((f) => ({ ...f })) }));
      syncChoicesMap(conflicts);
      renderBody();
    },
    close,
  };
}
