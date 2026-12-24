import type {
  DeckCapabilities,
  DeckConfig,
  DeckMessages,
  DeckMode,
  DeckNavigationEntry,
  DeckSaveStatus,
  FilterRule,
} from '../core/types.js';
import type { WidgetDefinition } from '../core/types.js';
import { createWidgetPicker } from './widget-picker.js';

export function saveStatusText(status: DeckSaveStatus): string {
  switch (status.status) {
    case 'dirty':
      return `Unsaved (rev ${status.revision})`;
    case 'saving':
      return 'Saving...';
    case 'saved':
      return `Saved (rev ${status.revision})`;
    case 'conflict':
      if (
        status.conflictRevision !== undefined &&
        status.conflictRevision !== status.revision
      ) {
        return `Conflict (base rev ${status.revision}, remote rev ${status.conflictRevision})`;
      }
      return `Conflict (rev ${status.revision})`;
    case 'error':
      return `Save failed: ${status.error ?? 'error'}`;
    default:
      return '';
  }
}

export function createDeckButton(
  label: string,
  onClick: () => void,
  disabled = false,
  variant: 'default' | 'primary' = 'default'
): HTMLButtonElement {
  const btn = document.createElement('button');
  btn.type = 'button';
  btn.className = variant === 'primary' ? 'pd-btn pd-btn-primary' : 'pd-btn';
  btn.textContent = label;
  btn.disabled = disabled;
  btn.addEventListener('click', onClick);
  return btn;
}

