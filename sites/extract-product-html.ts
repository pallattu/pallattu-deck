export interface ExtractedProductSections {
  sidebarHtml: string;
  heroHtml: string;
  panelHtml: string;
}

export interface SuiteSiteLinkSpec {
  id: string;
  label: string;
  pkg: string;
  group: 'core' | 'diagrams' | 'ui' | 'foundations';
}

export const SUITE_DROPDOWN_SITES: ReadonlyArray<SuiteSiteLinkSpec> = [
  { id: 'table', label: 'Table Data Grid', pkg: '@pallattu/table', group: 'core' },
  { id: 'charts', label: 'Charts & KPIs', pkg: '@pallattu/charts', group: 'core' },
  { id: 'flow', label: 'Flow Diagrams', pkg: '@pallattu/flow', group: 'diagrams' },
  { id: 'schedule', label: 'Schedule & Gantt', pkg: '@pallattu/schedule', group: 'diagrams' },
  { id: 'ui', label: 'UI Component Kit', pkg: '@pallattu/ui', group: 'ui' },
  { id: 'forms', label: 'Forms & Wizards', pkg: '@pallattu/forms', group: 'ui' },
  { id: 'query', label: 'Query & Filters', pkg: '@pallattu/query', group: 'ui' },
  { id: 'diff', label: 'Diff & Approval', pkg: '@pallattu/diff', group: 'ui' },
  { id: 'ingest', label: 'Ingest Pipeline', pkg: '@pallattu/ingest', group: 'foundations' },
  { id: 'export', label: 'Export PPTX & PDF', pkg: '@pallattu/export', group: 'foundations' },
  { id: 'transport', label: 'Transport & Streams', pkg: '@pallattu/transport', group: 'foundations' },
  { id: 'layout', label: 'Layout & Data', pkg: '@pallattu/layout', group: 'foundations' },
];

