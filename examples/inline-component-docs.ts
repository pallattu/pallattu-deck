import { DOC_PAGES, type DocPage, type DocSection } from './docs-content.js';
import { copyTextWithFeedback, focusAndHighlightTarget, renderDocHeaderMeta, renderDocSections } from './docs-ui.js';
import { getComponentA11yDoc } from './product-a11y-docs.js';
import {
  INLINE_DOCS_BY_MOUNT_ID,
  generateProductQuickstart,
  getProductFrameworkApiSection,
  getProductFrameworkTargets,
  resolveProductFramework,
  type FrameworkTargetId,
} from './product-framework-docs.js';
import { UI_COMPONENT_FRAMEWORK_META } from './ui-framework-docs.js';

export type ComponentViewMode = 'overview' | 'demos' | 'api' | 'accessibility';

const FRAMEWORK_STORAGE_KEY = 'pallattu-ui-framework';

export const UI_DOC_TO_EXAMPLE_MAP: Record<string, string> = {
  'ui-tokens-api': 'standalone-ui-tokens',
  'ui-primitives-api': 'standalone-ui-stat-strip',
  'ui-navigation-api': 'standalone-ui-tabs',
  'ui-overlays-api': 'standalone-ui-dialog',
  'ui-kanban-api': 'standalone-ui-kanban',
  'ui-calendar-api': 'standalone-ui-calendar',
  'ui-workbench-api': 'standalone-ui-timeline',
  'ui-inputs-api': 'standalone-ui-date-picker',
  'ui-popover-api': 'standalone-ui-popover',
  'ui-segmented-api': 'standalone-ui-segmented',
  'ui-nav-pagination-api': 'standalone-ui-pagination',
  'ui-slider-upload-api': 'standalone-ui-slider',
  'ui-app-shell-api': 'standalone-ui-app-shell',
  'ui-carousel-api': 'standalone-ui-carousel',
  'ui-toolbar-context-api': 'standalone-ui-toolbar',
  'ui-rating-otp-api': 'standalone-ui-rating',
  'ui-color-picker-api': 'standalone-ui-color-picker',
  'ui-transfer-api': 'standalone-ui-transfer',
};

export interface InlineDocTarget {
  product: string;
  mountId: string;
}

