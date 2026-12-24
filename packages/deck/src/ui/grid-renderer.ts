import { reflowForColumns, type LayoutItem } from '@pallattu/layout';
import { sanitizeWidgetState } from '../core/bookmarks.js';
import { resolveNarrowLayout, type PaginatedSheet } from '../core/composition.js';
import { DASHBOARD_TEMPLATES, type DashboardTemplateId } from '../core/templates.js';
import type {
  DeckConfig,
  DeckLayoutViewport,
  DeckMode,
  DeckSectionConfig,
  WidgetConditionalTone,
  WidgetConfig,
} from '../core/types.js';
import { destroyWidgetInstanceSafely, type MountedWidget } from './widget-card.js';

export function createSectionHeaderEl(
  section: DeckSectionConfig,
  onToggleCollapsed: (sectionId: string) => void
): HTMLElement {
  const header = document.createElement('div');
  header.className = 'pd-section-header';

  const titleWrap = document.createElement('div');
  titleWrap.className = 'pd-section-title-wrap';

  if (section.collapsible) {
    const toggleBtn = document.createElement('button');
    toggleBtn.type = 'button';
    toggleBtn.className = 'pd-section-toggle';
    toggleBtn.setAttribute('data-pd-section-toggle', section.id);
    toggleBtn.setAttribute('aria-expanded', String(!section.collapsed));
    toggleBtn.textContent = section.collapsed ? '▸' : '▾';
    toggleBtn.setAttribute(
      'aria-label',
      `${section.collapsed ? 'Expand' : 'Collapse'} ${section.title}`
    );
    toggleBtn.addEventListener('click', () => onToggleCollapsed(section.id));
    titleWrap.appendChild(toggleBtn);
  }

  const heading = document.createElement('h2');
  heading.className = 'pd-section-title';
  heading.textContent = section.title;
  titleWrap.appendChild(heading);

  if (section.description) {
    const desc = document.createElement('span');
    desc.className = 'pd-section-desc';
    desc.textContent = section.description;
    titleWrap.appendChild(desc);
  }

  header.appendChild(titleWrap);

  if (section.pageBreakBefore) {
    const pill = document.createElement('span');
    pill.className = 'pd-section-break-pill';
    pill.textContent = 'Page break before';
    header.appendChild(pill);
  }

  return header;
}

export interface ResolvedWidgetRenderEntry {
  widget: WidgetConfig;
  visible: boolean;
  tone: WidgetConditionalTone;
}

