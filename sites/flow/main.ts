import { attachDemoCodeDrawers } from '../../examples/demo-code.js';
import { FLOW_API_PAGES } from '../../examples/docs-flow-api.js';
import { FRAMEWORK_DOC_PAGES } from '../../examples/docs-frameworks.js';
import { PRODUCT_A11Y_DOC_PAGES } from '../../examples/docs-product-a11y.js';
import {
  StandaloneDocsController,
  copyTextWithFeedback,
  escapeHtml,
  focusAndHighlightTarget,
  initQuickSearch,
  type SearchEntry,
} from '../../examples/docs-render.js';
import type { DocPage } from '../../examples/docs-types.js';
import { FLOW_EXAMPLES } from '../../examples/flow-catalog.js';
import { initStandaloneFlow } from '../../examples/flow-demo.js';
import {
  DOC_TO_INLINE_TARGET_MAP,
  initInlineComponentDocsCore,
  type ComponentViewMode,
} from '../../examples/inline-docs-core.js';
import { initNavDropdowns } from '../../examples/nav-menus.js';
import { detachInstallPill, placeInstallPillInBody } from '../../examples/install-pill.js';
import { persistTheme, readStoredTheme, resolveSiteUrls } from '../../examples/site-theme.js';

const BASE_DOC_TITLE = 'Pallattu Flow | Zero-Dependency Diagrams, Flowcharts & Visual Node Editor';

const FLOW_DOC_PAGES: DocPage[] = [
  ...FLOW_API_PAGES,
  ...PRODUCT_A11Y_DOC_PAGES.filter((p) => p.id === 'flow-accessibility'),
  ...FRAMEWORK_DOC_PAGES.filter((p) => p.id.startsWith('flow-')),
];

function hydrateCrossSiteLinks(): void {
  const urls = resolveSiteUrls();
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
}

function buildFlowMarkupFromCatalog(): void {
  const sidebarList = document.getElementById('flow-sidebar-examples');
  const flowPanel = document.getElementById('tab-flow');
  if (!sidebarList || !flowPanel) return;

  const sidebarFrag = document.createDocumentFragment();
  const cardsFrag = document.createDocumentFragment();

  for (let idx = 0; idx < FLOW_EXAMPLES.length; idx++) {
    const spec = FLOW_EXAMPLES[idx]!;
    const sbBtn = document.createElement('button');
    sbBtn.type = 'button';
    sbBtn.className = 'sidebar-item';
    sbBtn.dataset.tabJump = 'flow';
    sbBtn.dataset.scrollTarget = spec.mountId;
    sbBtn.textContent = spec.sidebarLabel;
    sidebarFrag.appendChild(sbBtn);

    const card = document.createElement('div');
    card.className = 'demo-card';
    if (idx < FLOW_EXAMPLES.length - 1) {
      card.style.marginBottom = '16px';
    }
    const badgeHtml = spec.badge
      ? `<span class="badge">${escapeHtml(spec.badge)}</span>`
      : '';
    card.innerHTML = `
      <div class="demo-card-header">
        <div>
          <h2>${escapeHtml(spec.title)}</h2>
          <p class="demo-card-subtitle">${escapeHtml(spec.subtitle)}</p>
        </div>
        <div style="display:flex;align-items:center;gap:6px;flex-wrap:wrap;">
          <button type="button" class="demo-btn" data-doc="${escapeHtml(spec.docId)}">${escapeHtml(spec.docLabel)}</button>
          ${badgeHtml}
        </div>
      </div>
      <div id="${escapeHtml(spec.mountId)}"></div>
    `;
    cardsFrag.appendChild(card);
  }

  sidebarList.appendChild(sidebarFrag);
  flowPanel.appendChild(cardsFrag);
}

hydrateCrossSiteLinks();
buildFlowMarkupFromCatalog();

// Theme sync across *.pallattu.dev via cookie + localStorage fallback
let isDarkMode = readStoredTheme('light') === 'dark';
const themeBtn = document.getElementById('btn-toggle-theme');

function applyTheme(): void {
  const mode = isDarkMode ? 'dark' : 'light';
  document.body.classList.toggle('dark', isDarkMode);
  if (themeBtn) {
    themeBtn.textContent = isDarkMode ? 'Light Theme' : 'Dark Theme';
    themeBtn.setAttribute('aria-pressed', String(isDarkMode));
  }
  persistTheme(mode);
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
  if (toastTimer) window.clearTimeout(toastTimer);
  toastTimer = window.setTimeout(() => {
    toastEl.classList.remove('visible');
  }, 2200);
}

