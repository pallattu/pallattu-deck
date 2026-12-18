import type { ResolvedTableMessages } from './messages.js';
import type { TableReplacePreview, TableReplaceScope } from './types.js';

export interface FindReplacePanelRenderParams {
  panelEl: HTMLElement;
  open: boolean;
  messages: ResolvedTableMessages;
  find: string;
  replaceWith: string;
  scope: TableReplaceScope;
  columnLabel?: string;
  matchCase: boolean;
  wholeCell: boolean;
  preview: TableReplacePreview;
  onFindChange: (find: string) => void;
  onReplaceWithChange: (replaceWith: string) => void;
  onScopeChange: (scope: TableReplaceScope) => void;
  onMatchCaseChange: (matchCase: boolean) => void;
  onWholeCellChange: (wholeCell: boolean) => void;
  onReplaceNext: () => void;
  onReplaceAll: () => void;
  onCancel: () => void;
}

const MAX_PREVIEW_ROWS = 50;

function formatSummaryText(
  preview: TableReplacePreview,
  messages: ResolvedTableMessages
): string {
  if (preview.totalMatches === 0) {
    if (preview.scope === 'selection' && preview.query.length > 0) {
      return `${messages.replaceStatusNone} - ${messages.replaceScopeEmptySelection}`;
    }
    return messages.replaceStatusNone;
  }
  return messages.replaceStatusSummary(
    String(preview.applicableCount),
    String(preview.skippedProtectedCount),
    String(preview.skippedInvalidCount)
  );
}

/**
 * Renders or updates the inline accessible Find & Replace panel without clobbering focused inputs.
 */