export function renderDeckToolbar(
  toolbarEl: HTMLElement,
  state: {
    config: DeckConfig;
    mode: DeckMode;
    messages: DeckMessages;
    capabilities: DeckCapabilities;
    widgetDefinitions: WidgetDefinition[];
    canUndo: boolean;
    canRedo: boolean;
    saveStatus: DeckSaveStatus;
    hasOnSave: boolean;
    selectedWidgetId?: string | null;
    selectedWidgetTitle?: string | null;
  },
  callbacks: {
    onClearFilters: () => void;
    onRemoveFilter?: (index: number) => void;
    onAddWidgetOfType: (type: string) => void;
    onUndo: () => void;
    onRedo: () => void;
    onToggleMode: (nextMode: DeckMode) => void;
    onSave: () => void;
    onDuplicateSelectedWidget?: (widgetId: string) => void;
    onExpandSelectedWidget?: (widgetId: string) => void;
    onDeleteSelectedWidget?: (widgetId: string) => void;
  }
): void {
  const { config, mode, messages, capabilities } = state;
  const activeEl =
    typeof document !== 'undefined' && toolbarEl.contains(document.activeElement)
      ? (document.activeElement as HTMLElement)
      : null;
  const activeFocusKey = activeEl?.dataset.pdFocusKey ?? null;
  toolbarEl.innerHTML = '';

  // Band 1: Document chrome (title, save status, View/Edit mode, Save)
  const chromeBand = document.createElement('div');
  chromeBand.className = 'pd-toolbar-chrome';
  chromeBand.dataset.pdToolbarChrome = 'true';

  const titleEl = document.createElement('div');
  titleEl.className = 'pd-toolbar-title';
  titleEl.textContent = config.title;

  const chromeActions = document.createElement('div');
  chromeActions.className = 'pd-toolbar-actions';

  const { saveStatus } = state;
  if (saveStatus.status !== 'clean') {
    const statusBadge = document.createElement('span');
    statusBadge.setAttribute('data-pd-save-status', saveStatus.status);
    statusBadge.style.fontSize = '11px';
    statusBadge.style.fontWeight = '600';
    statusBadge.style.padding = '2px 8px';
    statusBadge.style.borderRadius = '999px';
    statusBadge.style.color =
      saveStatus.status === 'error' || saveStatus.status === 'conflict'
        ? 'var(--pd-text)'
        : 'var(--pd-text-muted)';
    statusBadge.textContent = saveStatusText(saveStatus);
    chromeActions.appendChild(statusBadge);
  }

  if (capabilities.allowEdit !== false) {
    const modeBtn = createDeckButton(
      mode === 'edit'
        ? (messages.doneEditing ?? 'Done Editing')
        : (messages.editDashboard ?? 'Edit Dashboard'),
      () => callbacks.onToggleMode(mode === 'edit' ? 'view' : 'edit'),
      false,
      mode === 'edit' ? 'primary' : 'default'
    );
    modeBtn.dataset.pdFocusKey = 'mode';
    chromeActions.appendChild(modeBtn);
  }

  if (state.hasOnSave) {
    const saveBtn = createDeckButton(messages.save ?? 'Save', callbacks.onSave);
    saveBtn.dataset.pdFocusKey = 'save';
    chromeActions.appendChild(saveBtn);
  }

  chromeBand.append(titleEl, chromeActions);
  toolbarEl.appendChild(chromeBand);

  // Band 2: Edit-mode authoring & contextual selected-widget controls
  if (mode === 'edit' && capabilities.allowEdit !== false) {
    const editBand = document.createElement('div');
    editBand.className = 'pd-toolbar-edit-band';
    editBand.dataset.pdToolbarEditBand = 'true';

    const authoringGroup = document.createElement('div');
    authoringGroup.className = 'pd-toolbar-actions';

    const allowedDefs = state.widgetDefinitions.filter(
      (def) =>
        !capabilities.allowedWidgetTypes ||
        capabilities.allowedWidgetTypes.includes(def.type)
    );
    const picker = createWidgetPicker({
      label: messages.addWidget ?? '+ Add Widget',
      definitions: allowedDefs,
      onSelect: callbacks.onAddWidgetOfType,
    });

    const undoBtn = createDeckButton(
      messages.undo ?? 'Undo',
      callbacks.onUndo,
      !state.canUndo
    );
    undoBtn.dataset.pdFocusKey = 'undo';
    const redoBtn = createDeckButton(
      messages.redo ?? 'Redo',
      callbacks.onRedo,
      !state.canRedo
    );
    redoBtn.dataset.pdFocusKey = 'redo';
    authoringGroup.append(picker, undoBtn, redoBtn);
    editBand.appendChild(authoringGroup);

    const selId = state.selectedWidgetId ?? null;
    if (selId) {
      const selGroup = document.createElement('div');
      selGroup.className = 'pd-toolbar-selection-actions';
      selGroup.dataset.pdToolbarSelection = 'true';

      const selLabel = document.createElement('span');
      selLabel.className = 'pd-toolbar-selection-label';
      selLabel.textContent = state.selectedWidgetTitle
        ? `Selected: ${state.selectedWidgetTitle}`
        : 'Selected widget';
      selGroup.appendChild(selLabel);

      if (callbacks.onDuplicateSelectedWidget) {
        const dupBtn = createDeckButton('Duplicate', () =>
          callbacks.onDuplicateSelectedWidget?.(selId)
        );
        dupBtn.dataset.pdToolbarAction = 'duplicate';
        dupBtn.dataset.pdFocusKey = 'sel-duplicate';
        selGroup.appendChild(dupBtn);
      }
      if (callbacks.onExpandSelectedWidget) {
        const expandBtn = createDeckButton('Expand', () =>
          callbacks.onExpandSelectedWidget?.(selId)
        );
        expandBtn.dataset.pdToolbarAction = 'expand';
        expandBtn.dataset.pdFocusKey = 'sel-expand';
        selGroup.appendChild(expandBtn);
      }
      if (callbacks.onDeleteSelectedWidget) {
        const delBtn = createDeckButton('Delete', () =>
          callbacks.onDeleteSelectedWidget?.(selId)
        );
        delBtn.classList.add('pd-btn-danger');
        delBtn.dataset.pdToolbarAction = 'delete';
        delBtn.dataset.pdFocusKey = 'sel-delete';
        selGroup.appendChild(delBtn);
      }

      editBand.appendChild(selGroup);
    }

    toolbarEl.appendChild(editBand);
  }

  // Band 3: Dedicated active filter strip
  if (config.filters.length > 0) {
    const filterStrip = document.createElement('div');
    filterStrip.className = 'pd-toolbar-filter-strip';
    filterStrip.dataset.pdToolbarFilterStrip = 'true';

    const stripLabel = document.createElement('span');
    stripLabel.className = 'pd-toolbar-filter-label';
    stripLabel.textContent = 'Active filters';

    const pillsWrap = document.createElement('div');
    pillsWrap.className = 'pd-toolbar-filter-pills';

    config.filters.forEach((rule, idx) => {
      const pill = document.createElement('span');
      pill.className = 'pd-filter-pill';
      const formattedValue = Array.isArray(rule.value)
        ? rule.operator === 'between'
          ? `${String(rule.value[0])} to ${String(rule.value[1])}`
          : rule.value.map(String).join(', ')
        : `${rule.operator === 'gte' ? '>= ' : rule.operator === 'lte' ? '<= ' : ''}${String(rule.value)}`;

      const pillText = document.createElement('span');
      pillText.textContent = `${rule.field}: ${formattedValue}`;
      pill.appendChild(pillText);

      if (callbacks.onRemoveFilter) {
        const rmBtn = document.createElement('button');
        rmBtn.type = 'button';
        rmBtn.className = 'pd-filter-pill-remove';
        rmBtn.setAttribute('aria-label', `Remove filter ${rule.field}`);
        rmBtn.dataset.pdFilterRemoveIndex = String(idx);
        rmBtn.textContent = '×';
        rmBtn.addEventListener('click', () => callbacks.onRemoveFilter?.(idx));
        pill.appendChild(rmBtn);
      }
      pillsWrap.appendChild(pill);
    });

    const clearBtn = createDeckButton('Clear Filters', callbacks.onClearFilters);
    clearBtn.dataset.pdFocusKey = 'clear-filters';

    filterStrip.append(stripLabel, pillsWrap, clearBtn);
    toolbarEl.appendChild(filterStrip);
  }

  if (activeFocusKey) {
    const nextTarget = toolbarEl.querySelector<HTMLElement>(
      `[data-pd-focus-key="${activeFocusKey}"]`
    );
    if (nextTarget && !(nextTarget as HTMLButtonElement).disabled) {
      nextTarget.focus();
    } else {
      toolbarEl.querySelector<HTMLElement>('[data-pd-focus-key="mode"]')?.focus();
    }
  }
}