export const DOC_TO_INLINE_TARGET_MAP: Record<string, InlineDocTarget> = {
  // Studio
  'studio-api': { product: 'studio', mountId: 'deck-mount' },
  'studio-config-persistence-api': { product: 'studio', mountId: 'deck-mount' },
  'studio-modeling-widgets-api': { product: 'studio', mountId: 'deck-mount' },

  // Table
  'table-api': { product: 'table', mountId: 'standalone-table' },
  'table-columns-api': { product: 'table', mountId: 'standalone-wide-table' },
  'table-rows-api': { product: 'table', mountId: 'standalone-remote-table' },
  'table-editing-api': { product: 'table', mountId: 'standalone-custom-table' },
  'table-filtering-export-api': { product: 'table', mountId: 'standalone-filters-headers-table' },
  'table-workspace-api': { product: 'table', mountId: 'standalone-workspace-table' },

  // Charts (charts-modular-api intentionally remains a dedicated standalone doc page)
  'charts-api': { product: 'charts', mountId: 'standalone-bar' },
  'charts-series-api': { product: 'charts', mountId: 'standalone-series-styling' },
  'charts-axes-api': { product: 'charts', mountId: 'standalone-bar' },
  'charts-interactivity-api': { product: 'charts', mountId: 'standalone-explorer' },
  'charts-annotations-export-api': { product: 'charts', mountId: 'standalone-explorer' },

  // Transport
  'transport-api': { product: 'transport', mountId: 'standalone-transport-cache' },
  'transport-cache-api': { product: 'transport', mountId: 'standalone-transport-cache' },
  'transport-middleware-api': { product: 'transport', mountId: 'standalone-transport-dedupe' },
  'transport-streaming-api': { product: 'transport', mountId: 'standalone-transport-stream' },
  'transport-adapters-api': { product: 'transport', mountId: 'standalone-transport-cache' },

  // Ingest
  'ingest-api': { product: 'ingest', mountId: 'standalone-ingest-wizard' },
  'ingest-parsing-api': { product: 'ingest', mountId: 'standalone-ingest-headless' },
  'ingest-mapping-validation-api': { product: 'ingest', mountId: 'standalone-ingest-wizard' },
  'ingest-commit-ui-api': { product: 'ingest', mountId: 'standalone-ingest-wc' },

  // Schedule
  'schedule-api': { product: 'schedule', mountId: 'standalone-schedule-view' },
  'schedule-scale-layout-api': { product: 'schedule', mountId: 'standalone-schedule-view' },
  'schedule-dependencies-api': { product: 'schedule', mountId: 'standalone-schedule-view' },
  'schedule-ui-wc-api': { product: 'schedule', mountId: 'standalone-schedule-wc' },

  // Flow (flow-modular-api intentionally remains a dedicated standalone doc page)
  'flow-api': { product: 'flow', mountId: 'standalone-flow-canvas' },
  'flow-editor-api': { product: 'flow', mountId: 'standalone-flow-editor' },
  'flow-shapes-edges-api': { product: 'flow', mountId: 'standalone-flow-shapes' },
  'flow-layout-routing-api': { product: 'flow', mountId: 'standalone-flow-canvas' },
  'flow-dsl-api': { product: 'flow', mountId: 'standalone-flow-dsl-flowchart' },
  'flow-sequence-swimlane-api': { product: 'flow', mountId: 'standalone-flow-sequence' },
  'flow-gitgraph-api': { product: 'flow', mountId: 'standalone-flow-gitgraph' },
  'flow-timeline-api': { product: 'flow', mountId: 'standalone-flow-timeline' },
  'flow-journey-api': { product: 'flow', mountId: 'standalone-flow-journey' },
  'flow-c4-api': { product: 'flow', mountId: 'standalone-flow-c4' },
  'flow-deploy-api': { product: 'flow', mountId: 'standalone-flow-deploy' },
  'flow-packet-api': { product: 'flow', mountId: 'standalone-flow-packet' },
  'flow-bpmn-api': { product: 'flow', mountId: 'standalone-flow-bpmn' },
  'flow-req-api': { product: 'flow', mountId: 'standalone-flow-req' },
  'flow-quadrant-api': { product: 'flow', mountId: 'standalone-flow-quadrant' },
  'flow-usecase-api': { product: 'flow', mountId: 'standalone-flow-usecase' },
  'flow-activity-api': { product: 'flow', mountId: 'standalone-flow-activity' },
  'flow-component-api': { product: 'flow', mountId: 'standalone-flow-component' },
  'flow-object-api': { product: 'flow', mountId: 'standalone-flow-object' },
  'flow-package-api': { product: 'flow', mountId: 'standalone-flow-package' },
  'flow-timing-api': { product: 'flow', mountId: 'standalone-flow-timing' },
  'flow-communication-api': { product: 'flow', mountId: 'standalone-flow-communication' },
  'flow-interaction-api': { product: 'flow', mountId: 'standalone-flow-interaction' },
  'flow-composite-api': { product: 'flow', mountId: 'standalone-flow-composite' },
  'flow-profile-api': { product: 'flow', mountId: 'standalone-flow-profile' },
  'flow-markdown-api': { product: 'flow', mountId: 'standalone-flow-markdown' },
  'flow-ui-wc-api': { product: 'flow', mountId: 'standalone-flow-wc' },

  // Query, Diff, Forms
  'query-api': { product: 'query', mountId: 'standalone-query-builder' },
  'query-compilers-adapters-api': { product: 'query', mountId: 'standalone-query-builder' },
  'diff-api': { product: 'diff', mountId: 'standalone-diff-viewer' },
  'forms-api': { product: 'forms', mountId: 'standalone-forms-wizard' },

  // Export (export-java-api intentionally remains a dedicated standalone doc page)
  'export-api': { product: 'export', mountId: 'standalone-export-panel' },
  'export-pptx-pdf-api': { product: 'export', mountId: 'standalone-export-native-chart' },
  'export-ui-deck-api': { product: 'export', mountId: 'standalone-export-deck-adapter' },

  // UI Kit
  ...Object.fromEntries(
    Object.entries(UI_DOC_TO_EXAMPLE_MAP).map(([docId, mountId]) => [docId, { product: 'ui', mountId }])
  ),
};

export interface InlineComponentDocsController {
  setCardView: (
    mountId: string,
    view: ComponentViewMode,
    opts?: { docId?: string; sectionId?: string; syncHash?: boolean }
  ) => void;
  setStudioView: (
    view: ComponentViewMode,
    opts?: { docId?: string; sectionId?: string; syncHash?: boolean }
  ) => void;
  resetStudioToDemos: () => void;
  ensureCardDocsRendered: (mountId: string) => void;
  getCardView: (mountId: string) => ComponentViewMode;
  resetAllToDemos: () => void;
  getFramework: () => FrameworkTargetId;
  getFrameworkInstallCommand: () => string;
  getInstallCommandForProduct: (product: string) => string;
  setFramework: (fw: FrameworkTargetId) => void;
}

interface InlinePaneEntry {
  hostEl: HTMLElement;
  product: string;
  mountId: string;
  docIds: string[];
  overviewPane: HTMLElement;
  overviewInner: HTMLElement;
  apiPane: HTMLElement;
  apiInner: HTMLElement;
  a11yPane: HTMLElement;
  a11yInner: HTMLElement;
  tabs: Record<ComponentViewMode, HTMLButtonElement>;
  rendered: boolean;
  view: ComponentViewMode;
  syncFrameworkUi: (() => void) | null;
}

const VALID_FRAMEWORK_IDS: ReadonlyArray<FrameworkTargetId> = [
  'typescript',
  'react',
  'vue',
  'angular',
  'svelte',
  'web-component',
];

