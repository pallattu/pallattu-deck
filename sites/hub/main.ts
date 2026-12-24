import { copyTextWithFeedback } from '../../examples/docs-render.js';
import { persistTheme, readStoredTheme, resolveSiteUrls } from '../../examples/site-theme.js';

interface FeaturedSite {
  domain: string;
  title: string;
  description: string;
  ctaLabel: string;
  href: string;
}

interface ProductCard {
  name: string;
  pkg: string;
  description: string;
  tab: string;
  linkLabel: string;
}

interface ProductGroup {
  title: string;
  items: ProductCard[];
}

const urls = resolveSiteUrls();

// Hydrate static links in header/hero/footer
document.querySelectorAll<HTMLAnchorElement>('[data-site-link]').forEach((anchor) => {
  const key = anchor.dataset.siteLink;
  if (key === 'hub') anchor.href = urls.hub;
  else if (key === 'deck') anchor.href = urls.deck;
  else if (key === 'flow') anchor.href = urls.flow;
});
document.querySelectorAll<HTMLAnchorElement>('[data-product-link]').forEach((anchor) => {
  const tab = anchor.dataset.productLink;
  if (tab) anchor.href = urls.productUrl(tab);
});

// Theme sync via shared *.pallattu.dev cookie + localStorage fallback
let isDark = readStoredTheme('light') === 'dark';
const themeToggle = document.getElementById('hub-theme-toggle');

function applyTheme(): void {
  const mode = isDark ? 'dark' : 'light';
  document.body.classList.toggle('dark', isDark);
  if (themeToggle) {
    themeToggle.textContent = isDark ? 'Light Theme' : 'Dark Theme';
    themeToggle.setAttribute('aria-pressed', String(isDark));
  }
  persistTheme(mode);
}
applyTheme();

themeToggle?.addEventListener('click', () => {
  isDark = !isDark;
  applyTheme();
});

const liveStatus = document.getElementById('hub-live-status');
function announce(message: string): void {
  if (!liveStatus) return;
  liveStatus.textContent = '';
  requestAnimationFrame(() => {
    liveStatus.textContent = message;
  });
}

const featuredSites: FeaturedSite[] = [
  {
    domain: 'deck.pallattu.dev',
    title: 'Pallattu Deck',
    description:
      'Embeddable dashboard studio, interactive Theme Builder, and full documentation portal for tables, charts, and foundations.',
    ctaLabel: 'Open Deck Studio →',
    href: urls.deck,
  },
  {
    domain: 'flow.pallattu.dev',
    title: 'Pallattu Flow',
    description:
      'Dedicated micro-site for interactive node canvases, visual diagram editors, Flow DSL, Markdown embedding, and all 14 UML 2.5 diagrams.',
    ctaLabel: 'Open Flow Site →',
    href: urls.flow,
  },
  {
    domain: 'mcp.pallattu.dev',
    title: 'Pallattu Flow MCP',
    description:
      'Remote MCP server endpoint for diagram authoring and rendering from compatible AI clients with live Flow SVG output.',
    ctaLabel: 'Read MCP Docs →',
    href: `${urls.flow}#docs/flow-mcp-api`,
  },
];

const featuredGrid = document.getElementById('featured-grid');
if (featuredGrid) {
  for (const site of featuredSites) {
    const card = document.createElement('article');
    card.className = 'hub-featured-card';

    const body = document.createElement('div');
    const badge = document.createElement('span');
    badge.className = 'hub-domain-badge';
    badge.textContent = site.domain;
    const h3 = document.createElement('h3');
    h3.textContent = site.title;
    const p = document.createElement('p');
    p.textContent = site.description;
    body.append(badge, h3, p);

    const link = document.createElement('a');
    link.className = 'hub-btn hub-btn-secondary';
    link.href = site.href;
    link.textContent = site.ctaLabel;

    card.append(body, link);
    featuredGrid.appendChild(card);
  }
}