// Install pill copy button
const installBtn = document.getElementById('btn-copy-install');
const installWrapEl = document.getElementById('hero-install-wrap');
const installCmdEl = document.getElementById('install-pill-cmd');
const installStatusEl = document.getElementById('copy-install-status');
installBtn?.addEventListener('click', async () => {
  const cmd = installCmdEl?.textContent?.trim() || 'npm i @pallattu/flow';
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
const flowPanel = document.getElementById('tab-flow');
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
  flowPanel?.classList.add('active');
  docsPanel?.classList.remove('active');
  document.title = BASE_DOC_TITLE;
  placeInstallPillInBody(installWrapEl, 'flow');
  setActiveSidebarItem((btn) => btn.dataset.productHome === 'flow');
  setHash('#flow');
  window.scrollTo({ top: 0, behavior: 'auto' });
}

let inlineDocs!: ReturnType<typeof initInlineComponentDocsCore>;

const docsController = new StandaloneDocsController({
  container: docsRoot!,
  pages: FLOW_DOC_PAGES,
  onNavigateDoc: (docId) => navigateDoc(docId),
});

function navigateDoc(docId: string, sectionId?: string): void {
  const inlineTarget = DOC_TO_INLINE_TARGET_MAP[docId];
  if (inlineTarget?.product === 'flow') {
    const spec = FLOW_EXAMPLES.find((ex) => ex.mountId === inlineTarget.mountId);
    activateExamplePage(inlineTarget.mountId, spec?.sidebarLabel, {
      view: 'api',
      docId,
      sectionId,
    });
    return;
  }

  clearFocusedExample();
  document.body.classList.add('docs-mode');
  flowPanel?.classList.remove('active');
  docsPanel?.classList.add('active');

  detachInstallPill(installWrapEl);
  const page = docsController.renderDoc(docId);
  placeInstallPillInBody(installWrapEl, 'flow');
  document.title = `${page.title} | Pallattu Flow`;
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
  flowPanel?.classList.add('active');
  docsPanel?.classList.remove('active');
  card.classList.add('focused-example');
  placeInstallPillInBody(installWrapEl, 'flow');

  const displayLabel = label ?? card.querySelector('h2')?.textContent?.trim() ?? mountId;
  if (focusCrumb) {
    focusCrumb.innerHTML = `<span>Flow</span><span>/</span><strong>${escapeHtml(displayLabel)}</strong>`;
  }
  document.title = `${displayLabel} | Pallattu Flow`;
  setActiveSidebarItem((btn) => btn.dataset.scrollTarget === mountId);

  const view: ComponentViewMode = opts?.view ?? 'demos';
  inlineDocs.setCardView(mountId, view, {
    docId: opts?.docId,
    sectionId: opts?.sectionId,
    syncHash: false,
  });
  setHash(view === 'demos' ? `#example/${mountId}` : `#example/${mountId}/${view}`);
  window.scrollTo({ top: 0, behavior: 'auto' });
  requestAnimationFrame(() => window.dispatchEvent(new Event('resize')));
}

// Mount code drawers, inline docs, and live Flow demos
attachDemoCodeDrawers();
inlineDocs = initInlineComponentDocsCore({
  pages: FLOW_DOC_PAGES,
  onOpenDoc: (docId) => navigateDoc(docId),
  onOpenExample: (_tab, targetId, label) => activateExamplePage(targetId, label),
  onFrameworkChange: (_fw, _cmd) => {
    if (installCmdEl) {
      installCmdEl.textContent = inlineDocs.getInstallCommandForProduct('flow');
    }
  },
});
if (installCmdEl) {
  installCmdEl.textContent = inlineDocs.getInstallCommandForProduct('flow');
}
placeInstallPillInBody(installWrapEl, 'flow');
initStandaloneFlow();

// Wire sidebar, hero, and card doc/scroll buttons
document.addEventListener('click', (ev) => {
  const target = ev.target as HTMLElement | null;
  if (!target) return;

  const homeBtn = target.closest<HTMLElement>('[data-product-home]');
  if (homeBtn) {
    activateHome();
    return;
  }

  const docBtn = target.closest<HTMLElement>('[data-doc], [data-hero-doc]');
  if (docBtn) {
    const docId = docBtn.dataset.doc ?? docBtn.dataset.heroDoc;
    if (docId) navigateDoc(docId);
    return;
  }

  const heroScrollBtn = target.closest<HTMLElement>('[data-hero-scroll]');
  if (heroScrollBtn?.dataset.heroScroll) {
    const mountId = heroScrollBtn.dataset.heroScroll;
    const spec = FLOW_EXAMPLES.find((ex) => ex.mountId === mountId);
    activateExamplePage(mountId, spec?.sidebarLabel);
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
    const href = hashLink.getAttribute('href')!;
    window.location.hash = href;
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
      if (FLOW_DOC_PAGES.some((p) => p.id === docId)) {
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
      const matchingBtn = Array.from(jumpButtons).find(
        (b) => b.dataset.scrollTarget === targetId
      );
      if (matchingBtn) {
        activateExamplePage(targetId, matchingBtn.textContent?.trim(), { view });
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

// Quick Search across all Flow examples and Flow doc pages
const qsDialog = document.getElementById('quick-search-modal') as HTMLDialogElement | null;
const qsInput = document.getElementById('quick-search-input') as HTMLInputElement | null;
const qsList = document.getElementById('quick-search-list');
const qsTrigger = document.getElementById('btn-quick-search');

if (qsDialog && qsInput && qsList) {
  const entries: SearchEntry[] = [
    ...FLOW_EXAMPLES.map((spec) => ({
      id: `demo-${spec.mountId}`,
      title: spec.title,
      subtitle: spec.subtitle,
      kind: 'Demo' as const,
      keywords: spec.keywords,
      onSelect: () => activateExamplePage(spec.mountId, spec.sidebarLabel),
    })),
    ...FLOW_DOC_PAGES.flatMap((page): SearchEntry[] => [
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
    ]),
  ];

  initQuickSearch({
    dialog: qsDialog,
    input: qsInput,
    list: qsList,
    triggerBtn: qsTrigger,
    entries,
  });
}