function readSavedFramework(): FrameworkTargetId {
  try {
    const saved = window.localStorage.getItem(FRAMEWORK_STORAGE_KEY);
    if (saved && VALID_FRAMEWORK_IDS.includes(saved as FrameworkTargetId)) {
      return saved as FrameworkTargetId;
    }
  } catch {
    // Storage may be unavailable in restricted contexts
  }
  return 'typescript';
}

function saveFramework(fw: FrameworkTargetId): void {
  try {
    window.localStorage.setItem(FRAMEWORK_STORAGE_KEY, fw);
  } catch {
    // Ignore storage write errors
  }
}

function isApiSection(sec: DocSection): boolean {
  return Boolean((sec.apiRows && sec.apiRows.length > 0) || sec.table);
}

export function initInlineComponentDocs(options: {
  onOpenDoc: (docId: string) => void;
  onOpenExample: (tab: string, targetId: string, label?: string) => void;
  onFrameworkChange?: (framework: FrameworkTargetId, installCmd: string) => void;
}): InlineComponentDocsController {
  const registry = new Map<string, InlinePaneEntry>();
  const docById = new Map<string, DocPage>(DOC_PAGES.map((p) => [p.id, p]));
  let activeFramework: FrameworkTargetId = readSavedFramework();
  let studioEntry: InlinePaneEntry | null = null;

  function buildTabStrip(
    prefixId: string,
    onSelect: (mode: ComponentViewMode) => void,
    openPageAction?: () => void
  ): {
    viewBar: HTMLElement;
    tabButtons: Record<ComponentViewMode, HTMLButtonElement>;
  } {
    const viewBar = document.createElement('div');
    viewBar.className = 'component-view-bar';

    const tablist = document.createElement('div');
    tablist.className = 'component-tabs';
    tablist.setAttribute('role', 'tablist');
    tablist.setAttribute('focusgroup', 'tablist nomemory');
    tablist.setAttribute('aria-label', 'Component sections');

    const tabSpecs: ReadonlyArray<{ mode: ComponentViewMode; label: string }> = [
      { mode: 'overview', label: 'Overview' },
      { mode: 'demos', label: 'Demos' },
      { mode: 'api', label: 'API Docs' },
      { mode: 'accessibility', label: 'Accessibility' },
    ];

    const tabButtons = {} as Record<ComponentViewMode, HTMLButtonElement>;
    const orderedButtons: HTMLButtonElement[] = [];

    for (const spec of tabSpecs) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.id = `${prefixId}-${spec.mode}`;
      btn.className = 'component-tab';
      btn.setAttribute('role', 'tab');
      btn.setAttribute('aria-controls', `${prefixId}-panel-${spec.mode}`);
      btn.dataset.componentTab = spec.mode;
      const isInitial = spec.mode === 'demos';
      btn.setAttribute('aria-selected', String(isInitial));
      btn.tabIndex = isInitial ? 0 : -1;
      if (isInitial) btn.setAttribute('focusgroupstart', '');
      btn.textContent = spec.label;
      btn.addEventListener('click', () => onSelect(spec.mode));
      btn.addEventListener('focus', () => {
        if (typeof btn.scrollIntoView === 'function') {
          btn.scrollIntoView({ block: 'nearest', inline: 'nearest' });
        }
      });
      tabButtons[spec.mode] = btn;
      orderedButtons.push(btn);
      tablist.appendChild(btn);
    }

    tablist.addEventListener('keydown', (ev) => {
      const currentIdx = orderedButtons.indexOf(ev.target as HTMLButtonElement);
      if (currentIdx === -1) return;

      const isRtl = getComputedStyle(tablist).direction === 'rtl';
      const nextKey = isRtl ? 'ArrowLeft' : 'ArrowRight';
      const prevKey = isRtl ? 'ArrowRight' : 'ArrowLeft';

      let targetIdx = -1;
      if (ev.key === nextKey) {
        targetIdx = (currentIdx + 1) % orderedButtons.length;
      } else if (ev.key === prevKey) {
        targetIdx = (currentIdx - 1 + orderedButtons.length) % orderedButtons.length;
      } else if (ev.key === 'Home') {
        targetIdx = 0;
      } else if (ev.key === 'End') {
        targetIdx = orderedButtons.length - 1;
      }

      if (targetIdx !== -1) {
        ev.preventDefault();
        const nextBtn = orderedButtons[targetIdx]!;
        const nextMode = nextBtn.dataset.componentTab as ComponentViewMode;
        onSelect(nextMode);
        nextBtn.focus();
      }
    });

    viewBar.appendChild(tablist);

    if (openPageAction) {
      const openPageBtn = document.createElement('button');
      openPageBtn.type = 'button';
      openPageBtn.className = 'demo-btn component-open-focus-btn';
      openPageBtn.textContent = 'Open Page →';
      openPageBtn.addEventListener('click', openPageAction);
      viewBar.appendChild(openPageBtn);
    }

    return { viewBar, tabButtons };
  }

  function createFrameworkBar(product: string): {
    barEl: HTMLElement;
    syncBar: () => void;
  } {
    const targets = getProductFrameworkTargets(product);
    const barEl = document.createElement('div');
    barEl.className = 'inline-fw-bar';

    const pillsWrap = document.createElement('div');
    pillsWrap.className = 'inline-fw-pills';
    pillsWrap.setAttribute('role', 'group');
    pillsWrap.setAttribute('aria-label', 'Target framework');

    const buttons: HTMLButtonElement[] = [];
    for (const target of targets) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'inline-fw-btn';
      btn.dataset.fwTarget = target.id;
      btn.textContent = target.label;
      btn.setAttribute('aria-pressed', String(target.id === resolveProductFramework(product, activeFramework)));
      btn.addEventListener('click', () => setFramework(target.id));
      buttons.push(btn);
      pillsWrap.appendChild(btn);
    }

    const installWrap = document.createElement('div');
    installWrap.className = 'inline-fw-install';
    const installCode = document.createElement('code');
    const installCopyBtn = document.createElement('button');
    installCopyBtn.type = 'button';
    installCopyBtn.className = 'demo-btn inline-fw-copy-btn';
    installCopyBtn.textContent = 'Copy';
    bindCopyButton(installCopyBtn, () => {
      const eff = resolveProductFramework(product, activeFramework);
      return (targets.find((t) => t.id === eff) ?? targets[0]!).installCmd;
    });

    installWrap.append(installCode, installCopyBtn);
    barEl.append(pillsWrap, installWrap);

    function syncBar(): void {
      const eff = resolveProductFramework(product, activeFramework);
      const currentMeta = targets.find((t) => t.id === eff) ?? targets[0]!;
      for (const btn of buttons) {
        btn.setAttribute('aria-pressed', String(btn.dataset.fwTarget === eff));
      }
      installCode.textContent = currentMeta.installCmd;
    }
    syncBar();

    return { barEl, syncBar };
  }

  function createSetupFooter(product: string): { footerEl: HTMLElement; syncFooter: () => void } {
    const targets = getProductFrameworkTargets(product);
    const footerEl = document.createElement('div');
    footerEl.className = 'inline-fw-setup-bar';

    function syncFooter(): void {
      footerEl.innerHTML = '';
      const eff = resolveProductFramework(product, activeFramework);
      const targetMeta = targets.find((t) => t.id === eff) ?? targets[0]!;
      if (targetMeta.setupDocId) {
        const hint = document.createElement('span');
        hint.className = 'inline-docs-fw-label';
        hint.textContent = `Using ${targetMeta.label} across projects or SSR?`;
        const setupBtn = document.createElement('button');
        setupBtn.type = 'button';
        setupBtn.className = 'demo-btn inline-fw-setup-btn';
        setupBtn.textContent = `Full ${targetMeta.label} Setup Guide →`;
        const docId = targetMeta.setupDocId;
        setupBtn.addEventListener('click', () => options.onOpenDoc(docId));
        footerEl.append(hint, setupBtn);
      } else {
        const hint = document.createElement('span');
        hint.className = 'inline-docs-fw-label';
        hint.textContent =
          targets.length > 1
            ? 'Select any framework target above to switch quickstart code and binding API tables.'
            : 'Pure TypeScript package with zero runtime dependencies.';
        footerEl.appendChild(hint);
      }
    }

    syncFooter();
    return { footerEl, syncFooter };
  }

  function ensureEntryDocsRendered(entry: InlinePaneEntry): void {
    if (entry.rendered) return;
    entry.rendered = true;

    const { product, mountId } = entry;
    const targets = getProductFrameworkTargets(product);
    const pages = entry.docIds
      .map((id) => docById.get(id))
      .filter((p): p is DocPage => Boolean(p));

    const hasFwMeta = product === 'ui' ? Boolean(UI_COMPONENT_FRAMEWORK_META[mountId]) : true;

    // 1. Overview pane
    const primaryPage = pages[0];
    const subtitleFallback = entry.hostEl.querySelector<HTMLElement>('.demo-card-subtitle')?.textContent?.trim();
    const heroSummary = primaryPage?.summary ?? subtitleFallback;
    if (heroSummary) {
      const hero = document.createElement('div');
      hero.className = 'inline-overview-hero';

      const heroText = document.createElement('div');
      heroText.className = 'inline-overview-copy';
      heroText.innerHTML = `<p class="inline-docs-summary">${escapeHtml(heroSummary)}</p>`;

      const tryDemoBtn = document.createElement('button');
      tryDemoBtn.type = 'button';
      tryDemoBtn.className = 'demo-btn primary inline-try-demo-btn';
      tryDemoBtn.textContent = 'Try Interactive Demo →';
      tryDemoBtn.addEventListener('click', () => {
        if (product === 'studio') setStudioView('demos');
        else setCardView(mountId, 'demos', { syncHash: true });
      });

      hero.append(heroText, tryDemoBtn);
      entry.overviewInner.appendChild(hero);
    }

    const overviewFwBar = createFrameworkBar(product);
    entry.overviewInner.appendChild(overviewFwBar.barEl);

    let syncQuickstart: (() => void) | null = null;
    if (hasFwMeta) {
      const qsSec = document.createElement('section');
      qsSec.className = 'docs-section inline-fw-quickstart';

      const qsHeading = document.createElement('h4');
      const qsIntro = document.createElement('p');
      const firstSection = primaryPage?.sections[0];
      if (firstSection?.paragraphs?.[0]) {
        qsIntro.textContent = firstSection.paragraphs[0];
      }

      const codeWrap = document.createElement('div');
      codeWrap.className = 'docs-code-block';
      const codeBar = document.createElement('div');
      codeBar.className = 'docs-code-bar';
      const codeLang = document.createElement('span');
      const copyBtn = document.createElement('button');
      copyBtn.type = 'button';
      copyBtn.className = 'demo-btn';
      copyBtn.textContent = 'Copy';
      bindCopyButton(
        copyBtn,
        () => generateProductQuickstart(product, mountId, activeFramework).code
      );
      codeBar.append(codeLang, copyBtn);

      const pre = document.createElement('pre');
      const codeEl = document.createElement('code');
      pre.appendChild(codeEl);
      codeWrap.append(codeBar, pre);

      qsSec.append(qsHeading);
      if (qsIntro.textContent) qsSec.append(qsIntro);
      qsSec.append(codeWrap);
      entry.overviewInner.appendChild(qsSec);

      syncQuickstart = () => {
        const eff = resolveProductFramework(product, activeFramework);
        const fwMeta = targets.find((t) => t.id === eff) ?? targets[0]!;
        const snippet = generateProductQuickstart(product, mountId, activeFramework);
        qsHeading.textContent = `Quick Start (${fwMeta.label})`;
        codeLang.textContent = snippet.label;
        codeEl.textContent = snippet.code;
      };
      syncQuickstart();
    }

    const primaryFirstSecId = hasFwMeta ? primaryPage?.sections[0]?.id : undefined;
    for (const [pageIdx, page] of pages.entries()) {
      const article = document.createElement('article');
      article.className = 'inline-docs-article';
      article.dataset.inlineOverviewDocId = page.id;

      const metaHtml = renderDocHeaderMeta(page);
      if (pages.length > 1 || metaHtml) {
        const subHeader = document.createElement('div');
        subHeader.className = 'inline-docs-header';
        subHeader.innerHTML =
          pages.length > 1 && pageIdx > 0
            ? `<h3 class="inline-docs-title">${escapeHtml(page.title)}</h3>${metaHtml}`
            : metaHtml;
        if (subHeader.innerHTML) article.appendChild(subHeader);
      }

      const { fragment } = renderDocSections(page, {
        headingTag: 'h4',
        idPrefix: `inline-ov-${mountId}-`,
        sectionFilter: (sec) =>
          !isApiSection(sec) &&
          !(pageIdx === 0 && primaryFirstSecId && sec.id === primaryFirstSecId),
      });
      article.appendChild(fragment);
      if (article.children.length > 0) entry.overviewInner.appendChild(article);
    }
    const overviewSetup = createSetupFooter(product);
    entry.overviewInner.appendChild(overviewSetup.footerEl);

    // 2. API Docs pane
    const apiFwBar = createFrameworkBar(product);
    entry.apiInner.appendChild(apiFwBar.barEl);

    let syncApiSection: (() => void) | null = null;
    if (hasFwMeta) {
      const fwApiSec = document.createElement('section');
      fwApiSec.className = 'docs-section inline-fw-api-section';

      const fwHeading = document.createElement('h4');
      const importBox = document.createElement('div');
      importBox.className = 'inline-fw-import';
      const importCode = document.createElement('code');
      const importCopyBtn = document.createElement('button');
      importCopyBtn.type = 'button';
      importCopyBtn.className = 'demo-btn inline-fw-copy-btn';
      importCopyBtn.textContent = 'Copy';
      bindCopyButton(
        importCopyBtn,
        () => getProductFrameworkApiSection(product, mountId, activeFramework).importStatement
      );
      importBox.append(importCode, importCopyBtn);

      const companionP = document.createElement('p');
      companionP.className = 'inline-fw-companion';

      const tableWrap = document.createElement('div');
      tableWrap.className = 'docs-table-wrap';
      const table = document.createElement('table');
      table.className = 'docs-table';
      tableWrap.appendChild(table);

      fwApiSec.append(fwHeading, importBox, companionP, tableWrap);
      entry.apiInner.appendChild(fwApiSec);

      syncApiSection = () => {
        const apiInfo = getProductFrameworkApiSection(product, mountId, activeFramework);
        fwHeading.textContent = apiInfo.heading;
        importCode.textContent = apiInfo.importStatement;
        if (apiInfo.companionNote) {
          companionP.textContent = apiInfo.companionNote;
          companionP.hidden = false;
        } else {
          companionP.textContent = '';
          companionP.hidden = true;
        }
        table.innerHTML = `
          <thead>
            <tr>
              <th>Adapter / Binding</th>
              <th>Type</th>
              <th>Description</th>
            </tr>
          </thead>
          <tbody>
            ${apiInfo.rows
              .map(
                (r) => `<tr>
              <td><code>${escapeHtml(r.name)}</code></td>
              <td><code class="docs-type">${escapeHtml(r.type)}</code></td>
              <td>${escapeHtml(r.description)}</td>
            </tr>`
              )
              .join('')}
          </tbody>
        `;
      };
      syncApiSection();
    }

    for (const page of pages) {
      const article = document.createElement('article');
      article.className = 'inline-docs-article';
      article.dataset.inlineDocId = page.id;

      const header = document.createElement('header');
      header.className = 'inline-docs-header';
      header.innerHTML = `
        <h3 class="inline-docs-title">${escapeHtml(page.title)}</h3>
        <p class="inline-docs-summary">${escapeHtml(page.summary)}</p>
      `;
      article.appendChild(header);

      const hasStructuredApi = page.sections.some(isApiSection);
      const { fragment } = renderDocSections(page, {
        headingTag: 'h4',
        idPrefix: `inline-api-${mountId}-`,
        sectionFilter: hasStructuredApi ? (sec) => isApiSection(sec) : undefined,
      });
      article.appendChild(fragment);
      entry.apiInner.appendChild(article);
    }
    const apiSetup = createSetupFooter(product);
    entry.apiInner.appendChild(apiSetup.footerEl);

    entry.syncFrameworkUi = () => {
      overviewFwBar.syncBar();
      apiFwBar.syncBar();
      syncQuickstart?.();
      syncApiSection?.();
      overviewSetup.syncFooter();
      apiSetup.syncFooter();
    };

    // 3. Accessibility pane
    const a11y = getComponentA11yDoc(product, mountId);
    const badgeRow = document.createElement('div');
    badgeRow.className = 'inline-a11y-badges';
    badgeRow.innerHTML = [
      'Target: WCAG 2.2 AA',
      'Contrast: Host-checked themes',
      'Keyboard: Guided below',
      'Motion: Respects reduced motion',
    ]
      .map((label) => `<span class="docs-pill">${escapeHtml(label)}</span>`)
      .join('');
    entry.a11yInner.appendChild(badgeRow);

    const scopeNote = document.createElement('p');
    scopeNote.className = 'inline-a11y-scope';
    scopeNote.textContent =
      'These labels describe the release target, not a blanket audit of custom integrations. Hosts own final labels, theme contrast, and assistive-technology checks for their workflows.';
    entry.a11yInner.appendChild(scopeNote);

    const summaryP = document.createElement('p');
    summaryP.className = 'inline-docs-summary';
    summaryP.textContent = a11y.summary;
    entry.a11yInner.appendChild(summaryP);

    entry.a11yInner.appendChild(buildA11yListSection('Semantics & ARIA', a11y.semantics));

    if (a11y.keyboard.length > 0) {
      const kbSec = document.createElement('section');
      kbSec.className = 'docs-section';
      const kbHeading = document.createElement('h4');
      kbHeading.textContent = 'Keyboard Interaction';
      const tableWrap = document.createElement('div');
      tableWrap.className = 'docs-table-wrap';
      const table = document.createElement('table');
      table.className = 'docs-table';
      table.innerHTML = `
        <thead>
          <tr>
            <th>Key</th>
            <th>Action</th>
          </tr>
        </thead>
        <tbody>
          ${a11y.keyboard
            .map(
              (binding) => `<tr>
            <td><kbd class="inline-a11y-kbd">${escapeHtml(binding.key)}</kbd></td>
            <td>${escapeHtml(binding.action)}</td>
          </tr>`
            )
            .join('')}
        </tbody>
      `;
      tableWrap.appendChild(table);
      kbSec.append(kbHeading, tableWrap);
      entry.a11yInner.appendChild(kbSec);
    }

    entry.a11yInner.appendChild(
      buildA11yListSection('Contrast, Focus & Motion', a11y.visualAndMotion)
    );
    entry.a11yInner.appendChild(
      buildA11yListSection('Host Responsibilities', a11y.hostResponsibilities)
    );
  }

  // Register every .demo-card (zero DOM reparenting: children stay direct children of .demo-card)
  const cards = document.querySelectorAll<HTMLElement>('.demo-card');
  cards.forEach((card) => {
    const mountEl = card.id.startsWith('standalone-')
      ? card
      : card.querySelector<HTMLElement>('[id^="standalone-"]');
    const headerEl = card.querySelector<HTMLElement>('.demo-card-header');
    const tabPanel = card.closest<HTMLElement>('.tab-panel');
    if (!mountEl || !headerEl || !tabPanel) return;

    const mountId = mountEl.id;
    const productTab = tabPanel.id.replace(/^tab-/, '');
    if (productTab === 'docs' || productTab === 'studio') return;

    let docIds = (card.dataset.inlineDocs ?? '')
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);

    if (docIds.length === 0) {
      if (!(mountId in INLINE_DOCS_BY_MOUNT_ID)) return;
      docIds = INLINE_DOCS_BY_MOUNT_ID[mountId]!;
      card.dataset.inlineDocs = docIds.join(',');
    }

    const { viewBar, tabButtons } = buildTabStrip(
      `cmp-tab-${mountId}`,
      (mode) => setCardView(mountId, mode, { syncHash: true }),
      () => {
        const heading = card.querySelector('h2')?.textContent?.trim();
        options.onOpenExample(productTab, mountId, heading);
      }
    );
    headerEl.insertAdjacentElement('afterend', viewBar);

    const overviewPane = createDocPane('component-overview-pane', `cmp-tab-${mountId}-overview`, `cmp-tab-${mountId}-panel-overview`);
    const apiPane = createDocPane('component-api-pane', `cmp-tab-${mountId}-api`, `cmp-tab-${mountId}-panel-api`);
    const a11yPane = createDocPane('component-a11y-pane', `cmp-tab-${mountId}-accessibility`, `cmp-tab-${mountId}-panel-accessibility`);
    tabButtons.demos.setAttribute('aria-controls', mountId);

    overviewPane.addEventListener('beforematch', () => {
      if (registry.get(mountId)?.view !== 'overview') {
        setCardView(mountId, 'overview', { syncHash: true });
      }
    });
    apiPane.addEventListener('beforematch', () => {
      if (registry.get(mountId)?.view !== 'api') {
        setCardView(mountId, 'api', { syncHash: true });
      }
    });
    a11yPane.addEventListener('beforematch', () => {
      if (registry.get(mountId)?.view !== 'accessibility') {
        setCardView(mountId, 'accessibility', { syncHash: true });
      }
    });

    viewBar.insertAdjacentElement('afterend', overviewPane);
    overviewPane.insertAdjacentElement('afterend', apiPane);
    apiPane.insertAdjacentElement('afterend', a11yPane);

    card.dataset.componentView = 'demos';

    registry.set(mountId, {
      hostEl: card,
      product: productTab,
      mountId,
      docIds,
      overviewPane,
      overviewInner: overviewPane.firstElementChild as HTMLElement,
      apiPane,
      apiInner: apiPane.firstElementChild as HTMLElement,
      a11yPane,
      a11yInner: a11yPane.firstElementChild as HTMLElement,
      tabs: tabButtons,
      rendered: false,
      view: 'demos',
      syncFrameworkUi: null,
    });
  });

  // Register Studio inline 4-tab switcher inside #tab-studio
  const studioPanel = document.getElementById('tab-studio');
  const studioAnchor =
    document.getElementById('returns-guide-banner') ?? document.getElementById('deck-mount');
  if (studioPanel && studioAnchor && studioAnchor.parentElement === studioPanel) {
    const { viewBar, tabButtons } = buildTabStrip('studio-tab', (mode) => {
      setStudioView(mode);
    });
    viewBar.classList.add('studio-inline-tabs-bar');
    studioPanel.insertBefore(viewBar, studioAnchor);

    const overviewPane = createDocPane('component-overview-pane', 'studio-tab-overview', 'studio-tab-panel-overview');
    const apiPane = createDocPane('component-api-pane', 'studio-tab-api', 'studio-tab-panel-api');
    const a11yPane = createDocPane('component-a11y-pane', 'studio-tab-accessibility', 'studio-tab-panel-accessibility');
    tabButtons.demos.setAttribute('aria-controls', 'deck-mount');

    studioPanel.insertBefore(overviewPane, studioAnchor);
    studioPanel.insertBefore(apiPane, studioAnchor);
    studioPanel.insertBefore(a11yPane, studioAnchor);
    studioPanel.dataset.studioView = 'demos';

    studioEntry = {
      hostEl: studioPanel,
      product: 'studio',
      mountId: 'deck-mount',
      docIds: ['studio-api', 'studio-config-persistence-api', 'studio-modeling-widgets-api'],
      overviewPane,
      overviewInner: overviewPane.firstElementChild as HTMLElement,
      apiPane,
      apiInner: apiPane.firstElementChild as HTMLElement,
      a11yPane,
      a11yInner: a11yPane.firstElementChild as HTMLElement,
      tabs: tabButtons,
      rendered: false,
      view: 'demos',
      syncFrameworkUi: null,
    };
  }

  function applyViewToEntry(
    entry: InlinePaneEntry,
    view: ComponentViewMode,
    datasetKey: 'componentView' | 'studioView',
    opts?: { docId?: string; sectionId?: string }
  ): void {
    const prevView = entry.view;
    entry.view = view;
    entry.hostEl.dataset[datasetKey] = view;
    if (datasetKey === 'studioView') {
      document.body.classList.toggle('studio-doc-view', view !== 'demos');
    }

    (Object.keys(entry.tabs) as ComponentViewMode[]).forEach((mode) => {
      const btn = entry.tabs[mode];
      const active = mode === view;
      btn.setAttribute('aria-selected', String(active));
      btn.tabIndex = active ? 0 : -1;
      btn.toggleAttribute('focusgroupstart', active);
    });

    if (view !== 'demos') ensureEntryDocsRendered(entry);

    toggleDocPane(entry.overviewPane, view === 'overview');
    toggleDocPane(entry.apiPane, view === 'api');
    toggleDocPane(entry.a11yPane, view === 'accessibility');

    if (prevView !== 'demos' && view === 'demos') {
      requestAnimationFrame(() => window.dispatchEvent(new Event('resize')));
    }

    if (view === 'api' && (opts?.sectionId || opts?.docId)) {
      requestAnimationFrame(() => {
        const target = opts.sectionId
          ? document.getElementById(`inline-api-${entry.mountId}-${opts.sectionId}`)
          : entry.apiInner.querySelector<HTMLElement>(`[data-inline-doc-id="${opts.docId}"]`);
        focusAndHighlightTarget(target);
      });
    }
  }

  function ensureCardDocsRendered(mountId: string): void {
    const entry = registry.get(mountId);
    if (entry) ensureEntryDocsRendered(entry);
  }

  function setCardView(
    mountId: string,
    view: ComponentViewMode,
    opts?: { docId?: string; sectionId?: string; syncHash?: boolean }
  ): void {
    const entry = registry.get(mountId);
    if (!entry) return;

    applyViewToEntry(entry, view, 'componentView', opts);

    if (
      opts?.syncHash &&
      entry.hostEl.classList.contains('focused-example') &&
      !window.location.hash.startsWith('#deck=')
    ) {
      const defaultView: ComponentViewMode = entry.product === 'ui' ? 'overview' : 'demos';
      const nextHash =
        view === defaultView ? `#example/${mountId}` : `#example/${mountId}/${view}`;
      if (window.location.hash !== nextHash) {
        window.history.replaceState(null, '', nextHash);
      }
    }
  }

  function setStudioView(
    view: ComponentViewMode,
    opts?: { docId?: string; sectionId?: string; syncHash?: boolean }
  ): void {
    if (!studioEntry) return;
    applyViewToEntry(studioEntry, view, 'studioView', opts);
    if (opts?.syncHash !== false && !window.location.hash.startsWith('#deck=')) {
      if (view !== 'api' && window.location.hash.startsWith('#docs/studio-')) {
        const nextHash = view === 'demos' ? '#studio' : `#studio/${view}`;
        if (window.location.hash !== nextHash) {
          window.history.replaceState(null, '', nextHash);
        }
      }
    }
  }

  function resetStudioToDemos(): void {
    setStudioView('demos', { syncHash: false });
  }

  function getCardView(mountId: string): ComponentViewMode {
    return registry.get(mountId)?.view ?? 'demos';
  }

  function resetAllToDemos(): void {
    for (const mountId of registry.keys()) {
      setCardView(mountId, 'demos', { syncHash: false });
    }
  }

  function getFramework(): FrameworkTargetId {
    return activeFramework;
  }

  function getInstallCommandForProduct(product: string): string {
    const targets = getProductFrameworkTargets(product);
    const eff = resolveProductFramework(product, activeFramework);
    return (targets.find((t) => t.id === eff) ?? targets[0]!).installCmd;
  }

  function getFrameworkInstallCommand(): string {
    return getInstallCommandForProduct('ui');
  }

  function setFramework(nextFw: FrameworkTargetId): void {
    activeFramework = nextFw;
    saveFramework(nextFw);
    for (const entry of registry.values()) {
      entry.syncFrameworkUi?.();
    }
    studioEntry?.syncFrameworkUi?.();
    options.onFrameworkChange?.(nextFw, getInstallCommandForProduct('ui'));
  }

  return {
    setCardView,
    setStudioView,
    resetStudioToDemos,
    ensureCardDocsRendered,
    getCardView,
    resetAllToDemos,
    getFramework,
    getFrameworkInstallCommand,
    getInstallCommandForProduct,
    setFramework,
  };
}

