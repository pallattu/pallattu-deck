import { DOC_PAGES, type DocPage } from './docs-content.js';
import { renderDocHeaderMeta, renderDocSections } from './docs-ui.js';
import { UI_COMPONENT_A11Y_DOCS } from './ui-a11y-docs.js';
import {
  UI_COMPONENT_FRAMEWORK_META,
  UI_FRAMEWORK_TARGETS,
  generateFrameworkQuickstart,
  getFrameworkApiSection,
  type UiFrameworkTarget,
} from './ui-framework-docs.js';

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

export interface InlineComponentDocsController {
  setCardView: (
    mountId: string,
    view: ComponentViewMode,
    opts?: { docId?: string; sectionId?: string; syncHash?: boolean }
  ) => void;
  ensureCardDocsRendered: (mountId: string) => void;
  getCardView: (mountId: string) => ComponentViewMode;
  resetAllToDemos: () => void;
  getFramework: () => UiFrameworkTarget;
  getFrameworkInstallCommand: () => string;
  setFramework: (fw: UiFrameworkTarget) => void;
}

interface CardRegistryEntry {
  card: HTMLElement;
  mountId: string;
  docIds: string[];
  overviewPane: HTMLElement;
  overviewInner: HTMLElement;
  demoPane: HTMLElement;
  apiPane: HTMLElement;
  apiInner: HTMLElement;
  a11yPane: HTMLElement;
  a11yInner: HTMLElement;
  tabs: Record<ComponentViewMode, HTMLButtonElement>;
  rendered: boolean;
  view: ComponentViewMode;
  syncFrameworkUi: (() => void) | null;
}

function readSavedFramework(): UiFrameworkTarget {
  try {
    const saved = window.localStorage.getItem(FRAMEWORK_STORAGE_KEY);
    if (saved && UI_FRAMEWORK_TARGETS.some((t) => t.id === saved)) {
      return saved as UiFrameworkTarget;
    }
  } catch {
    // Storage may be unavailable in restricted contexts
  }
  return 'typescript';
}

function saveFramework(fw: UiFrameworkTarget): void {
  try {
    window.localStorage.setItem(FRAMEWORK_STORAGE_KEY, fw);
  } catch {
    // Ignore storage write errors
  }
}

function getTargetMeta(fw: UiFrameworkTarget) {
  return UI_FRAMEWORK_TARGETS.find((t) => t.id === fw) ?? UI_FRAMEWORK_TARGETS[0]!;
}

