import type { ResolvedTableMessages } from './messages.js';

let nextViewportId = 0;

export interface TableDomScaffold {
  rootEl: HTMLElement;
  controlsEl: HTMLElement;
  findReplacePanelEl: HTMLElement;
  groupPanelEl: HTMLElement;
  filterChipsEl: HTMLElement;
  pivotPanelEl: HTMLElement;
  rowEditBarEl: HTMLElement;
  bulkActionBarEl: HTMLElement;
  countEl: HTMLElement;
  summaryEl: HTMLElement;
  editBannerEl: HTMLElement;
  draftBarEl: HTMLElement;
  scrollerEl: HTMLElement;
  headerWrapEl: HTMLElement;
  groupHeaderEl: HTMLElement;
  headerEl: HTMLElement;
  filterRowEl: HTMLElement;
  spacerEl: HTMLElement;
  viewportEl: HTMLElement;
  pinnedBottomEl: HTMLElement;
  totalsEl: HTMLElement;
  bodyWrapEl: HTMLElement;
  sideBarEl: HTMLElement;
  statusBarEl: HTMLElement;
  remoteBannerEl: HTMLElement;
  remoteExportBannerEl: HTMLElement;
  paginationEl: HTMLElement;
  pinnedRecordsEl: HTMLElement;
  rowActionStatus: HTMLElement;
  liveAnnouncerEl: HTMLElement;
}