export function renderFindReplacePanel(params: FindReplacePanelRenderParams): void {
  const { panelEl, open, messages } = params;
  if (!open) {
    panelEl.style.display = 'none';
    panelEl.innerHTML = '';
    return;
  }

  panelEl.style.display = 'flex';
  panelEl.setAttribute('data-pt-find-replace-panel', 'true');
  panelEl.setAttribute('role', 'region');
  panelEl.setAttribute('aria-label', messages.replaceRegion);

  let findInput = panelEl.querySelector<HTMLInputElement>('[data-pt-replace-find="true"]');
  let replaceInput = panelEl.querySelector<HTMLInputElement>('[data-pt-replace-input="true"]');
  let scopeSelect = panelEl.querySelector<HTMLSelectElement>('[data-pt-replace-scope="true"]');
  let caseCheckbox = panelEl.querySelector<HTMLInputElement>('[data-pt-replace-case="true"]');
  let wholeCheckbox = panelEl.querySelector<HTMLInputElement>('[data-pt-replace-whole="true"]');
  let statusEl = panelEl.querySelector<HTMLElement>('[data-pt-replace-status="true"]');
  let nextBtn = panelEl.querySelector<HTMLButtonElement>('[data-pt-replace-next="true"]');
  let allBtn = panelEl.querySelector<HTMLButtonElement>('[data-pt-replace-all="true"]');
  let previewEl = panelEl.querySelector<HTMLElement>('[data-pt-replace-preview="true"]');

  if (!findInput || !replaceInput || !scopeSelect || !caseCheckbox || !wholeCheckbox || !statusEl || !nextBtn || !allBtn || !previewEl) {
    panelEl.innerHTML = '';

    const row = document.createElement('div');
    row.style.cssText =
      'display:flex;align-items:center;flex-wrap:wrap;gap:8px;width:100%;box-sizing:border-box';

    findInput = document.createElement('input');
    findInput.type = 'search';
    findInput.dataset.ptReplaceFind = 'true';
    findInput.placeholder = messages.replaceFindPlaceholder;
    findInput.setAttribute('aria-label', messages.replaceFindPlaceholder);
    findInput.style.cssText =
      'padding:4px 8px;border-radius:5px;border:1px solid var(--pd-border, #cbd5e1);background:var(--pd-surface, #ffffff);color:var(--pd-text, #0f172a);font-size:12px;min-width:120px;flex:1 1 130px;max-width:200px';

    replaceInput = document.createElement('input');
    replaceInput.type = 'text';
    replaceInput.dataset.ptReplaceInput = 'true';
    replaceInput.placeholder = messages.replaceWithPlaceholder;
    replaceInput.setAttribute('aria-label', messages.replaceWithPlaceholder);
    replaceInput.style.cssText =
      'padding:4px 8px;border-radius:5px;border:1px solid var(--pd-border, #cbd5e1);background:var(--pd-surface, #ffffff);color:var(--pd-text, #0f172a);font-size:12px;min-width:120px;flex:1 1 130px;max-width:200px';

    scopeSelect = document.createElement('select');
    scopeSelect.dataset.ptReplaceScope = 'true';
    scopeSelect.setAttribute('aria-label', messages.replaceScopeLabel);
    scopeSelect.style.cssText =
      'padding:4px 8px;border-radius:5px;border:1px solid var(--pd-border, #cbd5e1);background:var(--pd-surface, #ffffff);color:var(--pd-text, #0f172a);font-size:12px';

    const optFiltered = document.createElement('option');
    optFiltered.value = 'filtered';
    optFiltered.textContent = messages.replaceScopeFiltered;
    const optColumn = document.createElement('option');
    optColumn.value = 'column';
    optColumn.textContent = messages.replaceScopeColumn;
    const optSelection = document.createElement('option');
    optSelection.value = 'selection';
    optSelection.textContent = messages.replaceScopeSelection;
    scopeSelect.append(optFiltered, optColumn, optSelection);

    const caseLabel = document.createElement('label');
    caseLabel.style.cssText = 'display:inline-flex;align-items:center;gap:4px;font-size:12px;cursor:pointer';
    caseCheckbox = document.createElement('input');
    caseCheckbox.type = 'checkbox';
    caseCheckbox.dataset.ptReplaceCase = 'true';
    caseLabel.append(caseCheckbox, document.createTextNode(messages.replaceCaseSensitive));

    const wholeLabel = document.createElement('label');
    wholeLabel.style.cssText = 'display:inline-flex;align-items:center;gap:4px;font-size:12px;cursor:pointer';
    wholeCheckbox = document.createElement('input');
    wholeCheckbox.type = 'checkbox';
    wholeCheckbox.dataset.ptReplaceWhole = 'true';
    wholeLabel.append(wholeCheckbox, document.createTextNode(messages.replaceWholeCell));

    nextBtn = document.createElement('button');
    nextBtn.type = 'button';
    nextBtn.className = 'pd-btn';
    nextBtn.dataset.ptReplaceNext = 'true';
    nextBtn.textContent = messages.replaceNext;

    allBtn = document.createElement('button');
    allBtn.type = 'button';
    allBtn.className = 'pd-btn';
    allBtn.dataset.ptReplaceAll = 'true';
    allBtn.textContent = messages.replaceAll;

    const cancelBtn = document.createElement('button');
    cancelBtn.type = 'button';
    cancelBtn.className = 'pd-btn';
    cancelBtn.dataset.ptReplaceCancel = 'true';
    cancelBtn.textContent = messages.replaceCancel;

    statusEl = document.createElement('span');
    statusEl.dataset.ptReplaceStatus = 'true';
    statusEl.setAttribute('role', 'status');
    statusEl.setAttribute('aria-live', 'polite');
    statusEl.style.cssText = 'font-size:12px;color:var(--pd-text-muted, #64748b)';

    row.append(
      findInput,
      replaceInput,
      scopeSelect,
      caseLabel,
      wholeLabel,
      nextBtn,
      allBtn,
      cancelBtn,
      statusEl
    );

    previewEl = document.createElement('div');
    previewEl.dataset.ptReplacePreview = 'true';
    previewEl.setAttribute('aria-label', messages.replacePreviewHeading);
    previewEl.style.cssText =
      'width:100%;max-height:140px;overflow:auto;display:flex;flex-direction:column;gap:3px;font-size:12px';

    panelEl.append(row, previewEl);

    findInput.addEventListener('input', () => params.onFindChange(findInput!.value));
    replaceInput.addEventListener('input', () => params.onReplaceWithChange(replaceInput!.value));
    scopeSelect.addEventListener('change', () => {
      const next = scopeSelect!.value;
      if (next === 'filtered' || next === 'column' || next === 'selection') {
        params.onScopeChange(next);
      }
    });
    caseCheckbox.addEventListener('change', () => params.onMatchCaseChange(caseCheckbox!.checked));
    wholeCheckbox.addEventListener('change', () => params.onWholeCellChange(wholeCheckbox!.checked));
    nextBtn.addEventListener('click', () => params.onReplaceNext());
    allBtn.addEventListener('click', () => params.onReplaceAll());
    cancelBtn.addEventListener('click', () => params.onCancel());
    panelEl.addEventListener('keydown', (ev) => {
      ev.stopPropagation();
      if (ev.key === 'Escape') {
        ev.preventDefault();
        params.onCancel();
      }
    });
  }

  if (findInput.value !== params.find) findInput.value = params.find;
  if (replaceInput.value !== params.replaceWith) replaceInput.value = params.replaceWith;
  if (scopeSelect.value !== params.scope) scopeSelect.value = params.scope;
  const colOpt = scopeSelect.querySelector<HTMLOptionElement>('option[value="column"]');
  if (colOpt) {
    colOpt.textContent = params.columnLabel
      ? `${messages.replaceScopeColumn} (${params.columnLabel})`
      : messages.replaceScopeColumn;
  }
  caseCheckbox.checked = params.matchCase;
  wholeCheckbox.checked = params.wholeCell;

  nextBtn.disabled = params.preview.applicableCount === 0;
  allBtn.disabled = params.preview.applicableCount === 0;
  statusEl.textContent = formatSummaryText(params.preview, messages);

  previewEl.innerHTML = '';
  const visibleItems = params.preview.items.slice(0, MAX_PREVIEW_ROWS);
  if (visibleItems.length === 0) {
    previewEl.style.display = 'none';
  } else {
    previewEl.style.display = 'flex';
    for (const item of visibleItems) {
      const itemRow = document.createElement('div');
      itemRow.dataset.ptReplacePreviewRow = `${item.rowKey}::${item.columnKey}`;
      itemRow.dataset.ptReplacePreviewStatus = item.applicable
        ? 'ready'
        : item.skipReason ?? 'invalid';
      itemRow.style.cssText =
        'display:flex;align-items:center;justify-content:space-between;flex-wrap:wrap;gap:8px;padding:2px 6px;border-radius:4px;border:1px solid var(--pd-border, #e2e8f0);background:var(--pd-surface, #ffffff)';

      const diffEl = document.createElement('span');
      diffEl.textContent = `[${item.rowKey} · ${item.columnLabel}] "${item.currentText}" -> "${item.nextRawText}"`;

      const badge = document.createElement('span');
      badge.style.cssText = 'font-size:11px;font-weight:600';
      if (item.applicable) {
        badge.textContent = messages.replaceReadyLabel;
        badge.style.color = 'var(--pd-accent, #2563eb)';
      } else if (item.skipReason === 'protected') {
        badge.textContent = messages.replaceProtectedLabel;
        badge.style.color = 'var(--pd-text-muted, #64748b)';
      } else {
        badge.textContent = item.error
          ? `${messages.replaceInvalidLabel}: ${item.error}`
          : messages.replaceInvalidLabel;
        badge.style.color = 'var(--pd-danger, #dc2626)';
      }

      itemRow.append(diffEl, badge);
      previewEl.appendChild(itemRow);
    }
  }
}