export function renderDeckGrid(
  gridEl: HTMLElement,
  params: {
    config: DeckConfig;
    resolvedWidgets: ResolvedWidgetRenderEntry[];
    mode: DeckMode;
    selectedWidgetId: string | null;
    effectiveColumns: number;
    layoutViewport: DeckLayoutViewport;
    printPreview: boolean;
    visibleGroups: Array<{ section: DeckSectionConfig | null; widgets: WidgetConfig[] }>;
    previewSheets: PaginatedSheet[];
    mountedWidgets: Map<string, MountedWidget>;
    widgetStates: Map<string, Record<string, unknown>>;
    skipUnmountStateSnapshot?: boolean;
    layoutItems: LayoutItem[];
    ensureMountedWidgetCard: (
      entry: ResolvedWidgetRenderEntry,
      options?: {
        isNarrowEdit?: boolean;
        hiddenOnNarrow?: boolean;
        canMoveUp?: boolean;
        canMoveDown?: boolean;
      }
    ) => MountedWidget;
    applyGridPosition: (cardEl: HTMLElement, widget: WidgetConfig) => void;
    onToggleSectionCollapsed: (sectionId: string) => void;
    canAddWidgets?: boolean;
    onEmptyAddWidget?: () => void;
    onApplyTemplate?: (templateId: DashboardTemplateId) => void;
  }
): void {
  const {
    config,
    resolvedWidgets,
    mode,
    effectiveColumns,
    layoutViewport,
    printPreview,
    visibleGroups,
    previewSheets,
    mountedWidgets,
    widgetStates,
  } = params;

  const focusedEl =
    typeof document !== 'undefined' &&
    document.activeElement instanceof HTMLElement &&
    gridEl.contains(document.activeElement)
      ? document.activeElement
      : null;
  const focusedSectionToggleId = focusedEl?.getAttribute('data-pd-section-toggle') ?? null;

  const commitGridChildren = (node: Node): void => {
    gridEl.replaceChildren(node);
    if (focusedEl && focusedEl.isConnected && document.activeElement !== focusedEl) {
      focusedEl.focus({ preventScroll: true });
    } else if (focusedSectionToggleId) {
      const nextToggle = gridEl.querySelector<HTMLElement>(
        `[data-pd-section-toggle="${focusedSectionToggleId}"]`
      );
      nextToggle?.focus({ preventScroll: true });
    }
  };

  // DK13: Only widgets belonging to visible groups should render across desktop and narrow views.
  const visibleGroupWidgetIds = new Set<string>();
  for (const g of visibleGroups) {
    for (const w of g.widgets) visibleGroupWidgetIds.add(w.id);
  }
  const effectiveResolvedWidgets = resolvedWidgets.filter((r) =>
    visibleGroupWidgetIds.has(r.widget.id)
  );
  const resolvedMap = new Map(effectiveResolvedWidgets.map((r) => [r.widget.id, r]));
  const hasSections = visibleGroups.some((g) => g.section !== null);
  const collapsedSectionIds = new Set(
    visibleGroups.filter((g) => g.section?.collapsed).map((g) => g.section!.id)
  );
  const isNarrowMode =
    effectiveColumns === 1 &&
    (Boolean(config.narrowLayout?.length) || layoutViewport === 'narrow');

  const narrowCandidateWidgets =
    mode === 'view'
      ? effectiveResolvedWidgets
          .filter((r) => !r.widget.sectionId || !collapsedSectionIds.has(r.widget.sectionId))
          .map((r) => r.widget)
      : effectiveResolvedWidgets.map((r) => r.widget);

  const activeRenderedIds = new Set<string>();
  if (printPreview) {
    for (const sheet of previewSheets) {
      for (const g of sheet.sections) {
        for (const w of g.widgets) activeRenderedIds.add(w.id);
      }
    }
  } else if (isNarrowMode) {
    const narrowItems = resolveNarrowLayout(narrowCandidateWidgets, config.narrowLayout);
    for (const item of narrowItems) {
      if (mode === 'view' && item.hiddenOnNarrow) continue;
      activeRenderedIds.add(item.widget.id);
    }
  } else if (hasSections) {
    for (const g of visibleGroups) {
      if (g.section?.collapsed && mode === 'view') continue;
      for (const w of g.widgets) activeRenderedIds.add(w.id);
    }
  } else {
    for (const r of effectiveResolvedWidgets) activeRenderedIds.add(r.widget.id);
  }

  for (const [id, mounted] of mountedWidgets.entries()) {
    if (!activeRenderedIds.has(id)) {
      if (!params.skipUnmountStateSnapshot) {
        const snapshot = sanitizeWidgetState(mounted.instance?.getState?.());
        if (snapshot) {
          widgetStates.set(id, snapshot);
        }
      }
      destroyWidgetInstanceSafely(mounted.instance);
      mounted.cardEl.remove();
      mountedWidgets.delete(id);
    }
  }

  if (effectiveResolvedWidgets.length === 0 && !hasSections) {
    gridEl.classList.remove('pd-grid-composed');
    const emptyEl = document.createElement('div');
    emptyEl.className = 'pd-empty';
    if (mode === 'edit' && params.canAddWidgets !== false) {
      const box = document.createElement('div');
      box.className = 'pd-empty-onboarding';
      const heading = document.createElement('h3');
      heading.className = 'pd-empty-title';
      heading.textContent = 'Start building your dashboard';
      const sub = document.createElement('p');
      sub.className = 'pd-empty-subtitle';
      sub.textContent = 'Add your first widget or start from a ready-made template.';

      const actions = document.createElement('div');
      actions.className = 'pd-empty-actions';
      const addBtn = document.createElement('button');
      addBtn.type = 'button';
      addBtn.className = 'pd-btn pd-btn-primary';
      addBtn.setAttribute('data-pd-empty-add', 'true');
      addBtn.textContent = 'Add first widget';
      addBtn.addEventListener('click', () => params.onEmptyAddWidget?.());
      actions.appendChild(addBtn);

      const templates = DASHBOARD_TEMPLATES.filter((t) => t.id !== 'blank');
      const tplRow = document.createElement('div');
      tplRow.className = 'pd-empty-templates';
      for (const tpl of templates) {
        const tplBtn = document.createElement('button');
        tplBtn.type = 'button';
        tplBtn.className = 'pd-btn';
        tplBtn.setAttribute('data-pd-empty-template', tpl.id);
        tplBtn.textContent = tpl.name;
        tplBtn.title = tpl.description;
        tplBtn.addEventListener('click', () => params.onApplyTemplate?.(tpl.id));
        tplRow.appendChild(tplBtn);
      }

      box.append(heading, sub, actions, tplRow);
      emptyEl.appendChild(box);
    } else {
      emptyEl.textContent = 'No widgets configured yet.';
    }
    gridEl.replaceChildren(emptyEl);
    return;
  }

  const frag = document.createDocumentFragment();
  if (mode === 'edit' && !printPreview && effectiveColumns > 1) {
    const guides = document.createElement('div');
    guides.className = 'pd-grid-guides';
    guides.setAttribute('aria-hidden', 'true');
    for (let c = 0; c < effectiveColumns; c++) {
      const col = document.createElement('div');
      col.className = 'pd-grid-guide-col';
      guides.appendChild(col);
    }
    frag.appendChild(guides);
  }

  // Path A: Paginated Print Preview
  if (printPreview) {
    gridEl.classList.add('pd-grid-composed');
    const previewWrap = document.createElement('div');
    previewWrap.className = 'pd-print-preview';
    previewWrap.setAttribute('data-pd-print-preview', 'true');

    const pageSize = config.pagination?.pageSize ?? 'letter';
    const orientation = config.pagination?.orientation ?? 'portrait';

    previewSheets.forEach((sheet, sheetIdx) => {
      if (sheetIdx > 0) {
        const breakEl = document.createElement('div');
        breakEl.className = 'pd-page-break-indicator';
        breakEl.setAttribute('data-pd-page-break', 'true');
        breakEl.textContent = `Page Break · Page ${sheet.pageNumber} of ${sheet.pageCount}`;
        previewWrap.appendChild(breakEl);
      }

      const sheetEl = document.createElement('article');
      sheetEl.className = 'pd-print-sheet';
      sheetEl.setAttribute('data-pd-print-page', String(sheet.pageNumber));
      sheetEl.setAttribute('data-pd-page-size', pageSize);
      sheetEl.setAttribute('data-pd-page-orientation', orientation);

      if (sheet.headerText) {
        const headerEl = document.createElement('header');
        headerEl.className = 'pd-print-header';
        headerEl.setAttribute('data-pd-print-header', 'true');
        headerEl.textContent = sheet.headerText;
        sheetEl.appendChild(headerEl);
      }

      const bodyEl = document.createElement('div');
      bodyEl.className = 'pd-print-sheet-body';

      for (const group of sheet.sections) {
        if (group.section) {
          const secHeading = document.createElement('h3');
          secHeading.className = 'pd-print-section-title';
          secHeading.textContent = group.section.title;
          bodyEl.appendChild(secHeading);
        }

        const secGrid = document.createElement('div');
        secGrid.className = 'pd-section-grid';
        secGrid.style.setProperty('--pd-columns', String(config.layout.columns));
        secGrid.style.setProperty('--pd-row-height', `${config.layout.rowHeight}px`);
        secGrid.style.setProperty('--pd-gap', `${config.layout.gap}px`);

        const minY = group.widgets.reduce(
          (min, w) => Math.min(min, w.position.y),
          Number.POSITIVE_INFINITY
        );
        const baseRow = Number.isFinite(minY) ? minY : 0;

        for (const w of group.widgets) {
          const entry = resolvedMap.get(w.id);
          if (!entry) continue;
          const mounted = params.ensureMountedWidgetCard(entry);
          mounted.cardEl.style.gridColumn = `${w.position.x + 1} / span ${w.position.w}`;
          mounted.cardEl.style.gridRow = `${w.position.y - baseRow + 1} / span ${w.position.h}`;
          secGrid.appendChild(mounted.cardEl);
        }

        bodyEl.appendChild(secGrid);
      }

      sheetEl.appendChild(bodyEl);

      if (sheet.footerText) {
        const footerEl = document.createElement('footer');
        footerEl.className = 'pd-print-footer';
        footerEl.setAttribute('data-pd-print-footer', 'true');
        footerEl.textContent = sheet.footerText;
        sheetEl.appendChild(footerEl);
      }

      previewWrap.appendChild(sheetEl);
    });

    frag.appendChild(previewWrap);
    commitGridChildren(frag);
    return;
  }

  // Path B: Narrow-Screen Layout (keeps flat cross-section narrowLayout order and renders section toggles in View)
  if (isNarrowMode) {
    gridEl.classList.remove('pd-grid-composed');
    const narrowItems = resolveNarrowLayout(narrowCandidateWidgets, config.narrowLayout);
    const visibleItems =
      mode === 'view' ? narrowItems.filter((item) => !item.hiddenOnNarrow) : narrowItems;

    const collapsibleSectionsById = new Map<string, DeckSectionConfig>();
    const renderedSectionStubIds = new Set<string>();
    const createNarrowSectionStub = (section: DeckSectionConfig): HTMLElement => {
      const stub = document.createElement('div');
      stub.className = 'pd-section pd-section-narrow-toggle';
      if (section.collapsed) stub.classList.add('pd-section-collapsed');
      stub.setAttribute('data-pd-section-id', section.id);
      stub.style.gridColumn = '1 / span 1';
      stub.appendChild(createSectionHeaderEl(section, params.onToggleSectionCollapsed));
      return stub;
    };

    if (mode === 'view' && hasSections) {
      const visibleWidgetSectionIds = new Set(
        visibleItems.map((it) => it.widget.sectionId).filter((id): id is string => Boolean(id))
      );
      for (const g of visibleGroups) {
        if (!g.section?.collapsible) continue;
        collapsibleSectionsById.set(g.section.id, g.section);
        if (g.section.collapsed || !visibleWidgetSectionIds.has(g.section.id)) {
          frag.appendChild(createNarrowSectionStub(g.section));
          renderedSectionStubIds.add(g.section.id);
        }
      }
    }

    visibleItems.forEach((item, idx) => {
      const entry = resolvedMap.get(item.widget.id);
      if (!entry) return;
      if (
        mode === 'view' &&
        item.widget.sectionId &&
        !renderedSectionStubIds.has(item.widget.sectionId)
      ) {
        const sec = collapsibleSectionsById.get(item.widget.sectionId);
        if (sec) {
          frag.appendChild(createNarrowSectionStub(sec));
          renderedSectionStubIds.add(sec.id);
        }
      }
      const mounted = params.ensureMountedWidgetCard(entry, {
        isNarrowEdit: mode === 'edit',
        hiddenOnNarrow: item.hiddenOnNarrow,
        canMoveUp: idx > 0,
        canMoveDown: idx < visibleItems.length - 1,
      });
      mounted.cardEl.style.gridColumn = '1 / span 1';
      mounted.cardEl.style.gridRow = `auto / span ${item.h}`;
      frag.appendChild(mounted.cardEl);
    });

    commitGridChildren(frag);
    return;
  }

  // Path C: Sectioned Layout (desktop multi-column or auto-width single column)
  if (hasSections) {
    gridEl.classList.add('pd-grid-composed');

    for (const group of visibleGroups) {
      const secEl = document.createElement('section');
      secEl.className = 'pd-section';
      if (group.section) {
        secEl.setAttribute('data-pd-section-id', group.section.id);
        if (group.section.collapsed) {
          secEl.classList.add('pd-section-collapsed');
        }
        secEl.appendChild(
          createSectionHeaderEl(group.section, params.onToggleSectionCollapsed)
        );
      }

      if (!group.section?.collapsed || mode === 'edit') {
        const secGrid = document.createElement('div');
        secGrid.className = 'pd-section-grid';
        secGrid.style.setProperty('--pd-columns', String(effectiveColumns));
        secGrid.style.setProperty('--pd-row-height', `${config.layout.rowHeight}px`);
        secGrid.style.setProperty('--pd-gap', `${config.layout.gap}px`);

        if (group.widgets.length === 0) {
          const emptySec = document.createElement('div');
          emptySec.className = 'pd-section-empty';
          emptySec.textContent = 'No widgets assigned to this section.';
          secGrid.appendChild(emptySec);
        } else {
          const secLayoutMap = new Map(
            reflowForColumns(
              group.widgets.map((w) => ({
                id: w.id,
                x: w.position.x,
                y: w.position.y,
                w: w.position.w,
                h: w.position.h,
                minW: w.position.minW,
                minH: w.position.minH,
              })),
              effectiveColumns,
              config.layout.columns
            ).map((item) => [item.id, item])
          );
          const minY = Array.from(secLayoutMap.values()).reduce(
            (min, it) => Math.min(min, it.y),
            Number.POSITIVE_INFINITY
          );
          const baseRow = Number.isFinite(minY) ? minY : 0;

          for (const w of group.widgets) {
            const entry = resolvedMap.get(w.id);
            if (!entry) continue;
            const mounted = params.ensureMountedWidgetCard(entry);
            const placed = secLayoutMap.get(w.id);
            if (placed) {
              mounted.cardEl.style.gridColumn = `${placed.x + 1} / span ${placed.w}`;
              mounted.cardEl.style.gridRow = `${placed.y - baseRow + 1} / span ${placed.h}`;
            } else {
              params.applyGridPosition(mounted.cardEl, w);
            }
            secGrid.appendChild(mounted.cardEl);
          }
        }

        secEl.appendChild(secGrid);
      }

      frag.appendChild(secEl);
    }

    commitGridChildren(frag);
    return;
  }

  // Path D: Standard Flat Grid
  gridEl.classList.remove('pd-grid-composed');
  const layoutMap = new Map(
    reflowForColumns(params.layoutItems, effectiveColumns, config.layout.columns).map(
      (item) => [item.id, item]
    )
  );

  for (const entry of effectiveResolvedWidgets) {
    const mounted = params.ensureMountedWidgetCard(entry);
    const placed = layoutMap.get(entry.widget.id);
    if (placed) {
      mounted.cardEl.style.gridColumn = `${placed.x + 1} / span ${placed.w}`;
      mounted.cardEl.style.gridRow = `${placed.y + 1} / span ${placed.h}`;
    } else {
      params.applyGridPosition(mounted.cardEl, entry.widget);
    }
    frag.appendChild(mounted.cardEl);
  }

  commitGridChildren(frag);
}