export function renderDeckPageTabs(
  pageTabsEl: HTMLElement,
  config: DeckConfig,
  activePageId: string | null,
  mode: DeckMode,
  callbacks: {
    onSelectPage: (pageId: string) => void;
    onAddPage: (title: string) => void;
  },
  panelEl?: HTMLElement | null
): void {
  const activeEl =
    typeof document !== 'undefined' && pageTabsEl.contains(document.activeElement)
      ? (document.activeElement as HTMLElement)
      : null;
  const hadTabFocus = activeEl?.getAttribute('role') === 'tab';
  const hadAddFocus = activeEl?.dataset.pdPageAdd === 'true';

  const pages = config.pages ?? [];
  if (pages.length === 0) {
    pageTabsEl.style.display = 'none';
    pageTabsEl.innerHTML = '';
    if (panelEl) {
      panelEl.removeAttribute('role');
      panelEl.removeAttribute('aria-labelledby');
    }
    return;
  }

  const panelId = panelEl?.id || 'pd-page-panel';
  const effectiveActiveId =
    activePageId && pages.some((p) => p.id === activePageId)
      ? activePageId
      : pages[0]!.id;

  pageTabsEl.style.display = 'flex';
  pageTabsEl.innerHTML = '';

  let activeTabId = `${panelId}-tab-0`;
  const tabButtons: HTMLButtonElement[] = [];

  pages.forEach((page, idx) => {
    const isActive = page.id === effectiveActiveId;
    const tabId = `${panelId}-tab-${idx}`;
    if (isActive) activeTabId = tabId;

    const tab = document.createElement('button');
    tab.type = 'button';
    tab.id = tabId;
    tab.className = isActive ? 'pd-page-tab pd-page-tab-active' : 'pd-page-tab';
    tab.setAttribute('role', 'tab');
    tab.setAttribute('aria-selected', String(isActive));
    tab.setAttribute('aria-controls', panelId);
    tab.tabIndex = isActive ? 0 : -1;
    tab.dataset.pdPageId = page.id;
    tab.textContent = page.title;
    tab.addEventListener('click', () => callbacks.onSelectPage(page.id));
    tab.addEventListener('keydown', (ev) => {
      const isRtl = pageTabsEl.closest('[dir="rtl"]') !== null;
      let nextIdx: number | null = null;
      if (ev.key === 'ArrowRight') {
        nextIdx = isRtl
          ? (idx - 1 + pages.length) % pages.length
          : (idx + 1) % pages.length;
      } else if (ev.key === 'ArrowLeft') {
        nextIdx = isRtl
          ? (idx + 1) % pages.length
          : (idx - 1 + pages.length) % pages.length;
      } else if (ev.key === 'Home') {
        nextIdx = 0;
      } else if (ev.key === 'End') {
        nextIdx = pages.length - 1;
      }
      if (nextIdx === null) return;
      ev.preventDefault();
      const targetPage = pages[nextIdx];
      if (!targetPage) return;
      if (targetPage.id !== effectiveActiveId) {
        callbacks.onSelectPage(targetPage.id);
      } else {
        tabButtons[nextIdx]?.focus({ preventScroll: true });
      }
    });
    tabButtons.push(tab);
    pageTabsEl.appendChild(tab);
  });

  if (panelEl) {
    panelEl.setAttribute('role', 'tabpanel');
    panelEl.setAttribute('aria-labelledby', activeTabId);
  }

  if (mode === 'edit') {
    const addBtn = document.createElement('button');
    addBtn.type = 'button';
    addBtn.className = 'pd-page-tab pd-page-tab-add';
    addBtn.dataset.pdPageAdd = 'true';
    addBtn.textContent = '+ Page';
    addBtn.addEventListener('click', () => callbacks.onAddPage(`Page ${pages.length + 1}`));
    pageTabsEl.appendChild(addBtn);
  }

  if (hadTabFocus) {
    pageTabsEl
      .querySelector<HTMLElement>('[role="tab"][aria-selected="true"]')
      ?.focus({ preventScroll: true });
  } else if (hadAddFocus) {
    pageTabsEl
      .querySelector<HTMLElement>('[data-pd-page-add="true"]')
      ?.focus({ preventScroll: true });
  }
}