const productGroups: ProductGroup[] = [
  {
    title: 'Analytics & Data Grids',
    items: [
      {
        name: 'Deck',
        pkg: '@pallattu/deck',
        description: 'Embeddable dashboard builder with drag/resize grid, cross-filtering, undo/redo, and save coordination.',
        tab: 'studio',
        linkLabel: 'Open Deck →',
      },
      {
        name: 'Table',
        pkg: '@pallattu/table',
        description: 'Virtualized data grid with inline editing, grouping, pivoting, remote row models, and XLSX/CSV export.',
        tab: 'table',
        linkLabel: 'Explore Table →',
      },
      {
        name: 'Charts',
        pkg: '@pallattu/charts',
        description: '33 native SVG chart families and KPI cards with modular subpath imports and accessible text summaries.',
        tab: 'charts',
        linkLabel: 'Explore Charts →',
      },
    ],
  },
  {
    title: 'Diagrams & Planning',
    items: [
      {
        name: 'Flow',
        pkg: '@pallattu/flow',
        description: 'Node canvas, visual editor, Flow DSL, Markdown embedding, and all 14 UML 2.5 diagram types.',
        tab: 'flow',
        linkLabel: 'Open Flow →',
      },
      {
        name: 'Schedule',
        pkg: '@pallattu/schedule',
        description: 'Interactive Gantt charts and resource timelines with dependency links and keyboard navigation.',
        tab: 'schedule',
        linkLabel: 'Explore Schedule →',
      },
    ],
  },
  {
    title: 'Workflows & UI',
    items: [
      {
        name: 'UI',
        pkg: '@pallattu/ui',
        description: 'Accessible design tokens and modular components including dialogs, menus, kanban, calendar, and tree views.',
        tab: 'ui',
        linkLabel: 'Explore UI →',
      },
      {
        name: 'Forms',
        pkg: '@pallattu/forms',
        description: 'Schema-driven forms and multi-step onboarding wizards with accessible validation and state handling.',
        tab: 'forms',
        linkLabel: 'Explore Forms →',
      },
      {
        name: 'Query',
        pkg: '@pallattu/query',
        description: 'Visual rule and filter builder that compiles nested conditions to structured predicates.',
        tab: 'query',
        linkLabel: 'Explore Query →',
      },
      {
        name: 'Diff',
        pkg: '@pallattu/diff',
        description: 'Side-by-side record and config diff viewer with review and approval workflow hooks.',
        tab: 'diff',
        linkLabel: 'Explore Diff →',
      },
    ],
  },
  {
    title: 'Foundations & I/O',
    items: [
      {
        name: 'Ingest',
        pkg: '@pallattu/ingest',
        description: 'Client-side streaming CSV/TSV/XLSX parsing, column mapping, validation, and chunked upload wizard.',
        tab: 'ingest',
        linkLabel: 'Explore Ingest →',
      },
      {
        name: 'Export',
        pkg: '@pallattu/export',
        description: 'Native client-side PPTX and PDF report exporters for tables, charts, and studio dashboards.',
        tab: 'export',
        linkLabel: 'Explore Export →',
      },
      {
        name: 'Transport',
        pkg: '@pallattu/transport',
        description: 'Composable fetch middleware for caching, deduplication, retries, and SSE/NDJSON streaming.',
        tab: 'transport',
        linkLabel: 'Explore Transport →',
      },
      {
        name: 'Layout',
        pkg: '@pallattu/layout',
        description: 'Responsive grid collision, compaction, and Pointer Events drag/resize math engine.',
        tab: 'layout',
        linkLabel: 'Explore Layout →',
      },
      {
        name: 'Data',
        pkg: '@pallattu/data',
        description: 'Schema inference, filtering, grouping, pivoting, computed fields, CSV parsing, and async adapters.',
        tab: 'docs/getting-started',
        linkLabel: 'Docs →',
      },
    ],
  },
];

const suiteGroups = document.getElementById('suite-groups');
if (suiteGroups) {
  for (const group of productGroups) {
    const groupWrap = document.createElement('div');
    const heading = document.createElement('h3');
    heading.className = 'hub-group-title';
    heading.textContent = group.title;

    const grid = document.createElement('div');
    grid.className = 'hub-card-grid';

    for (const item of group.items) {
      const card = document.createElement('article');
      card.className = 'hub-card';

      const top = document.createElement('div');
      const head = document.createElement('div');
      head.className = 'hub-card-head';
      const h4 = document.createElement('h4');
      h4.textContent = item.name;
      const pkgEl = document.createElement('code');
      pkgEl.textContent = item.pkg;
      head.append(h4, pkgEl);

      const desc = document.createElement('p');
      desc.textContent = item.description;
      top.append(head, desc);

      const domainHost =
        item.tab === 'studio'
          ? 'deck.pallattu.dev'
          : item.tab.startsWith('docs/')
            ? null
            : `${item.tab}.pallattu.dev`;
      if (domainHost) {
        const domainBadge = document.createElement('span');
        domainBadge.className = 'hub-domain-badge hub-domain-badge-sm';
        domainBadge.textContent = domainHost;
        head.before(domainBadge);
      }

      const footer = document.createElement('div');
      footer.className = 'hub-card-footer';

      const link = document.createElement('a');
      link.className = 'hub-card-link';
      link.href = urls.productUrl(item.tab);
      link.textContent = item.linkLabel;

      const installCmd = `npm i ${item.pkg}`;
      const copyBtn = document.createElement('button');
      copyBtn.type = 'button';
      copyBtn.className = 'hub-copy-btn';
      copyBtn.textContent = installCmd;
      copyBtn.setAttribute('aria-label', `Copy install command ${installCmd}`);
      copyBtn.addEventListener('click', async () => {
        const ok = await copyTextWithFeedback(copyBtn, installCmd, {
          defaultLabel: installCmd,
          successLabel: 'Copied!',
          durationMs: 1400,
        });
        announce(ok ? `Copied ${installCmd}` : `Could not copy ${installCmd}`);
      });

      footer.append(link, copyBtn);
      card.append(top, footer);
      grid.appendChild(card);
    }

    groupWrap.append(heading, grid);
    suiteGroups.appendChild(groupWrap);
  }
}