export function initInlineComponentDocs(options: {
  onOpenDoc: (docId: string) => void;
  onOpenExample: (tab: string, targetId: string, label?: string) => void;
  onFrameworkChange?: (framework: UiFrameworkTarget, installCmd: string) => void;
}): InlineComponentDocsController {
  const registry = new Map<string, CardRegistryEntry>();
  const docById = new Map<string, DocPage>(DOC_PAGES.map((p) => [p.id, p]));
  let activeFramework: UiFrameworkTarget = readSavedFramework();

  const cards = document.querySelectorAll<HTMLElement>('.demo-card[data-inline-docs]');
  cards.forEach((card) => {
    const mountEl = card.querySelector<HTMLElement>('[id^="standalone-"]');
    const headerEl = card.querySelector<HTMLElement>('.demo-card-header');
    const tabPanel = card.closest<HTMLElement>('.tab-panel');
    if (!mountEl || !headerEl || !tabPanel) return;

    const mountId = mountEl.id;
    const productTab = tabPanel.id.replace(/^tab-/, '');
    const docIds = (card.dataset.inlineDocs ?? '')
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);

    const demoPane = document.createElement('div');
    demoPane.className = 'component-demo-pane';
    demoPane.setAttribute('role', 'tabpanel');
    demoPane.setAttribute('aria-labelledby', `cmp-tab-${mountId}-demos`);

    mountEl.replaceWith(demoPane);
    demoPane.appendChild(mountEl);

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
      btn.id = `cmp-tab-${mountId}-${spec.mode}`;
      btn.className = 'component-tab';
      btn.setAttribute('role', 'tab');
      btn.dataset.componentTab = spec.mode;
      const isInitial = spec.mode === 'demos';
      btn.setAttribute('aria-selected', String(isInitial));
      btn.tabIndex = isInitial ? 0 : -1;
      if (isInitial) {
        btn.setAttribute('focusgroupstart', '');
      }
      btn.textContent = spec.label;
      btn.addEventListener('click', () => {
        setCardView(mountId, spec.mode, { syncHash: true });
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
        setCardView(mountId, nextMode, { syncHash: true });
        nextBtn.focus();
      }
    });

    const openPageBtn = document.createElement('button');
    openPageBtn.type = 'button';
    openPageBtn.className = 'demo-btn component-open-focus-btn';
    openPageBtn.textContent = 'Open Page →';
    openPageBtn.addEventListener('click', () => {
      const heading = card.querySelector('h2')?.textContent?.trim();
      options.onOpenExample(productTab, mountId, heading);
    });

    viewBar.append(tablist, openPageBtn);
    headerEl.insertAdjacentElement('afterend', viewBar);

    const overviewPane = createDocPane('component-overview-pane', `cmp-tab-${mountId}-overview`);
    const overviewInner = overviewPane.firstElementChild as HTMLElement;
    const apiPane = createDocPane('component-api-pane', `cmp-tab-${mountId}-api`);
    const apiInner = apiPane.firstElementChild as HTMLElement;
    const a11yPane = createDocPane('component-a11y-pane', `cmp-tab-${mountId}-accessibility`);
    const a11yInner = a11yPane.firstElementChild as HTMLElement;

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
    demoPane.insertAdjacentElement('afterend', apiPane);
    apiPane.insertAdjacentElement('afterend', a11yPane);

    card.dataset.componentView = 'demos';

    registry.set(mountId, {
      card,
      mountId,
      docIds,
      overviewPane,
      overviewInner,
      demoPane,
      apiPane,
      apiInner,
      a11yPane,
      a11yInner,
      tabs: tabButtons,
      rendered: false,
      view: 'demos',
      syncFrameworkUi: null,
    });
  });

  function createFrameworkBar(): {
    barEl: HTMLElement;
    syncBar: () => void;
  } {
    const barEl = document.createElement('div');
    barEl.className = 'inline-fw-bar';

    const pillsWrap = document.createElement('div');
    pillsWrap.className = 'inline-fw-pills';
    pillsWrap.setAttribute('role', 'group');
    pillsWrap.setAttribute('aria-label', 'Target framework');

    const buttons: HTMLButtonElement[] = [];
    for (const target of UI_FRAMEWORK_TARGETS) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'inline-fw-btn';
      btn.dataset.fwTarget = target.id;
      btn.textContent = target.label;
      btn.setAttribute('aria-pressed', String(target.id === activeFramework));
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
    bindCopyButton(installCopyBtn, () => getTargetMeta(activeFramework).installCmd);

    installWrap.append(installCode, installCopyBtn);
    barEl.append(pillsWrap, installWrap);

    function syncBar(): void {
      const currentMeta = getTargetMeta(activeFramework);
      for (const btn of buttons) {
        btn.setAttribute('aria-pressed', String(btn.dataset.fwTarget === activeFramework));
      }
      installCode.textContent = currentMeta.installCmd;
    }
    syncBar();

    return { barEl, syncBar };
  }

  function createSetupFooter(): { footerEl: HTMLElement; syncFooter: () => void } {
    const footerEl = document.createElement('div');
    footerEl.className = 'inline-fw-setup-bar';

    function syncFooter(): void {
      footerEl.innerHTML = '';
      const targetMeta = getTargetMeta(activeFramework);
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
          'Select React, Vue, Angular, Svelte, or Web Component above to switch all component snippets and API bindings.';
        footerEl.appendChild(hint);
      }
    }

    syncFooter();
    return { footerEl, syncFooter };
  }

  function ensureCardDocsRendered(mountId: string): void {
    const entry = registry.get(mountId);
    if (!entry || entry.rendered) return;
    entry.rendered = true;

    const pages = entry.docIds
      .map((id) => docById.get(id))
      .filter((p): p is DocPage => Boolean(p));
    const hasFwMeta = Boolean(UI_COMPONENT_FRAMEWORK_META[entry.mountId]);

    // 1. Overview pane (Summary + Framework Switcher + Reactive Quick Start + Overview extras)
    const primaryPage = pages[0];
    if (primaryPage) {
      const hero = document.createElement('div');
      hero.className = 'inline-overview-hero';

      const heroText = document.createElement('div');
      heroText.className = 'inline-overview-copy';
      heroText.innerHTML = `<p class="inline-docs-summary">${escapeHtml(primaryPage.summary)}</p>`;

      const tryDemoBtn = document.createElement('button');
      tryDemoBtn.type = 'button';
      tryDemoBtn.className = 'demo-btn primary inline-try-demo-btn';
      tryDemoBtn.textContent = 'Try Interactive Demo →';
      tryDemoBtn.addEventListener('click', () => {
        setCardView(mountId, 'demos', { syncHash: true });
      });

      hero.append(heroText, tryDemoBtn);
      entry.overviewInner.appendChild(hero);
    }

    const overviewFwBar = createFrameworkBar();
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
        () => generateFrameworkQuickstart(entry.mountId, activeFramework).code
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
        const fwMeta = getTargetMeta(activeFramework);
        const snippet = generateFrameworkQuickstart(entry.mountId, activeFramework);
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
        if (subHeader.innerHTML) {
          article.appendChild(subHeader);
        }
      }

      const { fragment } = renderDocSections(page, {
        headingTag: 'h4',
        idPrefix: `inline-ov-${entry.mountId}-`,
        sectionFilter: (sec) =>
          !(sec.apiRows && sec.apiRows.length > 0) &&
          !(pageIdx === 0 && primaryFirstSecId && sec.id === primaryFirstSecId),
      });
      article.appendChild(fragment);
      if (article.children.length > 0) {
        entry.overviewInner.appendChild(article);
      }
    }
    const overviewSetup = createSetupFooter();
    entry.overviewInner.appendChild(overviewSetup.footerEl);

    // 2. API Docs pane (Framework Switcher + Reactive Framework Binding + Shared Core API)
    const apiFwBar = createFrameworkBar();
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
        () => getFrameworkApiSection(entry.mountId, activeFramework).importStatement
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
        const apiInfo = getFrameworkApiSection(entry.mountId, activeFramework);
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

      const { fragment } = renderDocSections(page, {
        headingTag: 'h4',
        idPrefix: `inline-api-${entry.mountId}-`,
        sectionFilter: (sec) => Boolean(sec.apiRows && sec.apiRows.length > 0),
      });
      article.appendChild(fragment);
      entry.apiInner.appendChild(article);
    }
    const apiSetup = createSetupFooter();
    entry.apiInner.appendChild(apiSetup.footerEl);

    entry.syncFrameworkUi = () => {
      overviewFwBar.syncBar();
      apiFwBar.syncBar();
      syncQuickstart?.();
      syncApiSection?.();
      overviewSetup.syncFooter();
      apiSetup.syncFooter();
    };

    // 3. Accessibility pane (WCAG 2.2 AA semantics, keyboard matrix, contrast & host obligations)
    const a11y = UI_COMPONENT_A11Y_DOCS[entry.mountId];
    if (a11y) {
      const badgeRow = document.createElement('div');
      badgeRow.className = 'inline-a11y-badges';
      badgeRow.innerHTML = [
        'WCAG 2.2 AA',
        '>= 4.5:1 Light & Dark',
        'Keyboard Navigable',
        'Reduced Motion Safe',
      ]
        .map((label) => `<span class="docs-pill">${escapeHtml(label)}</span>`)
        .join('');
      entry.a11yInner.appendChild(badgeRow);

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
  }

  function setCardView(
    mountId: string,
    view: ComponentViewMode,
    opts?: { docId?: string; sectionId?: string; syncHash?: boolean }
  ): void {
    const entry = registry.get(mountId);
    if (!entry) return;

    entry.view = view;
    entry.card.dataset.componentView = view;

    (Object.keys(entry.tabs) as ComponentViewMode[]).forEach((mode) => {
      const btn = entry.tabs[mode];
      const active = mode === view;
      btn.setAttribute('aria-selected', String(active));
      btn.tabIndex = active ? 0 : -1;
      btn.toggleAttribute('focusgroupstart', active);
    });

    if (view !== 'demos') {
      ensureCardDocsRendered(mountId);
    }

    const wasDemoHidden = entry.demoPane.hidden;
    entry.demoPane.hidden = view !== 'demos';

    toggleDocPane(entry.overviewPane, view === 'overview');
    toggleDocPane(entry.apiPane, view === 'api');
    toggleDocPane(entry.a11yPane, view === 'accessibility');

    if (wasDemoHidden && view === 'demos') {
      requestAnimationFrame(() => window.dispatchEvent(new Event('resize')));
    }

    if (view === 'api' && (opts?.sectionId || opts?.docId)) {
      requestAnimationFrame(() => {
        const target = opts.sectionId
          ? document.getElementById(`inline-api-${entry.mountId}-${opts.sectionId}`)
          : entry.apiInner.querySelector<HTMLElement>(`[data-inline-doc-id="${opts.docId}"]`);
        target?.scrollIntoView({ behavior: 'smooth', block: 'start' });
      });
    }

    if (
      opts?.syncHash &&
      entry.card.classList.contains('focused-example') &&
      !window.location.hash.startsWith('#deck=')
    ) {
      const nextHash =
        view === 'overview' ? `#example/${mountId}` : `#example/${mountId}/${view}`;
      if (window.location.hash !== nextHash) {
        window.history.replaceState(null, '', nextHash);
      }
    }
  }

  function getCardView(mountId: string): ComponentViewMode {
    return registry.get(mountId)?.view ?? 'demos';
  }

  function resetAllToDemos(): void {
    for (const mountId of registry.keys()) {
      setCardView(mountId, 'demos', { syncHash: false });
    }
  }

  function getFramework(): UiFrameworkTarget {
    return activeFramework;
  }

  function getFrameworkInstallCommand(): string {
    return getTargetMeta(activeFramework).installCmd;
  }

  function setFramework(nextFw: UiFrameworkTarget): void {
    activeFramework = nextFw;
    saveFramework(nextFw);
    for (const entry of registry.values()) {
      entry.syncFrameworkUi?.();
    }
    options.onFrameworkChange?.(nextFw, getTargetMeta(nextFw).installCmd);
  }

  return {
    setCardView,
    ensureCardDocsRendered,
    getCardView,
    resetAllToDemos,
    getFramework,
    getFrameworkInstallCommand,
    setFramework,
  };
}

function bindCopyButton(btn: HTMLButtonElement, getText: () => string): void {
  btn.addEventListener('click', async () => {
    try {
      await navigator.clipboard.writeText(getText());
    } catch {
      // Clipboard may be unavailable in non-HTTPS contexts
    }
    btn.textContent = 'Copied!';
    setTimeout(() => {
      btn.textContent = 'Copy';
    }, 1400);
  });
}

function createDocPane(className: string, labelledBy: string): HTMLElement {
  const pane = document.createElement('div');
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

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}