function escapeAttr(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

/**
 * Extract the exact balanced outer HTML element matching startRegex.
 */
export function extractBalancedElement(
  html: string,
  startRegex: RegExp,
  tagName: 'div' | 'section'
): string {
  const match = startRegex.exec(html);
  if (!match || match.index === undefined) {
    throw new Error(`Could not find <${tagName}> matching ${String(startRegex)}`);
  }

  const startIdx = match.index;
  const tokenRe = new RegExp(`<\\/?${tagName}\\b[^>]*>`, 'gi');
  tokenRe.lastIndex = startIdx;

  let depth = 0;
  let token: RegExpExecArray | null;
  while ((token = tokenRe.exec(html)) !== null) {
    const raw = token[0];
    if (raw.startsWith('</')) {
      depth -= 1;
      if (depth === 0) {
        return html.slice(startIdx, token.index + raw.length);
      }
    } else if (!raw.endsWith('/>')) {
      depth += 1;
    }
  }

  throw new Error(`Unbalanced <${tagName}> starting at index ${startIdx}`);
}

/**
 * Extract sidebar, hero, and main tab panel markup for one product from root index.html.
 */
export function extractProductSections(
  indexHtml: string,
  product: string
): ExtractedProductSections {
  const sidebarHtml = extractBalancedElement(
    indexHtml,
    new RegExp(`<div\\s+class="sidebar-product-panel"\\s+data-sidebar-product="${product}"[^>]*>`, 'i'),
    'div'
  );
  const heroHtml = extractBalancedElement(
    indexHtml,
    new RegExp(`<div\\s+class="hero-product-panel"\\s+data-hero-product="${product}"[^>]*>`, 'i'),
    'div'
  );
  let panelHtml = extractBalancedElement(
    indexHtml,
    new RegExp(`<section\\s+id="tab-${product}"\\s+class="tab-panel(?:\\s+active)?"[^>]*>`, 'i'),
    'section'
  );
  panelHtml = panelHtml.replace(
    new RegExp(`^<section\\s+id="tab-${product}"\\s+class="tab-panel"`),
    `<section id="tab-${product}" class="tab-panel active"`
  );

  return { sidebarHtml, heroHtml, panelHtml };
}

function renderDropdownItems(activeProduct: string, items: ReadonlyArray<SuiteSiteLinkSpec>): string {
  return items
    .map((item) => {
      const activeClass = item.id === activeProduct ? ' active' : '';
      return `<a role="menuitem" class="nav-dropdown-item${activeClass}" href="https://${item.id}.pallattu.dev/" data-product-link="${item.id}" style="text-decoration:none;">
                    <span class="nav-dropdown-item-row">
                      <span class="nav-dropdown-item-title">${escapeAttr(item.label)}</span>
                      <span class="nav-dropdown-item-pkg">${escapeAttr(item.pkg)}</span>
                    </span>
                  </a>`;
    })
    .join('\n                  ');
}

export function renderStandaloneProductShell(options: {
  product: string;
  productName: string;
  pkgName: string;
  sidebarHtml: string;
  heroHtml: string;
  panelHtml: string;
}): string {
  const { product, productName, pkgName, sidebarHtml, heroHtml, panelHtml } = options;
  const shortName = productName.replace(/^Pallattu\s+/, '');
  const coreItems = SUITE_DROPDOWN_SITES.filter((s) => s.group === 'core' || s.group === 'diagrams');
  const otherItems = SUITE_DROPDOWN_SITES.filter((s) => s.group === 'ui' || s.group === 'foundations');

  return `<header class="site-nav">
      <div class="site-nav-inner">
        <div class="nav-left">
          <button
            id="btn-toggle-sidebar"
            class="sidebar-toggle-btn"
            type="button"
            aria-label="Toggle sidebar navigation"
            aria-expanded="true"
            title="Toggle sidebar"
          >
            ☰
          </button>
          <a class="brand" href="#${escapeAttr(product)}" id="brand-home-link">
            <span class="brand-mark">P</span>
            <span class="brand-text">
              <span class="brand-name">${escapeAttr(productName)}</span>
              <span class="brand-sub">${escapeAttr(pkgName)}</span>
            </span>
          </a>
          <nav class="top-product-nav" aria-label="Suite navigation">
            <a class="nav-dropdown-trigger" style="text-decoration:none;" href="https://pallattu.dev/" data-site-link="hub">
              All Products
            </a>
            <div class="nav-dropdown">
              <button
                type="button"
                id="btn-products-menu"
                class="nav-dropdown-trigger"
                aria-haspopup="menu"
                aria-expanded="false"
                aria-controls="products-dropdown-menu"
              >
                <span class="nav-dropdown-prefix">Suite:</span>
                <strong>${escapeAttr(shortName)}</strong>
                <span class="nav-dropdown-caret" aria-hidden="true">▾</span>
              </button>
              <div
                id="products-dropdown-menu"
                class="nav-dropdown-menu"
                role="menu"
                aria-labelledby="btn-products-menu"
                hidden
              >
                <div class="nav-dropdown-group" role="group" aria-labelledby="nav-suite-primary">
                  <div id="nav-suite-primary" class="nav-dropdown-group-label" role="presentation">Suite &amp; Studio</div>
                  <a role="menuitem" class="nav-dropdown-item" href="https://pallattu.dev/" data-site-link="hub" style="text-decoration:none;">
                    <span class="nav-dropdown-item-row">
                      <span class="nav-dropdown-item-title">Pallattu Suite Hub</span>
                      <span class="nav-dropdown-item-pkg">pallattu.dev</span>
                    </span>
                  </a>
                  <a role="menuitem" class="nav-dropdown-item" href="https://deck.pallattu.dev/" data-site-link="deck" style="text-decoration:none;">
                    <span class="nav-dropdown-item-row">
                      <span class="nav-dropdown-item-title">Pallattu Deck Studio</span>
                      <span class="nav-dropdown-item-pkg">deck.pallattu.dev</span>
                    </span>
                  </a>
                  ${renderDropdownItems(product, coreItems)}
                </div>
                <div class="nav-dropdown-group" role="group" aria-labelledby="nav-suite-more">
                  <div id="nav-suite-more" class="nav-dropdown-group-label" role="presentation">UI &amp; Foundations</div>
                  ${renderDropdownItems(product, otherItems)}
                </div>
              </div>
            </div>
          </nav>
        </div>

        <div class="nav-right">
          <button id="btn-quick-search" class="search-trigger" type="button" aria-label="Search ${escapeAttr(shortName)} docs and demos">
            <span>Search</span>
            <kbd>⌘K</kbd>
          </button>
          <a class="nav-link" href="https://github.com/pallattu/pallattu-deck" target="_blank" rel="noreferrer">GitHub</a>
          <button id="btn-toggle-theme" class="demo-btn" type="button">Dark Theme</button>
        </div>
      </div>
    </header>

    <div class="app-frame">
      <aside id="app-sidebar" class="sidebar" aria-label="${escapeAttr(productName)} navigation">
        <div class="sidebar-section" role="navigation" aria-label="${escapeAttr(shortName)} sidebar">
          ${sidebarHtml}
        </div>
      </aside>

      <main class="main-content" id="main-content">
        <section class="hero">
          ${heroHtml}
          <div id="hero-install-wrap" class="hero-install-row" data-install-slot="hero">
            <button id="btn-copy-install" class="install-pill" type="button" title="Copy install command">
              <span class="install-pill-prompt" aria-hidden="true">$</span>
              <span id="install-pill-cmd">npm i ${escapeAttr(pkgName)}</span>
              <span id="copy-install-status" class="install-pill-status">Copy</span>
            </button>
          </div>
        </section>

        <div class="playground-shell">
          <div id="example-focus-bar" class="example-focus-bar">
            <button id="btn-back-to-gallery" class="demo-btn" type="button">← All ${escapeAttr(shortName)} Examples</button>
            <span id="example-focus-crumb" class="docs-breadcrumb" style="margin:0;"></span>
          </div>

          ${panelHtml}

          <section id="tab-docs" class="tab-panel">
            <div id="docs-content-root"></div>
          </section>
        </div>
      </main>
    </div>

    <div id="demo-toast" class="toast-banner" role="status" aria-live="polite"></div>

    <dialog id="quick-search-modal" class="qs-modal" aria-label="Quick search">
      <div class="qs-header">
        <input
          id="quick-search-input"
          class="qs-input"
          type="search"
          role="combobox"
          aria-label="Search ${escapeAttr(shortName)} docs, API options, or demos"
          aria-autocomplete="list"
          aria-expanded="false"
          aria-controls="quick-search-list"
          placeholder="Search ${escapeAttr(shortName)} docs, API options, or demos..."
          autocomplete="off"
        />
      </div>
      <div id="quick-search-list" class="qs-list" role="listbox"></div>
    </dialog>`;
}