export function renderDeckBookmarkBar(
  bookmarkBarEl: HTMLElement,
  config: DeckConfig,
  mode: DeckMode,
  bookmarkFormOpen: boolean,
  callbacks: {
    onApplyBookmark: (id: string) => void;
    onRemoveBookmark: (id: string) => void;
    onSaveBookmark: (name: string) => void;
    onSetBookmarkFormOpen: (open: boolean) => void;
  }
): void {
  const bookmarks = config.bookmarks ?? [];
  if (bookmarks.length === 0 && mode !== 'edit') {
    bookmarkBarEl.style.display = 'none';
    bookmarkBarEl.innerHTML = '';
    return;
  }

  bookmarkBarEl.style.display = 'flex';
  bookmarkBarEl.innerHTML = '';

  const label = document.createElement('span');
  label.className = 'pd-bookmark-label';
  label.textContent = 'Views';
  bookmarkBarEl.appendChild(label);

  const list = document.createElement('div');
  list.className = 'pd-bookmark-list';
  for (const bm of bookmarks) {
    const itemWrap = document.createElement('div');
    itemWrap.className = 'pd-bookmark-item';

    const isActive = config.activeBookmarkId === bm.id;
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = isActive ? 'pd-btn pd-bookmark-pill pd-bookmark-pill-active' : 'pd-btn pd-bookmark-pill';
    btn.setAttribute('data-pd-bookmark-id', bm.id);
    btn.setAttribute('aria-pressed', String(isActive));
    if (bm.description) btn.title = bm.description;
    btn.textContent = bm.name;
    btn.addEventListener('click', () => {
      callbacks.onApplyBookmark(bm.id);
    });
    itemWrap.appendChild(btn);

    if (mode === 'edit') {
      const rmBtn = document.createElement('button');
      rmBtn.type = 'button';
      rmBtn.className = 'pd-btn-mini';
      rmBtn.setAttribute('data-pd-bookmark-remove', bm.id);
      rmBtn.setAttribute('aria-label', `Remove view ${bm.name}`);
      rmBtn.textContent = '×';
      rmBtn.addEventListener('click', () => {
        callbacks.onRemoveBookmark(bm.id);
      });
      itemWrap.appendChild(rmBtn);
    }

    list.appendChild(itemWrap);
  }
  bookmarkBarEl.appendChild(list);

  if (bookmarkFormOpen) {
    const form = document.createElement('div');
    form.className = 'pd-bookmark-form';

    const nameInput = document.createElement('input');
    nameInput.type = 'text';
    nameInput.className = 'pd-input pd-bookmark-input';
    nameInput.placeholder = 'View name (e.g. Q3 Exceptions)';
    nameInput.setAttribute('data-pd-bookmark-name-input', 'true');
    nameInput.setAttribute('aria-label', 'New bookmark view name');

    const confirmBtn = document.createElement('button');
    confirmBtn.type = 'button';
    confirmBtn.className = 'pd-btn pd-btn-primary pd-bookmark-save-btn';
    confirmBtn.setAttribute('data-pd-bookmark-save-confirm', 'true');
    confirmBtn.textContent = 'Save View';
    const commitSave = () => {
      const name = nameInput.value.trim();
      if (!name) return;
      callbacks.onSaveBookmark(name);
    };
    confirmBtn.addEventListener('click', commitSave);
    nameInput.addEventListener('keydown', (ev) => {
      if (ev.key === 'Enter') {
        ev.preventDefault();
        commitSave();
      } else if (ev.key === 'Escape') {
        ev.preventDefault();
        callbacks.onSetBookmarkFormOpen(false);
      }
    });

    const cancelBtn = document.createElement('button');
    cancelBtn.type = 'button';
    cancelBtn.className = 'pd-btn-mini';
    cancelBtn.textContent = 'Cancel';
    cancelBtn.addEventListener('click', () => {
      callbacks.onSetBookmarkFormOpen(false);
    });

    form.append(nameInput, confirmBtn, cancelBtn);
    bookmarkBarEl.appendChild(form);
  } else {
    const saveToggle = document.createElement('button');
    saveToggle.type = 'button';
    saveToggle.className = 'pd-btn-mini pd-bookmark-save-toggle';
    saveToggle.setAttribute('data-pd-bookmark-save-toggle', 'true');
    saveToggle.textContent = '+ Save View';
    saveToggle.addEventListener('click', () => {
      callbacks.onSetBookmarkFormOpen(true);
      bookmarkBarEl
        .querySelector<HTMLInputElement>('[data-pd-bookmark-name-input="true"]')
        ?.focus();
    });
    bookmarkBarEl.appendChild(saveToggle);
  }
}

