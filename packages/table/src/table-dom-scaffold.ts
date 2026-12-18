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
.pt-table-root { box-sizing: border-box; }
.pt-table-controls button,
.pt-table-controls summary,
[data-pt-pagination] button,
[data-pt-pagination] select,
[data-pt-draft-bar] button,
[data-pt-row-edit-bar] button,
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
  outline: 2px solid var(--pd-accent, #2563eb);
  outline-offset: 2px;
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
  rootEl.style.display = 'flex';
  rootEl.style.flexDirection = 'column';
  rootEl.style.width = '100%';
  rootEl.style.maxWidth = '100%';
  rootEl.style.minWidth = '0';
  rootEl.style.height = '100%';
  rootEl.style.minHeight = '0';
  rootEl.style.boxSizing = 'border-box';
  rootEl.style.fontFamily = 'var(--pd-font-family, inherit)';
  rootEl.style.color = 'var(--pd-text, #0f172a)';

  const controlsEl = document.createElement('div');
  controlsEl.className = 'pt-table-controls';
  controlsEl.style.display = 'flex';
  controlsEl.style.alignItems = 'center';
  controlsEl.style.justifyContent = 'space-between';
  controlsEl.style.flexWrap = 'wrap';
  controlsEl.style.minWidth = '0';
  controlsEl.style.maxWidth = '100%';
  controlsEl.style.boxSizing = 'border-box';
  controlsEl.style.gap = '8px';
  controlsEl.style.paddingBottom = '8px';

  const findReplacePanelEl = document.createElement('div');
  findReplacePanelEl.style.cssText =
    'display:none;flex-direction:column;gap:6px;min-width:0;max-width:100%;box-sizing:border-box;padding:8px 10px;margin-bottom:8px;border-radius:6px;border:1px solid var(--pd-border, #cbd5e1);background:var(--pd-surface-subtle, #f8fafc)';

  const groupPanelEl = document.createElement('div');
  groupPanelEl.style.cssText =
    'display:none;align-items:center;flex-wrap:wrap;min-width:0;max-width:100%;box-sizing:border-box;gap:6px;padding:6px 10px;margin-bottom:6px;border-radius:6px;border:1px dashed var(--pd-border, #cbd5e1);background:var(--pd-surface-subtle, #f8fafc);font-size:12px';

  const filterChipsEl = document.createElement('div');
  filterChipsEl.setAttribute('data-pt-filter-chips', 'true');
  filterChipsEl.style.cssText =
    'display:none;align-items:center;flex-wrap:wrap;min-width:0;max-width:100%;box-sizing:border-box;gap:6px;padding-bottom:6px';

  const pivotPanelEl = document.createElement('div');
  pivotPanelEl.style.display = 'none';

  const rowEditBarEl = document.createElement('div');
  rowEditBarEl.className = 'pt-table-row-edit-bar';
  rowEditBarEl.setAttribute('data-pt-row-edit-bar', 'true');
  rowEditBarEl.setAttribute('role', 'status');
  rowEditBarEl.style.cssText =
    'display:none;align-items:center;justify-content:space-between;flex-wrap:wrap;gap:8px;padding:6px 10px;margin-bottom:6px;border-radius:6px;font-size:12px;color:var(--pd-text, #0f172a)';

  const countEl = document.createElement('span');
  countEl.style.fontSize = '12px';
  countEl.style.color = 'var(--pd-text-muted, #64748b)';

  const summaryEl = document.createElement('span');
  summaryEl.className = 'pt-table-selection-summary';
  summaryEl.style.fontSize = '12px';
  summaryEl.style.color = 'var(--pd-accent, #2563eb)';
  summaryEl.style.display = 'none';

  const editBannerEl = document.createElement('div');
  editBannerEl.className = 'pt-table-edit-banner';
  editBannerEl.setAttribute('role', 'alert');
  editBannerEl.style.display = 'none';
  editBannerEl.style.alignItems = 'center';
  editBannerEl.style.justifyContent = 'space-between';
  editBannerEl.style.flexWrap = 'wrap';
  editBannerEl.style.gap = '8px';
  editBannerEl.style.padding = '6px 10px';
  editBannerEl.style.marginBottom = '6px';
  editBannerEl.style.borderRadius = '6px';
  editBannerEl.style.fontSize = '12px';
  editBannerEl.style.color = 'var(--pd-text, #0f172a)';
  editBannerEl.style.border = '1px solid rgba(220, 38, 38, 0.35)';
  editBannerEl.style.background = 'rgba(220, 38, 38, 0.08)';

  const draftBarEl = document.createElement('div');
  draftBarEl.className = 'pt-table-draft-bar';
  draftBarEl.setAttribute('data-pt-draft-bar', 'true');
  draftBarEl.setAttribute('role', 'region');
  draftBarEl.setAttribute('aria-label', messages.draftStatusRegion);
  draftBarEl.style.display = 'none';
  draftBarEl.style.alignItems = 'center';
  draftBarEl.style.justifyContent = 'space-between';
  draftBarEl.style.flexWrap = 'wrap';
  draftBarEl.style.gap = '8px';
  draftBarEl.style.padding = '6px 10px';
  draftBarEl.style.marginBottom = '6px';
  draftBarEl.style.borderRadius = '6px';
  draftBarEl.style.fontSize = '12px';
  draftBarEl.style.border = '1px solid rgba(217, 119, 6, 0.35)';
  draftBarEl.style.background = 'rgba(245, 158, 11, 0.1)';
  draftBarEl.style.color = 'var(--pd-text, #0f172a)';

  const scrollerEl = document.createElement('div');
  scrollerEl.className = 'pt-table-scroller';
  scrollerEl.tabIndex = 0;
  scrollerEl.setAttribute('role', 'grid');
  scrollerEl.setAttribute('aria-label', messages.gridLabel);
  scrollerEl.style.flex = '1';
  scrollerEl.style.minHeight = '0';
  scrollerEl.style.minWidth = '0';
  scrollerEl.style.overflow = 'auto';
  scrollerEl.style.position = 'relative';
  scrollerEl.style.border = '1px solid var(--pd-border, #e2e8f0)';
  scrollerEl.style.borderRadius = '6px';
  scrollerEl.style.outline = 'none';

  const headerWrapEl = document.createElement('div');
  headerWrapEl.className = 'pt-table-header-wrap';
  headerWrapEl.setAttribute('role', 'rowgroup');
  headerWrapEl.style.position = 'sticky';
  headerWrapEl.style.top = '0';
  headerWrapEl.style.zIndex = '4';
  headerWrapEl.style.background = 'var(--pd-surface-subtle, #f1f5f9)';

  const groupHeaderEl = document.createElement('div');
  groupHeaderEl.className = 'pt-table-group-header';
  groupHeaderEl.style.display = 'none';
  groupHeaderEl.style.background = 'var(--pd-surface-subtle, #f1f5f9)';

  const headerEl = document.createElement('div');
  headerEl.className = 'pt-table-header';
  headerEl.setAttribute('role', 'row');
  headerEl.setAttribute('aria-rowindex', '1');
  headerEl.style.display = 'flex';
  headerEl.style.background = 'var(--pd-surface-subtle, #f1f5f9)';
  headerEl.style.borderBottom = '1px solid var(--pd-border, #e2e8f0)';
  headerEl.style.fontWeight = '600';

  const filterRowEl = document.createElement('div');
  filterRowEl.className = 'pt-table-filter-row';
  filterRowEl.style.display = 'none';
  filterRowEl.style.background = 'var(--pd-surface, #ffffff)';
  filterRowEl.style.borderBottom = '1px solid var(--pd-border, #e2e8f0)';

  headerWrapEl.append(groupHeaderEl, headerEl, filterRowEl);

  const spacerEl = document.createElement('div');
  spacerEl.setAttribute('role', 'rowgroup');
  spacerEl.style.position = 'relative';

  const viewportEl = document.createElement('div');
  viewportEl.id = 'pt-viewport-' + ++nextViewportId;
  viewportEl.className = 'pt-table-viewport';
  viewportEl.style.position = 'absolute';
  viewportEl.style.left = '0';
  viewportEl.style.right = '0';
  viewportEl.style.top = '0';

  const pinnedBottomEl = document.createElement('div');
  pinnedBottomEl.setAttribute('data-pt-pinned-bottom', 'true');
  pinnedBottomEl.style.cssText =
    'display:none;position:sticky;bottom:34px;z-index:3;background:var(--pd-surface-subtle, #f8fafc)';

  const totalsEl = document.createElement('div');
  totalsEl.setAttribute('data-pt-totals-row', 'true');
  totalsEl.setAttribute('role', 'row');
  totalsEl.style.display = 'none';
  totalsEl.style.alignItems = 'center';
  totalsEl.style.fontWeight = '600';
  totalsEl.style.fontSize = '12px';
  totalsEl.style.background = 'var(--pd-surface-subtle, #f1f5f9)';
  totalsEl.style.borderTop = '1px solid var(--pd-border, #cbd5e1)';
  totalsEl.style.position = 'sticky';
  totalsEl.style.bottom = '0';
  totalsEl.style.zIndex = '3';
  totalsEl.style.height = '34px';

  spacerEl.appendChild(viewportEl);
  scrollerEl.append(headerWrapEl, spacerEl, pinnedBottomEl, totalsEl);

  const bodyWrapEl = document.createElement('div');
  bodyWrapEl.style.cssText = 'display:flex;flex:1;min-height:0;min-width:0;gap:0';
  const sideBarEl = document.createElement('div');
  sideBarEl.style.display = 'none';
  bodyWrapEl.append(scrollerEl, sideBarEl);

  const statusBarEl = document.createElement('div');
  statusBarEl.style.cssText =
    'display:none;align-items:center;justify-content:space-between;flex-wrap:wrap;gap:8px;padding:6px 8px;margin-top:6px;border-radius:6px;border:1px solid var(--pd-border, #e2e8f0);background:var(--pd-surface-subtle, #f8fafc);font-size:12px;color:var(--pd-text, #0f172a)';

  const remoteBannerEl = document.createElement('div');
  remoteBannerEl.setAttribute('data-pt-remote-banner', 'true');
  remoteBannerEl.setAttribute('role', 'status');
  remoteBannerEl.style.display = 'none';
  remoteBannerEl.style.alignItems = 'center';
  remoteBannerEl.style.justifyContent = 'space-between';
  remoteBannerEl.style.flexWrap = 'wrap';
  remoteBannerEl.style.minWidth = '0';
  remoteBannerEl.style.maxWidth = '100%';
  remoteBannerEl.style.gap = '8px';
  remoteBannerEl.style.padding = '6px 10px';
  remoteBannerEl.style.marginBottom = '6px';
  remoteBannerEl.style.borderRadius = '6px';
  remoteBannerEl.style.fontSize = '12px';
  remoteBannerEl.style.background = 'rgba(239, 68, 68, 0.1)';
  remoteBannerEl.style.border = '1px solid rgba(239, 68, 68, 0.35)';
  remoteBannerEl.style.color = '#b91c1c';

  const remoteExportBannerEl = document.createElement('div');
  remoteExportBannerEl.setAttribute('data-pt-remote-export-banner', 'true');
  remoteExportBannerEl.setAttribute('role', 'region');
  remoteExportBannerEl.setAttribute('aria-label', messages.remoteExportRegion);
  remoteExportBannerEl.style.cssText =
    'display:none;align-items:center;justify-content:space-between;flex-wrap:wrap;min-width:0;max-width:100%;box-sizing:border-box;gap:8px;padding:6px 10px;margin-bottom:6px;border-radius:6px;font-size:12px';

  const paginationEl = document.createElement('div');
  paginationEl.setAttribute('data-pt-pagination', 'true');
  paginationEl.style.display = 'none';
  paginationEl.style.alignItems = 'center';
  paginationEl.style.justifyContent = 'space-between';
  paginationEl.style.flexWrap = 'wrap';
  paginationEl.style.minWidth = '0';
  paginationEl.style.maxWidth = '100%';
  paginationEl.style.gap = '10px';
  paginationEl.style.paddingTop = '8px';
  paginationEl.style.fontSize = '12px';
  paginationEl.style.color = 'var(--pd-text-muted, #64748b)';

  const pinnedRecordsEl = document.createElement('div');
  pinnedRecordsEl.setAttribute('role', 'region');
  pinnedRecordsEl.setAttribute('aria-label', messages.pinnedRecords);
  pinnedRecordsEl.tabIndex = 0;
  pinnedRecordsEl.hidden = true;
  pinnedRecordsEl.style.cssText = 'max-height:35%;overflow:auto';

  const rowActionStatus = document.createElement('span');
  rowActionStatus.setAttribute('role', 'status');

  const liveAnnouncerEl = document.createElement('div');
  liveAnnouncerEl.setAttribute('data-pt-live-announcer', 'true');
  liveAnnouncerEl.setAttribute('role', 'status');
  liveAnnouncerEl.setAttribute('aria-live', 'polite');
  liveAnnouncerEl.setAttribute('aria-atomic', 'true');
  liveAnnouncerEl.style.cssText =
    'position:absolute;width:1px;height:1px;overflow:hidden;clip-path:inset(50%);white-space:nowrap';

  rootEl.append(
    controlsEl,
    findReplacePanelEl,
    groupPanelEl,
    filterChipsEl,
    pivotPanelEl,
    rowEditBarEl,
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