const BASE_STYLE_CSS = `
@layer pallattu {
  .pt-table-root {
    display: flex;
    flex-direction: column;
    container-type: inline-size;
    container-name: pt-table;
    width: 100%;
    max-width: 100%;
    min-width: 0;
    height: 100%;
    min-height: 0;
    box-sizing: border-box;
    font-family: var(--pd-font-family, inherit);
    color: var(--pd-text, #0f172a);
  }
  .pt-table-controls {
    display: flex;
    align-items: center;
    justify-content: space-between;
    flex-wrap: wrap;
    min-width: 0;
    max-width: 100%;
    box-sizing: border-box;
    gap: 8px;
    padding-bottom: 8px;
  }
  .pt-table-find-replace-panel {
    flex-direction: column;
    gap: 6px;
    min-width: 0;
    max-width: 100%;
    box-sizing: border-box;
    padding: 8px 10px;
    margin-bottom: 8px;
    border-radius: 6px;
    border: 1px solid var(--pd-border, #cbd5e1);
    background: var(--pd-surface-subtle, #f1f5f9);
  }
  .pt-table-group-panel {
    align-items: center;
    flex-wrap: wrap;
    min-width: 0;
    max-width: 100%;
    box-sizing: border-box;
    gap: 6px;
    padding: 6px 10px;
    margin-bottom: 6px;
    border-radius: 6px;
    border: 1px dashed var(--pd-border, #cbd5e1);
    background: var(--pd-surface-subtle, #f1f5f9);
    font-size: 12px;
  }
  .pt-table-filter-chips {
    align-items: center;
    flex-wrap: wrap;
    min-width: 0;
    max-width: 100%;
    box-sizing: border-box;
    gap: 6px;
    padding-bottom: 6px;
  }
  .pt-table-row-edit-bar {
    align-items: center;
    justify-content: space-between;
    flex-wrap: wrap;
    gap: 8px;
    padding: 6px 10px;
    margin-bottom: 6px;
    border-radius: 6px;
    font-size: 12px;
    color: var(--pd-text, #0f172a);
  }
  .pt-table-bulk-bar {
    align-items: center;
    justify-content: space-between;
    flex-wrap: wrap;
    gap: 8px;
    padding: 6px 10px;
    margin-bottom: 6px;
    border-radius: 6px;
    border: 1px solid var(--pd-accent, #1d4ed8);
    background: var(--pd-surface-raised, var(--pd-surface-subtle, #f1f5f9));
    font-size: 12px;
    color: var(--pd-text, #0f172a);
    box-shadow: var(--pd-shadow-sm, 0 1px 2px rgba(15, 23, 42, 0.06));
  }
  .pt-table-bulk-count {
    font-weight: 600;
    font-variant-numeric: tabular-nums;
    color: var(--pd-accent, #1d4ed8);
  }
  .pt-table-bulk-actions {
    display: inline-flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 6px;
  }
  .pt-table-bulk-btn {
    appearance: none;
    padding: 3px 10px;
    border-radius: 5px;
    border: 1px solid var(--pd-border, #cbd5e1);
    background: var(--pd-surface, #ffffff);
    color: var(--pd-text, #0f172a);
    font: inherit;
    font-size: 12px;
    font-weight: 600;
    cursor: pointer;
  }
  .pt-table-bulk-btn--primary {
    background: var(--pd-accent, #1d4ed8);
    border-color: var(--pd-accent, #1d4ed8);
    color: var(--pd-accent-contrast, #ffffff);
  }
  .pt-table-bulk-btn--danger {
    color: #b91c1c;
    border-color: rgba(220, 38, 38, 0.4);
  }
  .pt-table-header-wrap,
  [data-pt-pin-edge] {
    transition: box-shadow var(--pd-duration-fast, 120ms) var(--pd-ease-standard, cubic-bezier(0.2, 0, 0, 1));
  }
  .pt-table-scroller[data-pt-scroll-top="true"] .pt-table-header-wrap {
    box-shadow: 0 2px 6px rgba(15, 23, 42, 0.1);
  }
  .pt-table-scroller[data-pt-scroll-start="true"] [data-pt-pin-edge="start"] {
    box-shadow: 4px 0 8px -2px rgba(15, 23, 42, 0.14);
  }
  .pt-table-scroller[data-pt-scroll-end="true"] [data-pt-pin-edge="end"] {
    box-shadow: -4px 0 8px -2px rgba(15, 23, 42, 0.14);
  }
  .pt-table-root[dir="rtl"] .pt-table-scroller[data-pt-scroll-start="true"] [data-pt-pin-edge="start"] {
    box-shadow: -4px 0 8px -2px rgba(15, 23, 42, 0.14);
  }
  .pt-table-root[dir="rtl"] .pt-table-scroller[data-pt-scroll-end="true"] [data-pt-pin-edge="end"] {
    box-shadow: 4px 0 8px -2px rgba(15, 23, 42, 0.14);
  }
  .pt-table-count {
    font-size: 12px;
    color: var(--pd-text-muted, #475569);
    font-variant-numeric: tabular-nums;
  }
  .pt-table-selection-summary {
    font-size: 12px;
    color: var(--pd-accent, #1d4ed8);
    font-variant-numeric: tabular-nums;
  }
  .pt-table-cell-numeric {
    font-variant-numeric: tabular-nums;
  }
  .pt-table-edit-banner {
    align-items: center;
    justify-content: space-between;
    flex-wrap: wrap;
    gap: 8px;
    padding: 6px 10px;
    margin-bottom: 6px;
    border-radius: 6px;
    font-size: 12px;
    color: var(--pd-text, #0f172a);
    border: 1px solid rgba(220, 38, 38, 0.35);
    background: rgba(220, 38, 38, 0.08);
  }
  .pt-table-draft-bar {
    align-items: center;
    justify-content: space-between;
    flex-wrap: wrap;
    gap: 8px;
    padding: 6px 10px;
    margin-bottom: 6px;
    border-radius: 6px;
    font-size: 12px;
    border: 1px solid rgba(217, 119, 6, 0.35);
    background: rgba(245, 158, 11, 0.1);
    color: var(--pd-text, #0f172a);
  }
  .pt-table-scroller {
    flex: 1;
    min-height: 0;
    min-width: 0;
    overflow: auto;
    position: relative;
    border: 1px solid var(--pd-border, #cbd5e1);
    border-radius: 6px;
    outline: none;
  }
  .pt-table-header-wrap {
    position: sticky;
    top: 0;
    z-index: 4;
    background: var(--pd-surface-raised, var(--pd-surface-subtle, #f1f5f9));
  }
  .pt-table-group-header {
    background: var(--pd-surface-raised, var(--pd-surface-subtle, #f1f5f9));
  }
  .pt-table-header {
    display: flex;
    background: var(--pd-surface-raised, var(--pd-surface-subtle, #f1f5f9));
    border-bottom: 1px solid var(--pd-border, #cbd5e1);
    font-weight: 600;
  }
  .pt-table-filter-row {
    background: var(--pd-surface, #ffffff);
    border-bottom: 1px solid var(--pd-border, #cbd5e1);
  }
  .pt-table-spacer {
    position: relative;
  }
  .pt-table-viewport {
    position: absolute;
    left: 0;
    right: 0;
    top: 0;
  }
  .pt-table-pinned-bottom {
    position: sticky;
    bottom: 34px;
    z-index: 3;
    background: var(--pd-surface-subtle, #f1f5f9);
  }
  .pt-table-totals-row {
    align-items: center;
    font-weight: 600;
    font-size: 12px;
    font-variant-numeric: tabular-nums;
    background: var(--pd-surface-raised, var(--pd-surface-subtle, #f1f5f9));
    border-top: 1px solid var(--pd-border, #cbd5e1);
    position: sticky;
    bottom: 0;
    z-index: 3;
    height: 34px;
  }
  .pt-table-body-wrap {
    display: flex;
    flex: 1;
    min-height: 0;
    min-width: 0;
    gap: 0;
  }
  .pt-table-status-bar {
    align-items: center;
    justify-content: space-between;
    flex-wrap: wrap;
    gap: 8px;
    padding: 6px 8px;
    margin-top: 6px;
    border-radius: 6px;
    border: 1px solid var(--pd-border, #cbd5e1);
    background: var(--pd-surface-subtle, #f1f5f9);
    font-size: 12px;
    font-variant-numeric: tabular-nums;
    color: var(--pd-text, #0f172a);
  }
  .pt-table-remote-banner {
    align-items: center;
    justify-content: space-between;
    flex-wrap: wrap;
    min-width: 0;
    max-width: 100%;
    gap: 8px;
    padding: 6px 10px;
    margin-bottom: 6px;
    border-radius: 6px;
    font-size: 12px;
    background: rgba(239, 68, 68, 0.1);
    border: 1px solid rgba(239, 68, 68, 0.35);
    color: #b91c1c;
  }
  .pt-table-remote-export-banner {
    align-items: center;
    justify-content: space-between;
    flex-wrap: wrap;
    min-width: 0;
    max-width: 100%;
    box-sizing: border-box;
    gap: 8px;
    padding: 6px 10px;
    margin-bottom: 6px;
    border-radius: 6px;
    font-size: 12px;
  }
  .pt-table-pagination {
    align-items: center;
    justify-content: space-between;
    flex-wrap: wrap;
    min-width: 0;
    max-width: 100%;
    gap: 10px;
    padding-top: 8px;
    font-size: 12px;
    font-variant-numeric: tabular-nums;
    color: var(--pd-text-muted, #475569);
  }
  [data-pt-header-menu],
  [data-pt-columns-menu],
  [data-pt-context-menu],
  [data-pt-filter-popover] {
    background: var(--pd-surface-overlay, var(--pd-surface, #ffffff));
  }
  .pt-table-pinned-records {
    max-height: 35%;
    overflow: auto;
  }
  .pt-table-live-announcer {
    position: absolute;
    width: 1px;
    height: 1px;
    overflow: hidden;
    clip-path: inset(50%);
    white-space: nowrap;
  }
  .pt-table-controls button,
  .pt-table-controls summary,
  [data-pt-pagination] button,
  [data-pt-pagination] select,
  [data-pt-draft-bar] button,
  [data-pt-row-edit-bar] button,
  [data-pt-bulk-bar] button,
  [data-pt-edit-banner] button,
  [data-pt-remote-banner] button,
  [data-pt-remote-export-banner] button,
  [data-pt-filter-chips] button,
  [data-pt-group-panel] button,
  [data-pt-header-menu] button,
  [data-pt-columns-menu] button,
  [data-pt-context-menu] button,
  [data-pt-filter-popover] button,
  [data-pt-filter-popover] select,
  [data-pt-find-replace-panel] button,
  [data-pt-find-replace-panel] select {
    min-height: 24px;
    min-width: 24px;
    box-sizing: border-box;
  }
  .pt-table-root button:focus-visible,
  .pt-table-root summary:focus-visible,
  .pt-table-root input:focus-visible,
  .pt-table-root select:focus-visible,
  .pt-table-root textarea:focus-visible,
  .pt-table-root [tabindex]:focus-visible,
  [data-pt-header-menu] button:focus-visible,
  [data-pt-columns-menu] button:focus-visible,
  [data-pt-context-menu] button:focus-visible,
  [data-pt-filter-popover] button:focus-visible,
  [data-pt-filter-popover] input:focus-visible,
  [data-pt-filter-popover] select:focus-visible,
  [data-pt-find-replace-panel] button:focus-visible,
  [data-pt-find-replace-panel] input:focus-visible,
  [data-pt-find-replace-panel] select:focus-visible {
    outline: 2px solid var(--pd-accent, #1d4ed8);
    outline-offset: 2px;
  }
  @container pt-table (max-width: 520px) {
    .pt-table-controls {
      flex-direction: column;
      align-items: stretch;
      gap: 6px;
    }
    .pt-table-controls input[type="search"],
    .pt-table-controls input[type="text"] {
      width: 100%;
      max-width: 100%;
      flex: 1 1 100%;
    }
    .pt-table-pagination,
    .pt-table-status-bar {
      flex-direction: column;
      align-items: flex-start;
      gap: 6px;
    }
    .pt-table-body-wrap {
      flex-direction: column;
    }
  }
  .pt-col-resize-handle {
    width: 6px;
  }
  @media (pointer: coarse) {
    .pt-table-controls button,
    .pt-table-controls summary,
    [data-pt-pagination] button,
    [data-pt-pagination] select,
    [data-pt-draft-bar] button,
    [data-pt-row-edit-bar] button,
    [data-pt-bulk-bar] button,
    [data-pt-edit-banner] button,
    [data-pt-remote-banner] button,
    [data-pt-remote-export-banner] button,
    [data-pt-filter-chips] button,
    [data-pt-group-panel] button,
    [data-pt-header-menu] button,
    [data-pt-columns-menu] button,
    [data-pt-context-menu] button,
    [data-pt-filter-popover] button,
    [data-pt-filter-popover] select,
    [data-pt-find-replace-panel] button,
    [data-pt-find-replace-panel] select,
    [data-pt-header-menu-btn],
    [data-pt-row-drag-handle] {
      min-height: 40px;
      min-width: 40px;
    }
    .pt-col-resize-handle {
      width: 20px;
    }
  }
  @media (forced-colors: active) {
    .pt-table-scroller,
    .pt-table-header,
    .pt-table-totals-row,
    [data-pt-header-menu],
    [data-pt-columns-menu],
    [data-pt-context-menu],
    [data-pt-filter-popover] {
      border-color: CanvasText;
    }
    .pt-table-root button:focus-visible,
    .pt-table-root summary:focus-visible,
    .pt-table-root input:focus-visible,
    .pt-table-root select:focus-visible,
    .pt-table-root textarea:focus-visible,
    .pt-table-root [tabindex]:focus-visible {
      outline: 2px solid Highlight;
      outline-offset: 2px;
    }
  }
  @media (prefers-reduced-motion: reduce) {
    .pt-table-header-wrap,
    [data-pt-pin-edge],
    .pt-table-root * {
      transition: none !important;
      animation: none !important;
    }
  }
}
`.trim();