export function renderDeckDrillBar(
  drillBarEl: HTMLElement,
  config: DeckConfig,
  navigationStack: DeckNavigationEntry[],
  activePageId: string | null,
  callbacks: {
    onNavigateBack: () => void;
    onResetNavigationPath: () => void;
  }
): void {
  if (navigationStack.length === 0) {
    drillBarEl.style.display = 'none';
    drillBarEl.innerHTML = '';
    return;
  }

  const topEntry = navigationStack[navigationStack.length - 1]!;
  const fromTitle =
    config.pages?.find((p) => p.id === topEntry.fromPageId)?.title ?? 'Origin';
  const currentTitle =
    config.pages?.find((p) => p.id === activePageId)?.title ?? topEntry.actionLabel;

  drillBarEl.style.display = 'flex';
  drillBarEl.innerHTML = '';

  const backBtn = document.createElement('button');
  backBtn.type = 'button';
  backBtn.className = 'pd-btn pd-drill-back-btn';
  backBtn.setAttribute('data-pd-drill-back', 'true');
  backBtn.textContent = `← Back to ${fromTitle}`;
  backBtn.addEventListener('click', callbacks.onNavigateBack);
  drillBarEl.appendChild(backBtn);

  const crumb = document.createElement('span');
  crumb.className = 'pd-drill-crumb';
  crumb.textContent = `${fromTitle} / ${currentTitle}`;
  drillBarEl.appendChild(crumb);

  if (topEntry.parameterSummary) {
    const ctxPill = document.createElement('span');
    ctxPill.className = 'pd-drill-context';
    ctxPill.setAttribute('data-pd-drill-context', 'true');
    ctxPill.textContent = topEntry.parameterSummary;
    drillBarEl.appendChild(ctxPill);
  }

  const resetLabel =
    topEntry.resetBehavior === 'restoreOrigin'
      ? 'Restores original context on back'
      : topEntry.resetBehavior === 'clearActionFilters'
        ? 'Clears drill filter on back'
        : 'Keeps filters on back';
  const meta = document.createElement('span');
  meta.className = 'pd-drill-meta';
  meta.textContent = resetLabel;
  drillBarEl.appendChild(meta);

  if (navigationStack.length > 1) {
    const resetPathBtn = document.createElement('button');
    resetPathBtn.type = 'button';
    resetPathBtn.className = 'pd-btn-mini';
    resetPathBtn.setAttribute('data-pd-drill-reset', 'true');
    resetPathBtn.textContent = 'Reset Path';
    resetPathBtn.addEventListener('click', callbacks.onResetNavigationPath);
    drillBarEl.appendChild(resetPathBtn);
  }
}

export function formatFilterPillRules(filters: FilterRule[]): string[] {
  return filters.map((rule) => {
    const formattedValue = Array.isArray(rule.value)
      ? rule.operator === 'between'
        ? `${String(rule.value[0])} to ${String(rule.value[1])}`
        : rule.value.map(String).join(', ')
      : `${rule.operator === 'gte' ? '>= ' : rule.operator === 'lte' ? '<= ' : ''}${String(rule.value)}`;
    return `${rule.field}: ${formattedValue}`;
  });
}
