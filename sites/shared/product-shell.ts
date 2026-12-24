import { attachDemoCodeDrawers } from '../../examples/demo-code.js';
import {
  StandaloneDocsController,
  copyTextWithFeedback,
  escapeHtml,
  focusAndHighlightTarget,
  initQuickSearch,
  type SearchEntry,
} from '../../examples/docs-render.js';
import type { DocPage } from '../../examples/docs-types.js';
import {
  DOC_TO_INLINE_TARGET_MAP,
  initInlineComponentDocsCore,
  type ComponentViewMode,
} from '../../examples/inline-docs-core.js';
import { initNavDropdowns } from '../../examples/nav-menus.js';
import { detachInstallPill, placeInstallPillInBody } from '../../examples/install-pill.js';
import { persistTheme, readStoredTheme, resolveSiteUrls } from '../../examples/site-theme.js';

export interface StandaloneProductContext {
  showToast: (message: string) => void;
  onThemeChange: (cb: (mode: 'light' | 'dark') => void) => void;
}

export interface StandaloneProductSiteOptions {
  product: string;
  productName: string;
  pkgName: string;
  baseTitle: string;
  docPages: DocPage[];
  defaultExampleView?: ComponentViewMode;
  initDemos: (ctx: StandaloneProductContext) => void;
}

function docOwnerProduct(docId: string): string | null {
  if (docId.startsWith('studio-')) return 'studio';
  if (docId.startsWith('table-')) return 'table';
  if (docId.startsWith('charts-')) return 'charts';
  if (docId.startsWith('transport-')) return 'transport';
  if (docId.startsWith('ingest-')) return 'ingest';
  if (docId.startsWith('schedule-')) return 'schedule';
  if (docId.startsWith('flow-')) return 'flow';
  if (docId.startsWith('query-')) return 'query';
  if (docId.startsWith('diff-')) return 'diff';
  if (docId.startsWith('forms-')) return 'forms';
  if (docId.startsWith('ui-')) return 'ui';
  if (docId.startsWith('export-')) return 'export';
  if (docId.startsWith('layout-')) return 'layout';
  return null;
}