/** Injects base responsive & accessible focus styles once per document or shadow root. */
export function ensureTableBaseStyles(rootEl: HTMLElement): void {
  if (typeof document === 'undefined') return;
  const rootNode = rootEl.getRootNode();
  const host = rootNode instanceof ShadowRoot ? rootNode : document.head;
  if (!host || host.querySelector('style[data-pt-base-styles="true"]')) return;
  const styleEl = document.createElement('style');
  styleEl.setAttribute('data-pt-base-styles', 'true');
  styleEl.textContent = BASE_STYLE_CSS;
  host.appendChild(styleEl);
}

/** Creates and wires the standalone Table DOM skeleton with accessibility roles and fallback tokens. */
export function createTableDomScaffold(messages: ResolvedTableMessages): TableDomScaffold {
  const rootEl = document.createElement('div');
  rootEl.className = 'pt-table-root';

  const controlsEl = document.createElement('div');
  controlsEl.className = 'pt-table-controls';

  const findReplacePanelEl = document.createElement('div');
  findReplacePanelEl.className = 'pt-table-find-replace-panel';
  findReplacePanelEl.style.display = 'none';

  const groupPanelEl = document.createElement('div');
  groupPanelEl.className = 'pt-table-group-panel';
  groupPanelEl.style.display = 'none';

  const filterChipsEl = document.createElement('div');
  filterChipsEl.className = 'pt-table-filter-chips';
  filterChipsEl.setAttribute('data-pt-filter-chips', 'true');
  filterChipsEl.style.display = 'none';

  const pivotPanelEl = document.createElement('div');
  pivotPanelEl.className = 'pt-table-pivot-panel';
  pivotPanelEl.style.display = 'none';

  const rowEditBarEl = document.createElement('div');
  rowEditBarEl.className = 'pt-table-row-edit-bar';
  rowEditBarEl.setAttribute('data-pt-row-edit-bar', 'true');
  rowEditBarEl.setAttribute('role', 'status');
  rowEditBarEl.style.display = 'none';

  const bulkActionBarEl = document.createElement('div');
  bulkActionBarEl.className = 'pt-table-bulk-bar';
  bulkActionBarEl.setAttribute('data-pt-bulk-bar', 'true');
  bulkActionBarEl.setAttribute('role', 'region');
  bulkActionBarEl.setAttribute('aria-label', 'Bulk actions');
  bulkActionBarEl.style.display = 'none';

  const countEl = document.createElement('span');
  countEl.className = 'pt-table-count';

  const summaryEl = document.createElement('span');
  summaryEl.className = 'pt-table-selection-summary';
  summaryEl.style.display = 'none';

  const editBannerEl = document.createElement('div');
  editBannerEl.className = 'pt-table-edit-banner';
  editBannerEl.setAttribute('role', 'alert');
  editBannerEl.style.display = 'none';

  const draftBarEl = document.createElement('div');
  draftBarEl.className = 'pt-table-draft-bar';
  draftBarEl.setAttribute('data-pt-draft-bar', 'true');
  draftBarEl.setAttribute('role', 'region');
  draftBarEl.setAttribute('aria-label', messages.draftStatusRegion);
  draftBarEl.style.display = 'none';

  const scrollerEl = document.createElement('div');
  scrollerEl.className = 'pt-table-scroller';
  scrollerEl.tabIndex = 0;
  scrollerEl.setAttribute('role', 'grid');
  scrollerEl.setAttribute('aria-label', messages.gridLabel);

  const headerWrapEl = document.createElement('div');
  headerWrapEl.className = 'pt-table-header-wrap';
  headerWrapEl.setAttribute('role', 'rowgroup');

  const groupHeaderEl = document.createElement('div');
  groupHeaderEl.className = 'pt-table-group-header';
  groupHeaderEl.style.display = 'none';

  const headerEl = document.createElement('div');
  headerEl.className = 'pt-table-header';
  headerEl.setAttribute('role', 'row');
  headerEl.setAttribute('aria-rowindex', '1');

  const filterRowEl = document.createElement('div');
  filterRowEl.className = 'pt-table-filter-row';
  filterRowEl.style.display = 'none';

  headerWrapEl.append(groupHeaderEl, headerEl, filterRowEl);

  const spacerEl = document.createElement('div');
  spacerEl.className = 'pt-table-spacer';
  spacerEl.setAttribute('role', 'rowgroup');

  const viewportEl = document.createElement('div');
  viewportEl.id = 'pt-viewport-' + ++nextViewportId;
  viewportEl.className = 'pt-table-viewport';

  const pinnedBottomEl = document.createElement('div');
  pinnedBottomEl.className = 'pt-table-pinned-bottom';
  pinnedBottomEl.setAttribute('data-pt-pinned-bottom', 'true');
  pinnedBottomEl.style.display = 'none';

  const totalsEl = document.createElement('div');
  totalsEl.className = 'pt-table-totals-row';
  totalsEl.setAttribute('data-pt-totals-row', 'true');
  totalsEl.setAttribute('role', 'row');
  totalsEl.style.display = 'none';

  spacerEl.appendChild(viewportEl);
  scrollerEl.append(headerWrapEl, spacerEl, pinnedBottomEl, totalsEl);

  const bodyWrapEl = document.createElement('div');
  bodyWrapEl.className = 'pt-table-body-wrap';
  const sideBarEl = document.createElement('div');
  sideBarEl.className = 'pt-table-sidebar';
  sideBarEl.style.display = 'none';
  bodyWrapEl.append(scrollerEl, sideBarEl);

  const statusBarEl = document.createElement('div');
  statusBarEl.className = 'pt-table-status-bar';
  statusBarEl.style.display = 'none';

  const remoteBannerEl = document.createElement('div');
  remoteBannerEl.className = 'pt-table-remote-banner';
  remoteBannerEl.setAttribute('data-pt-remote-banner', 'true');
  remoteBannerEl.setAttribute('role', 'status');
  remoteBannerEl.style.display = 'none';

  const remoteExportBannerEl = document.createElement('div');
  remoteExportBannerEl.className = 'pt-table-remote-export-banner';
  remoteExportBannerEl.setAttribute('data-pt-remote-export-banner', 'true');
  remoteExportBannerEl.setAttribute('role', 'region');
  remoteExportBannerEl.setAttribute('aria-label', messages.remoteExportRegion);
  remoteExportBannerEl.style.display = 'none';

  const paginationEl = document.createElement('div');
  paginationEl.className = 'pt-table-pagination';
  paginationEl.setAttribute('data-pt-pagination', 'true');
  paginationEl.style.display = 'none';

  const pinnedRecordsEl = document.createElement('div');
  pinnedRecordsEl.className = 'pt-table-pinned-records';
  pinnedRecordsEl.setAttribute('role', 'region');
  pinnedRecordsEl.setAttribute('aria-label', messages.pinnedRecords);
  pinnedRecordsEl.tabIndex = 0;
  pinnedRecordsEl.hidden = true;

  const rowActionStatus = document.createElement('span');
  rowActionStatus.className = 'pt-table-row-action-status';
  rowActionStatus.setAttribute('role', 'status');

  const liveAnnouncerEl = document.createElement('div');
  liveAnnouncerEl.className = 'pt-table-live-announcer';
  liveAnnouncerEl.setAttribute('data-pt-live-announcer', 'true');
  liveAnnouncerEl.setAttribute('aria-live', 'polite');
  liveAnnouncerEl.setAttribute('aria-atomic', 'true');

  rootEl.append(
    controlsEl,
    findReplacePanelEl,
    groupPanelEl,
    filterChipsEl,
    pivotPanelEl,
    rowEditBarEl,
    bulkActionBarEl,
    draftBarEl,
    editBannerEl,
    remoteBannerEl,
    remoteExportBannerEl,
    pinnedRecordsEl,
    bodyWrapEl,
    paginationEl,
    statusBarEl,
    liveAnnouncerEl
  );

  return {
    rootEl,
    controlsEl,
    findReplacePanelEl,
    groupPanelEl,
    filterChipsEl,
    pivotPanelEl,
    rowEditBarEl,
    bulkActionBarEl,
    countEl,
    summaryEl,
    editBannerEl,
    draftBarEl,
    scrollerEl,
    headerWrapEl,
    groupHeaderEl,
    headerEl,
    filterRowEl,
    spacerEl,
    viewportEl,
    pinnedBottomEl,
    totalsEl,
    bodyWrapEl,
    sideBarEl,
    statusBarEl,
    remoteBannerEl,
    remoteExportBannerEl,
    paginationEl,
    pinnedRecordsEl,
    rowActionStatus,
    liveAnnouncerEl,
  };
}