function bindCopyButton(btn: HTMLButtonElement, getText: () => string): void {
  btn.addEventListener('click', async () => {
    await copyTextWithFeedback(btn, getText(), { defaultLabel: 'Copy', durationMs: 1400 });
  });
}

function createDocPane(className: string, labelledBy: string, panelId?: string): HTMLElement {
  const pane = document.createElement('div');
  if (panelId) pane.id = panelId;
  pane.className = className;
  pane.setAttribute('role', 'tabpanel');
  pane.setAttribute('aria-labelledby', labelledBy);
  pane.setAttribute('hidden', 'until-found');

  const inner = document.createElement('div');
  inner.className = 'component-pane-inner';
  pane.appendChild(inner);
  return pane;
}

function toggleDocPane(pane: HTMLElement, visible: boolean): void {
  if (visible) {
    pane.removeAttribute('hidden');
  } else {
    pane.setAttribute('hidden', 'until-found');
  }
}

function buildA11yListSection(headingText: string, items: string[]): HTMLElement {
  const sec = document.createElement('section');
  sec.className = 'docs-section';
  const h4 = document.createElement('h4');
  h4.textContent = headingText;
  const ul = document.createElement('ul');
  ul.className = 'inline-a11y-list';
  for (const item of items) {
    const li = document.createElement('li');
    li.textContent = item;
    ul.appendChild(li);
  }
  sec.append(h4, ul);
  return sec;
}

function escapeHtml(text: string | undefined | null): string {
  return String(text ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}