export function bootStandaloneProductSite(options: StandaloneProductSiteOptions): void {
  const { product, productName, pkgName, baseTitle, docPages, initDemos } = options;
  const shortName = productName.replace(/^Pallattu\s+/, '');
  const defaultExampleView: ComponentViewMode = options.defaultExampleView ?? 'demos';
  const urls = resolveSiteUrls();

  // Hydrate cross-site links for local dev vs *.pallattu.dev production hosts
  document.querySelectorAll<HTMLAnchorElement>('[data-site-link]').forEach((anchor) => {
    const target = anchor.dataset.siteLink;
    if (target === 'hub') anchor.href = urls.hub;
    else if (target === 'deck') anchor.href = urls.deck;
    else if (target === 'flow') anchor.href = urls.flow;
  });
  document.querySelectorAll<HTMLAnchorElement>('[data-product-link]').forEach((anchor) => {
    const tab = anchor.dataset.productLink;
    if (tab) anchor.href = urls.productUrl(tab);
  });

  // Theme sync across *.pallattu.dev via cookie + localStorage fallback
  const themeListeners: Array<(mode: 'light' | 'dark') => void> = [];
  let isDarkMode = readStoredTheme('light') === 'dark';
  const themeBtn = document.getElementById('btn-toggle-theme');

  function applyTheme(): void {
    const mode: 'light' | 'dark' = isDarkMode ? 'dark' : 'light';
    document.body.classList.toggle('dark', isDarkMode);
    if (themeBtn) {
      themeBtn.textContent = isDarkMode ? 'Light Theme' : 'Dark Theme';
      themeBtn.setAttribute('aria-pressed', String(isDarkMode));
    }
    persistTheme(mode);
    for (const listener of themeListeners) listener(mode);
    window.dispatchEvent(new Event('resize'));
  }
  applyTheme();

  themeBtn?.addEventListener('click', () => {
    isDarkMode = !isDarkMode;
    applyTheme();
  });

  // Toast helper
  const toastEl = document.getElementById('demo-toast');
  let toastTimer: number | undefined;
  function showToast(message: string): void {
    if (!toastEl) return;
    toastEl.textContent = message;
    toastEl.classList.add('visible');
    toastEl.style.display = 'block';
    if (toastTimer) window.clearTimeout(toastTimer);
    toastTimer = window.setTimeout(() => {
      toastEl.classList.remove('visible');
      toastEl.style.display = 'none';
    }, 2200);
  }

  // Install pill copy button
  const installBtn = document.getElementById('btn-copy-install');
  const installWrapEl = document.getElementById('hero-install-wrap');
  const installCmdEl = document.getElementById('install-pill-cmd');
  const installStatusEl = document.getElementById('copy-install-status');
  installBtn?.addEventListener('click', async () => {
    const cmd = installCmdEl?.textContent?.trim() || `npm i ${pkgName}`;
    const ok = await copyTextWithFeedback(installStatusEl, cmd, {
      defaultLabel: 'Copy',
      successLabel: 'Copied',
      durationMs: 1400,
    });
    showToast(ok ? `Copied: ${cmd}` : 'Clipboard unavailable. Copy manually.');
  });

  // Dropdown navigation
  const productsTrigger = document.getElementById('btn-products-menu') as HTMLButtonElement | null;
  const productsMenu = document.getElementById('products-dropdown-menu');
  if (productsTrigger && productsMenu) {
    initNavDropdowns([{ trigger: productsTrigger, menu: productsMenu }]);
  }

  // Sidebar collapse toggle
  const sidebarToggleBtn = document.getElementById('btn-toggle-sidebar');
  sidebarToggleBtn?.addEventListener('click', () => {
    const collapsed = document.body.classList.toggle('sidebar-collapsed');
    sidebarToggleBtn.setAttribute('aria-expanded', String(!collapsed));
  });

  // View management
  const productPanel = document.getElementById(`tab-${product}`);
  const docsPanel = document.getElementById('tab-docs');
  const docsRoot = document.getElementById('docs-content-root');
  const focusCrumb = document.getElementById('example-focus-crumb');
  const backToGalleryBtn = document.getElementById('btn-back-to-gallery');
  const sidebarButtons = document.querySelectorAll<HTMLButtonElement>('#app-sidebar .sidebar-item');
  const jumpButtons = document.querySelectorAll<HTMLButtonElement>('[data-tab-jump]');
  let isSyncingFromHash = false;

  function setActiveSidebarItem(predicate: (btn: HTMLButtonElement) => boolean): void {
    sidebarButtons.forEach((btn) => {
      btn.classList.toggle('active', predicate(btn));
    });
  }

  function clearFocusedExample(): void {
    document.body.classList.remove('example-focus-mode');
    document.querySelectorAll('.demo-card.focused-example').forEach((card) => {
      card.classList.remove('focused-example');
    });
  }

  function setHash(nextHash: string): void {
    if (isSyncingFromHash) return;
    if (window.location.hash !== nextHash) {
      window.history.replaceState(null, '', nextHash);
    }
  }

  function activateHome(): void {
    clearFocusedExample();
    document.body.classList.remove('docs-mode');
    productPanel?.classList.add('active');
    docsPanel?.classList.remove('active');
    document.title = baseTitle;
    placeInstallPillInBody(installWrapEl, product);
    setActiveSidebarItem((btn) => btn.dataset.productHome === product);
    setHash(`#${product}`);
    window.scrollTo({ top: 0, behavior: 'auto' });
    requestAnimationFrame(() => window.dispatchEvent(new Event('resize')));
  }

  let inlineDocs!: ReturnType<typeof initInlineComponentDocsCore>;

  const docsController = new StandaloneDocsController({
    container: docsRoot!,
    pages: docPages,
    onNavigateDoc: (docId) => navigateDoc(docId),
  });

  function redirectToExternalDoc(docId: string, sectionId?: string): void {
    const owner = docOwnerProduct(docId);
    const suffix = sectionId ? `#docs/${docId}/${sectionId}` : `#docs/${docId}`;
    if (owner && owner !== 'studio' && owner !== product) {
      window.location.href = `${urls.productUrl(owner)}${suffix}`;
      return;
    }
    window.location.href = `${urls.deck}${suffix}`;
  }

  function navigateDoc(docId: string, sectionId?: string): void {
    const inlineTarget = DOC_TO_INLINE_TARGET_MAP[docId];
    if (inlineTarget?.product === product && docPages.some((p) => p.id === docId)) {
      const matchingBtn = Array.from(jumpButtons).find(
        (b) => b.dataset.scrollTarget === inlineTarget.mountId
      );
      activateExamplePage(inlineTarget.mountId, matchingBtn?.textContent?.trim(), {
        view: 'api',
        docId,
        sectionId,
      });
      return;
    }

    if (!docPages.some((p) => p.id === docId)) {
      redirectToExternalDoc(docId, sectionId);
      return;
    }

    clearFocusedExample();
    document.body.classList.add('docs-mode');
    productPanel?.classList.remove('active');
    docsPanel?.classList.add('active');

    detachInstallPill(installWrapEl);
    const page = docsController.renderDoc(docId);
    placeInstallPillInBody(installWrapEl, product);
    document.title = `${page.title} | ${productName}`;
    setActiveSidebarItem((btn) => btn.dataset.doc === page.id);
    setHash(sectionId ? `#docs/${page.id}/${sectionId}` : `#docs/${page.id}`);

    if (sectionId) {
      requestAnimationFrame(() => {
        focusAndHighlightTarget(document.getElementById(`doc-sec-${sectionId}`));
      });
    } else {
      window.scrollTo({ top: 0, behavior: 'auto' });
    }
  }

  function activateExamplePage(
    mountId: string,
    label?: string,
    opts?: { view?: ComponentViewMode; docId?: string; sectionId?: string }
  ): void {
    const mountEl = document.getElementById(mountId);
    const card = mountEl?.closest<HTMLElement>('.demo-card');
    if (!card) {
      activateHome();
      return;
    }

    clearFocusedExample();
    document.body.classList.remove('docs-mode');
    document.body.classList.add('example-focus-mode');
    productPanel?.classList.add('active');
    docsPanel?.classList.remove('active');
    card.classList.add('focused-example');
    placeInstallPillInBody(installWrapEl, product);

    const displayLabel = label ?? card.querySelector('h2')?.textContent?.trim() ?? mountId;
    if (focusCrumb) {
      focusCrumb.innerHTML = `<span>${escapeHtml(shortName)}</span><span>/</span><strong>${escapeHtml(displayLabel)}</strong>`;
    }
    document.title = `${displayLabel} | ${productName}`;
    setActiveSidebarItem((btn) => btn.dataset.scrollTarget === mountId);

    const view: ComponentViewMode = opts?.view ?? defaultExampleView;
    inlineDocs.setCardView(mountId, view, {
      docId: opts?.docId,
      sectionId: opts?.sectionId,
      syncHash: false,
    });
    setHash(view === defaultExampleView ? `#example/${mountId}` : `#example/${mountId}/${view}`);
    window.scrollTo({ top: 0, behavior: 'auto' });
    requestAnimationFrame(() => window.dispatchEvent(new Event('resize')));
  }

  // Mount code drawers, inline docs, and product live demos
  attachDemoCodeDrawers();
  inlineDocs = initInlineComponentDocsCore({
    pages: docPages,
    onOpenDoc: (docId) => navigateDoc(docId),
    onOpenExample: (_tab, targetId, label) => activateExamplePage(targetId, label),
    onFrameworkChange: () => {
      if (installCmdEl) {
        installCmdEl.textContent = inlineDocs.getInstallCommandForProduct(product);
      }
    },
  });
  if (installCmdEl) {
    installCmdEl.textContent = inlineDocs.getInstallCommandForProduct(product);
  }
  placeInstallPillInBody(installWrapEl, product);

  initDemos({
    showToast,
    onThemeChange: (cb) => themeListeners.push(cb),
  });

  // Wire sidebar, hero, and card navigation clicks
  document.addEventListener('click', (ev) => {
    const target = ev.target as HTMLElement | null;
    if (!target) return;

    const homeBtn = target.closest<HTMLElement>('[data-product-home]');
    if (homeBtn) {
      activateHome();
      return;
    }

    const docBtn = target.closest<HTMLElement>('[data-doc], [data-hero-doc], [data-doc-shortcut]');
    if (docBtn) {
      const docId =
        docBtn.dataset.doc ?? docBtn.dataset.heroDoc ?? docBtn.dataset.docShortcut;
      if (docId) navigateDoc(docId);
      return;
    }

    const heroScrollBtn = target.closest<HTMLElement>('[data-hero-scroll]');
    if (heroScrollBtn?.dataset.heroScroll) {
      const mountId = heroScrollBtn.dataset.heroScroll;
      const matchingBtn = Array.from(jumpButtons).find(
        (b) => b.dataset.scrollTarget === mountId
      );
      activateExamplePage(mountId, matchingBtn?.textContent?.trim());
      return;
    }

    const jumpBtn = target.closest<HTMLElement>('[data-tab-jump]');
    if (jumpBtn?.dataset.scrollTarget) {
      activateExamplePage(jumpBtn.dataset.scrollTarget, jumpBtn.textContent?.trim());
      return;
    }

    const hashLink = target.closest<HTMLAnchorElement>('a[href^="#docs/"], a[href^="#example/"]');
    if (hashLink) {
      ev.preventDefault();
      window.location.hash = hashLink.getAttribute('href')!;
    }
  });

  document.getElementById('brand-home-link')?.addEventListener('click', (ev) => {
    ev.preventDefault();
    activateHome();
  });

  backToGalleryBtn?.addEventListener('click', () => {
    activateHome();
  });

  // URL hash routing
  function syncFromHash(): void {
    isSyncingFromHash = true;
    try {
      const hash = window.location.hash;
      if (hash.startsWith('#docs/')) {
        const raw = hash.slice('#docs/'.length);
        const slashIdx = raw.indexOf('/');
        const docId = slashIdx >= 0 ? raw.slice(0, slashIdx) : raw;
        const sectionId = slashIdx >= 0 ? raw.slice(slashIdx + 1) : undefined;
        if (docPages.some((p) => p.id === docId)) {
          navigateDoc(docId, sectionId || undefined);
          return;
        }
      } else if (hash.startsWith('#example/')) {
        const raw = hash.slice('#example/'.length);
        let targetId = raw;
        let view: ComponentViewMode | undefined;
        if (raw.endsWith('/overview')) {
          targetId = raw.slice(0, -'/overview'.length);
          view = 'overview';
        } else if (raw.endsWith('/demos')) {
          targetId = raw.slice(0, -'/demos'.length);
          view = 'demos';
        } else if (raw.endsWith('/api')) {
          targetId = raw.slice(0, -'/api'.length);
          view = 'api';
        } else if (raw.endsWith('/docs')) {
          targetId = raw.slice(0, -'/docs'.length);
          view = 'api';
        } else if (raw.endsWith('/accessibility')) {
          targetId = raw.slice(0, -'/accessibility'.length);
          view = 'accessibility';
        }
        const matchingMount = document.getElementById(targetId);
        if (matchingMount) {
          const matchingBtn = Array.from(jumpButtons).find(
            (b) => b.dataset.scrollTarget === targetId
          );
          activateExamplePage(targetId, matchingBtn?.textContent?.trim(), { view });
          return;
        }
      }
      activateHome();
    } finally {
      isSyncingFromHash = false;
    }
  }

  syncFromHash();
  window.addEventListener('hashchange', syncFromHash);
  window.addEventListener('popstate', syncFromHash);

  // Quick Search across all rendered demo cards and product doc pages
  const qsDialog = document.getElementById('quick-search-modal') as HTMLDialogElement | null;
  const qsInput = document.getElementById('quick-search-input') as HTMLInputElement | null;
  const qsList = document.getElementById('quick-search-list');
  const qsTrigger = document.getElementById('btn-quick-search');

  if (qsDialog && qsInput && qsList) {
    const demoEntries: SearchEntry[] = [];
    const seenIds = new Set<string>();
    productPanel?.querySelectorAll<HTMLElement>('.demo-card').forEach((card) => {
      const mountEl = card.id.startsWith('standalone-')
        ? card
        : card.querySelector<HTMLElement>('[id^="standalone-"]');
      if (!mountEl || seenIds.has(mountEl.id)) return;
      seenIds.add(mountEl.id);
      const title = card.querySelector('h2')?.textContent?.trim() ?? mountEl.id;
      const subtitle = card.querySelector('.demo-card-subtitle')?.textContent?.trim() ?? '';
      demoEntries.push({
        id: `demo-${mountEl.id}`,
        title,
        subtitle,
        kind: 'Demo',
        keywords: `${mountEl.id} ${title} ${subtitle}`,
        onSelect: () => activateExamplePage(mountEl.id, title),
      });
    });

    const docEntries: SearchEntry[] = docPages.flatMap((page): SearchEntry[] => [
      {
        id: `doc-${page.id}`,
        title: page.title,
        subtitle: page.summary,
        kind: 'Doc',
        keywords: (page.keywords ?? []).join(' '),
        onSelect: () => navigateDoc(page.id),
      },
      ...page.sections.flatMap((sec): SearchEntry[] =>
        (sec.apiRows ?? []).map((row) => ({
          id: `api-${page.id}-${sec.id}-${row.name}`,
          title: `${row.name} (${page.title})`,
          subtitle: row.description,
          kind: 'API',
          keywords: `${row.name} ${row.type ?? ''} ${page.title} ${sec.heading}`,
          onSelect: () => navigateDoc(page.id, sec.id),
        }))
      ),
    ]);

    initQuickSearch({
      dialog: qsDialog,
      input: qsInput,
      list: qsList,
      triggerBtn: qsTrigger,
      entries: [...demoEntries, ...docEntries],
    });
  }
}
