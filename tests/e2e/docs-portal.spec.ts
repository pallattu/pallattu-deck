import { expect, test, type Page } from '@playwright/test';

const DEV_BASE = 'http://127.0.0.1:4173';

async function selectProduct(
  page: Page,
  product: 'studio' | 'table' | 'charts' | 'transport' | 'ingest' | 'schedule' | 'flow' | 'query' | 'diff' | 'forms' | 'ui' | 'export' | 'layout'
): Promise<void> {
  await page.locator('#btn-products-menu').click();
  await page.locator(`#products-dropdown-menu [data-product-nav="${product}"]`).click();
}

test.describe('Docs Portal, Interactive Theme Builder, and Quick Search', () => {
  test('renders docs pages from sidebar, supports deep links, and interactive theme builder works live', async ({
    page,
  }) => {
    const errors: string[] = [];
    page.on('pageerror', (err) => errors.push(err.message));

    await page.goto(DEV_BASE);
    await page.waitForSelector('.pd-root');

    // Navigate to Getting Started doc: demo hero banner should hide and TOC should appear
    await page.locator('[data-doc="getting-started"]').click();
    await expect(page.locator('#docs-content-root h2')).toHaveText('Getting Started');
    await expect(page.locator('.hero')).toBeHidden();
    await expect(page.locator('.docs-toc')).toBeVisible();
    expect(page.url()).toContain('#docs/getting-started');

    // Navigate to Theming & Builder
    await page.locator('[data-doc="theming-api"]').click();
    await expect(page.locator('#docs-content-root h2').first()).toHaveText('Theming & Brand Builder');
    await expect(page.locator('#docs-theme-builder-host .tb-preview-chart svg')).toBeVisible();
    await expect(page.locator('#docs-theme-builder-host .pt-table-root')).toBeVisible();
    await expect(page.locator('#docs-theme-builder-host .tb-preview-ui .pui-callout')).toBeVisible();
    await expect(page.locator('#docs-theme-builder-host .tb-preview-ui .pui-stepper')).toBeVisible();

    await page.locator('[data-tb="fontFamily"]').selectOption('ui-monospace, SFMono-Regular, Menlo, monospace');
    const uiFontFamily = await page
      .locator('#docs-theme-builder-host .tb-preview-ui .pui-callout')
      .evaluate((el) => getComputedStyle(el).fontFamily);
    expect(uiFontFamily.toLowerCase()).toContain('mono');

    // Change density to compact and verify preview table row height + generated TS snippet update
    await page.locator('[data-tb="density"]').selectOption('compact');
    await expect(page.locator('[data-tb-code]')).toContainText("density: 'compact'");
    const previewRowHeight = await page
      .locator('#docs-theme-builder-host [role="row"][aria-rowindex="2"]')
      .evaluate((el) => (el as HTMLElement).style.height);
    expect(previewRowHeight).toBe('30px');

    // Apply custom theme to entire demo
    await page.locator('[data-tb-action="apply-site"]').click();
    await expect(page.locator('#deck-mount .pd-root')).toHaveAttribute('data-density', 'compact');

    // Deep link reload directly into Capability Matrix
    await page.goto(`${DEV_BASE}#docs/matrix`);
    await expect(page.locator('#docs-content-root h2')).toHaveText(
      'Capability & Performance Matrix'
    );

    expect(errors).toEqual([]);
  });

  test('quick search modal filters API symbols and jumps directly to the matching doc', async ({
    page,
  }) => {
    await page.goto(DEV_BASE);
    await page.waitForSelector('.pd-root');

    // Open via top bar button
    await page.locator('#btn-quick-search').click();
    await expect(page.locator('#quick-search-modal')).toBeVisible();

    // Search for an API option and press Enter -> opens Table card inline API Docs tab
    await page.locator('#quick-search-input').fill('remoteRowSource');
    await expect(page.locator('#quick-search-list .qs-item').first()).toContainText(
      'remoteRowSource'
    );
    await page.locator('#quick-search-input').press('Enter');

    await expect(page.locator('#quick-search-modal')).not.toBeVisible();
    const remoteCard = page.locator('#standalone-remote-table').locator('xpath=ancestor::div[contains(@class, "demo-card")]');
    await expect(remoteCard).toHaveClass(/focused-example/);
    await expect(remoteCard.locator('[data-component-tab="api"]')).toHaveAttribute('aria-selected', 'true');
    await expect(remoteCard.locator('.component-api-pane .inline-docs-title').first()).toHaveText('Rows & Data Model API');
    await expect(page.locator('body')).toHaveAttribute('data-product', 'table');
    await expect(page.locator('#app-sidebar [data-scroll-target="standalone-remote-table"]')).toHaveClass(/active/);

    // Quick search finds Transport middleware API symbols and opens Transport card on API Docs tab
    await page.locator('#btn-quick-search').click();
    await expect(page.locator('#quick-search-modal')).toBeVisible();
    await page.locator('#quick-search-input').fill('withDedupe');
    await expect(page.locator('#quick-search-list .qs-item').first()).toContainText('withDedupe');
    await page.locator('#quick-search-input').press('Enter');

    await expect(page.locator('#quick-search-modal')).not.toBeVisible();
    const dedupeCard = page.locator('#standalone-transport-dedupe').locator('xpath=ancestor::div[contains(@class, "demo-card")]');
    await expect(dedupeCard.locator('.component-api-pane .inline-docs-title').first()).toHaveText('Middleware & Traffic Control');
    await expect(page.locator('body')).toHaveAttribute('data-product', 'transport');
    await expect(page.locator('#install-pill-cmd')).toHaveText('npm i @pallattu/transport');

    // Quick search finds withCache API symbol and jumps directly to Transport Cache API Docs tab
    await page.locator('#btn-quick-search').click();
    await expect(page.locator('#quick-search-modal')).toBeVisible();
    await page.locator('#quick-search-input').fill('withCache');
    await expect(page.locator('#quick-search-list .qs-item').first()).toContainText('withCache');
    await page.locator('#quick-search-input').press('Enter');
    const cacheCard = page.locator('#standalone-transport-cache').locator('xpath=ancestor::div[contains(@class, "demo-card")]');
    await expect(cacheCard.locator('.component-api-pane .inline-docs-title').first()).toHaveText('Response Caching & SWR');

    // Quick search finds Ingest symbols and opens Ingest Wizard API Docs tab
    await page.locator('#btn-quick-search').click();
    await expect(page.locator('#quick-search-modal')).toBeVisible();
    await page.locator('#quick-search-input').fill('serializeMappingPreset');
    await expect(page.locator('#quick-search-list .qs-item').first()).toContainText('Column Mapping');
    await page.locator('#quick-search-input').press('Enter');
    const ingestCard = page.locator('#standalone-ingest-wizard').locator('xpath=ancestor::div[contains(@class, "demo-card")]');
    await expect(ingestCard.locator('.component-api-pane .inline-docs-title').nth(1)).toHaveText(
      'Column Mapping, Coercion & Validation'
    );
    await expect(page.locator('body')).toHaveAttribute('data-product', 'ingest');
    await expect(page.locator('#install-pill-cmd')).toHaveText('npm i @pallattu/ingest');

    // Quick search finds Export symbols and opens Export Adapter API Docs tab
    await page.locator('#btn-quick-search').click();
    await expect(page.locator('#quick-search-modal')).toBeVisible();
    await page.locator('#quick-search-input').fill('onServerExport');
    await expect(page.locator('#quick-search-list .qs-item').first()).toContainText(
      'Deck Adapter & Export UI'
    );
    await page.locator('#quick-search-input').press('Enter');
    const exportDeckCard = page.locator('#standalone-export-deck-adapter');
    await expect(exportDeckCard.locator('.component-api-pane .inline-docs-title').first()).toHaveText('Deck Adapter & Export UI');
    await expect(page.locator('body')).toHaveAttribute('data-product', 'export');
    await expect(page.locator('#install-pill-cmd')).toHaveText('npm i @pallattu/export');

    // Quick search finds Java / JVM Companion docs and switches Gradle Kotlin DSL tab
    await page.locator('#btn-quick-search').click();
    await expect(page.locator('#quick-search-modal')).toBeVisible();
    await page.locator('#quick-search-input').fill('ExportTemplateRenderer');
    await expect(page.locator('#quick-search-list .qs-item').first()).toContainText(
      'Java / JVM Companion'
    );
    await page.locator('#quick-search-input').press('Enter');
    await expect(page.locator('#docs-content-root h2')).toHaveText(
      'Java / JVM Companion (pallattu-export-java)'
    );
    await expect(page.locator('body')).toHaveAttribute('data-product', 'export');
    await expect(page.locator('#app-sidebar [data-doc="export-java-api"]')).toHaveClass(/active/);
    await page.locator('.docs-code-tab', { hasText: 'Gradle (Kotlin DSL)' }).click();
    await expect(page.locator('#docs-content-root .docs-code-block pre').first()).toContainText(
      'dev.pallattu:pallattu-pdf'
    );

    // Quick search finds per-product framework adapter docs by clean and legacy names
    await page.locator('#btn-quick-search').click();
    await expect(page.locator('#quick-search-modal')).toBeVisible();
    await page.locator('#quick-search-input').fill('PallattuIngestComponent');
    await expect(page.locator('#quick-search-list .qs-item').first()).toContainText('Ingest in Angular');
    await page.locator('#quick-search-input').fill('IngestComponent');
    await expect(page.locator('#quick-search-list .qs-item').first()).toContainText('Ingest in Angular');
    await page.locator('#quick-search-input').press('Enter');
    await expect(page.locator('#docs-content-root h2')).toHaveText('Ingest in Angular');
    await expect(page.locator('#app-sidebar [data-doc="ingest-angular"]')).toHaveClass(/active/);

    // DOC04: Quick Search input exposes combobox semantics, scrolls active result into view, and restores focus on Escape
    await page.locator('#btn-quick-search').click();
    const qsInput = page.locator('#quick-search-input');
    await expect(qsInput).toHaveAttribute('role', 'combobox');
    await expect(qsInput).toHaveAttribute('aria-label', 'Search docs, API options, or demos');
    await expect(qsInput).toHaveAttribute('aria-controls', 'quick-search-list');
    await qsInput.fill('Table');
    // DOC06: Match count and Show all button expose results beyond 12
    await expect(page.locator('#quick-search-list .qs-meta')).toContainText('Showing 12 of ');
    const showAllBtn = page.locator('#quick-search-list .qs-show-all');
    await expect(showAllBtn).toBeVisible();
    await showAllBtn.click();
    expect(await page.locator('#quick-search-list .qs-item').count()).toBeGreaterThan(12);
    await expect(qsInput).toBeFocused();
    await qsInput.fill('Table');
    for (let i = 0; i < 10; i++) {
      await qsInput.press('ArrowDown');
    }
    await expect(qsInput).toHaveAttribute('aria-activedescendant', 'qs-option-10');
    const scrolledIntoView = await page.evaluate(() => {
      const list = document.getElementById('quick-search-list');
      const active = document.getElementById('qs-option-10');
      if (!list || !active) return false;
      const listRect = list.getBoundingClientRect();
      const activeRect = active.getBoundingClientRect();
      return activeRect.bottom <= listRect.bottom + 2 && activeRect.top >= listRect.top - 2;
    });
    expect(scrolledIntoView).toBe(true);
    await qsInput.press('Escape');
    await expect(page.locator('#quick-search-modal')).toBeHidden();
    await expect(page.locator('#btn-quick-search')).toBeFocused();

    // DOC05: Choosing remoteRowSource via keyboard focuses and highlights the landed section
    await page.locator('#btn-quick-search').click();
    await qsInput.fill('remoteRowSource');
    await qsInput.press('Enter');
    await expect(page.locator('#quick-search-modal')).toBeHidden();
    await expect(page.locator('#btn-quick-search')).not.toBeFocused();
    await expect(page.locator('.component-api-pane [tabindex="-1"]:focus, #docs-content-root [tabindex="-1"]:focus').first()).toBeVisible();

    // DOC09: Clipboard write failure reports 'Copy failed' instead of 'Copied!'
    await page.evaluate(() => {
      Object.defineProperty(navigator, 'clipboard', {
        configurable: true,
        value: {
          writeText: () => Promise.reject(new Error('Permission denied')),
        },
      });
    });
    await page.locator('#btn-copy-install').click();
    await expect(page.locator('#copy-install-status')).toHaveText('Copy failed');
    await expect(page.locator('#copy-install-status')).toHaveAttribute('data-copy-status', 'error');
  });

  test('product sidebars show flat Table, Charts, and Studio API links directly and switch TS/React tabs', async ({
    page,
  }) => {
    await page.goto(DEV_BASE);
    await page.waitForSelector('.pd-root');

    // No collapsible parent group toggles anywhere in the sidebar
    await expect(page.locator('.sidebar-group-toggle')).toHaveCount(0);

    // Deck homepage renders only unified Deck sidebar (Accessibility + Templates + Frameworks), no duplicate Documentation list
    await expect(page.locator('[data-hero-product="studio"]')).toBeVisible();
    await expect(page.locator('[data-hero-product="table"]')).toBeHidden();
    await expect(page.locator('header.site-header #btn-copy-install')).toHaveCount(0);
    await expect(page.locator('main.main-content .sh-hero-card #btn-copy-install')).toBeVisible();
    await expect(page.locator('#install-pill-cmd')).toHaveText('npm i @pallattu/deck');
    await expect(page.locator('.sidebar-product-panel[data-sidebar-product="studio"]')).toBeVisible();
    await expect(page.locator('.sidebar-product-panel[data-sidebar-product="table"]')).toBeHidden();
    await expect(page.locator('.sidebar-product-panel[data-sidebar-product="studio"] [data-doc$="-api"]')).toHaveCount(0);
    await expect(page.locator('#app-sidebar [data-doc="studio-accessibility"]')).toBeVisible();
    await expect(page.locator('#app-sidebar [data-doc="studio-react"]')).toBeVisible();
    await expect(page.locator('#app-sidebar [data-doc="studio-vue"]')).toBeVisible();
    await expect(page.locator('#app-sidebar [data-doc="studio-angular"]')).toBeVisible();
    await expect(page.locator('#app-sidebar [data-doc="studio-web-component"]')).toBeVisible();

    // Studio embeds Overview | Demos | API Docs | Accessibility tabs right above the canvas
    await page.locator('#tab-studio [data-component-tab="overview"]').click();
    await expect(page.locator('#tab-studio .inline-fw-quickstart pre')).toContainText('new Deck');
    await page.locator('#tab-studio .component-overview-pane [data-fw-target="react"]').click();
    await expect(page.locator('#tab-studio .inline-fw-quickstart pre')).toContainText('<Deck');
    await page.locator('#tab-studio .component-overview-pane [data-fw-target="typescript"]').click();
    await page.locator('#tab-studio [data-component-tab="accessibility"]').click();
    await expect(page.locator('#tab-studio .component-a11y-pane')).toBeVisible();
    await page.locator('#tab-studio [data-component-tab="demos"]').click();
    await expect(page.locator('#deck-mount .pd-root')).toBeVisible();

    await page.locator('#app-sidebar [data-doc="studio-web-component"]').click();
    await expect(page.locator('#docs-content-root h2')).toHaveText('Studio Web Component (<pallattu-deck>)');
    await expect(page.locator('#docs-content-root .docs-table tbody tr')).toHaveCount(3);

    // Switch to Table in top nav -> dedicated Table homepage, Accessibility guide, Frameworks, and inline component tabs
    await selectProduct(page, 'table');
    await expect(page.locator('[data-hero-product="table"]')).toBeVisible();
    await expect(page.locator('[data-hero-product="studio"]')).toBeHidden();
    await expect(page.locator('#install-pill-cmd')).toHaveText('npm i @pallattu/table');
    await expect(page.locator('header.site-header #btn-copy-install')).toHaveCount(0);
    await expect(page.locator('[data-hero-product="table"] .hero-copy #btn-copy-install')).toBeVisible();
    await expect(page.locator('.sidebar-product-panel[data-sidebar-product="table"]')).toBeVisible();
    await expect(page.locator('.sidebar-product-panel[data-sidebar-product="studio"]')).toBeHidden();
    await expect(page.locator('.sidebar-product-panel[data-sidebar-product="table"] [data-doc$="-api"]')).toHaveCount(0);
    await expect(page.locator('#app-sidebar [data-doc="table-accessibility"]')).toBeVisible();
    await expect(page.locator('#app-sidebar [data-doc="table-react"]')).toBeVisible();
    await expect(page.locator('#app-sidebar [data-doc="table-vue"]')).toBeVisible();
    await expect(page.locator('#app-sidebar [data-doc="table-angular"]')).toBeVisible();
    await expect(page.locator('#app-sidebar [data-doc="table-web-component"]')).toBeVisible();

    await page.locator('#app-sidebar [data-doc="table-accessibility"]').click();
    await expect(page.locator('#docs-content-root h2')).toHaveText('Table Accessibility (WCAG 2.2 AA)');

    await page.locator('#app-sidebar [data-doc="table-vue"]').click();
    await expect(page.locator('#docs-content-root h2')).toHaveText('Table in Vue 3');
    await expect(page.locator('#docs-content-root .docs-code-block pre').nth(1)).toContainText('@pallattu/vue/table');
    await expect(page.locator('#docs-content-root .docs-table tbody tr')).toHaveCount(3);

    // Open Table API Overview via Top Docs menu -> opens standalone-table inline API Docs tab with framework switcher
    await page.locator('#btn-docs-menu').click();
    await page.locator('#docs-dropdown-menu [data-top-doc="table-api"]').click();
    const firstTableCard = page.locator('#standalone-table').locator('xpath=ancestor::div[contains(@class, "demo-card")]');
    await expect(firstTableCard.locator('[data-component-tab="api"]')).toHaveAttribute('aria-selected', 'true');
    await expect(firstTableCard.locator('.component-api-pane .inline-docs-title').first()).toHaveText('Table API (@pallattu/table)');
    await firstTableCard.locator('.component-api-pane [data-fw-target="react"]').click();
    await expect(firstTableCard.locator('.inline-fw-import')).toContainText('@pallattu/react/table');
    await firstTableCard.locator('.component-api-pane [data-fw-target="typescript"]').click();

    // Switch to Charts in top nav -> dedicated Charts homepage, Accessibility + Modular Imports, zero duplicate API section
    await selectProduct(page, 'charts');
    await expect(page.locator('[data-hero-product="charts"]')).toBeVisible();
    await expect(page.locator('#install-pill-cmd')).toHaveText('npm i @pallattu/charts');
    await expect(page.locator('.sidebar-product-panel[data-sidebar-product="charts"] [data-doc$="-api"]')).toHaveCount(1);
    await expect(page.locator('#app-sidebar [data-doc="charts-accessibility"]')).toBeVisible();
    await expect(page.locator('#app-sidebar [data-doc="charts-modular-api"]')).toBeVisible();
    await expect(page.locator('#app-sidebar [data-doc="charts-react"]')).toBeVisible();
    await expect(page.locator('#app-sidebar [data-doc="charts-vue"]')).toBeVisible();
    await expect(page.locator('#app-sidebar [data-doc="charts-angular"]')).toBeVisible();
    await expect(page.locator('#app-sidebar [data-doc="charts-web-component"]')).toBeVisible();
    await page.locator('#app-sidebar [data-doc="charts-modular-api"]').click();
    await expect(page.locator('#docs-content-root h2')).toHaveText('Modular Imports & Subpaths');
    await expect(page.locator('#docs-content-root .docs-code-block pre').first()).toContainText('@pallattu/charts/pie');
    await expect(page.locator('#docs-content-root .docs-table').first().locator('tbody tr')).toHaveCount(23);
    await page.locator('#app-sidebar [data-doc="charts-angular"]').click();
    await expect(page.locator('#docs-content-root h2')).toHaveText('Charts in Angular');
    await expect(page.locator('#docs-content-root .docs-code-block pre').nth(1)).toContainText('@pallattu/angular/charts');

    // Deep link directly into Studio Modeling & Widgets subpage auto-switches to Studio API Docs tab
    await page.goto(`${DEV_BASE}#docs/studio-modeling-widgets-api`);
    await expect(page.locator('body')).toHaveAttribute('data-product', 'studio');
    await expect(page.locator('#install-pill-cmd')).toHaveText('npm i @pallattu/deck');
    await expect(page.locator('#tab-studio [data-component-tab="api"]')).toHaveAttribute('aria-selected', 'true');
    await expect(page.locator('#tab-studio .component-api-pane')).toContainText(
      'Semantic Modeling, Async Sources & Custom Widgets'
    );
    // DOC07: Switching Studio away from API clears #docs/studio-* hash
    await page.locator('#tab-studio [data-component-tab="demos"]').click();
    expect(page.url()).toContain('#studio');
    expect(page.url()).not.toContain('#docs/studio-');
    // DOC08: Back/Forward navigates between deliberate product visits
    await selectProduct(page, 'table');
    expect(page.url()).toContain('#table');
    await selectProduct(page, 'charts');
    expect(page.url()).toContain('#charts');
    await page.goBack();
    await expect(page.locator('body')).toHaveAttribute('data-product', 'table');
    await page.goForward();
    await expect(page.locator('body')).toHaveAttribute('data-product', 'charts');

    // Switch to Transport in top Products dropdown -> Transport hero, flat examples + inline API tabs, and @pallattu/transport pill
    await selectProduct(page, 'transport');
    await expect(page.locator('[data-hero-product="transport"]')).toBeVisible();
    await expect(page.locator('#products-menu-label')).toHaveText('Transport');
    await expect(page.locator('#install-pill-cmd')).toHaveText('npm i @pallattu/transport');
    await expect(page.locator('#app-sidebar [data-scroll-target="standalone-transport-cache"]')).toBeVisible();
    await expect(page.locator('#app-sidebar [data-scroll-target="standalone-transport-dedupe"]')).toBeVisible();
    await expect(page.locator('#app-sidebar [data-scroll-target="standalone-transport-retry"]')).toBeVisible();
    await expect(page.locator('#app-sidebar [data-scroll-target="standalone-transport-stream"]')).toBeVisible();
    await expect(page.locator('.sidebar-product-panel[data-sidebar-product="transport"] [data-doc$="-api"]')).toHaveCount(0);

    await page.locator('#btn-transport-dedupe').click();
    await expect(page.locator('#transport-dedupe-summary')).toContainText('6 caller requests -> 3 upstream fetches');

    await page.locator('#btn-transport-cache').click();
    await expect(page.locator('#transport-cache-summary')).toContainText('Cache: 3 hits (2 fresh, 1 SWR), 1 invalidated');

    // Focusing a single Transport example from sidebar hides sibling cards and restores via Back button
    await page.locator('[data-scroll-target="standalone-transport-cache"]').click();
    expect(page.url()).toContain('#example/standalone-transport-cache');
    await expect(page.locator('#standalone-transport-cache')).toBeVisible();
    await expect(page.locator('#standalone-transport-dedupe')).toBeHidden();
    const cacheCodeToggle = page.locator('[data-code-toggle="standalone-transport-cache"]');
    await cacheCodeToggle.click();
    await expect(cacheCodeToggle).toHaveAttribute('aria-expanded', 'true');
    await page.locator('#btn-back-to-gallery').click();
    await expect(page.locator('#standalone-transport-dedupe')).toBeVisible();

    // Open Transport API directly from top Docs dropdown -> opens Transport Cache API Docs tab
    await page.locator('#btn-docs-menu').click();
    await page.locator('#docs-dropdown-menu [data-top-doc="transport-api"]').click();
    const cacheCard2 = page.locator('#standalone-transport-cache').locator('xpath=ancestor::div[contains(@class, "demo-card")]');
    await expect(cacheCard2.locator('[data-component-tab="api"]')).toHaveAttribute('aria-selected', 'true');
    await expect(cacheCard2.locator('.component-api-pane')).toContainText('Transport API (@pallattu/transport)');
    await expect(page.locator('body')).toHaveAttribute('data-product', 'transport');
    await expect(page.locator('#install-pill-cmd')).toHaveText('npm i @pallattu/transport');

    // Switch to Ingest in top Products dropdown -> Ingest hero, Accessibility + Frameworks, no duplicate Documentation
    await selectProduct(page, 'ingest');
    await expect(page.locator('[data-hero-product="ingest"]')).toBeVisible();
    await expect(page.locator('#products-menu-label')).toHaveText('Ingest');
    await expect(page.locator('#install-pill-cmd')).toHaveText('npm i @pallattu/ingest');
    await expect(page.locator('.sidebar-product-panel[data-sidebar-product="ingest"] [data-doc$="-api"]')).toHaveCount(0);
    await expect(page.locator('#app-sidebar [data-doc="ingest-accessibility"]')).toBeVisible();
    await expect(page.locator('#app-sidebar [data-doc="ingest-react"]')).toBeVisible();
    await expect(page.locator('#app-sidebar [data-doc="ingest-vue"]')).toBeVisible();
    await expect(page.locator('#app-sidebar [data-doc="ingest-angular"]')).toBeVisible();
    await expect(page.locator('#app-sidebar [data-doc="ingest-web-component"]')).toBeVisible();

    await page.locator('#app-sidebar [data-doc="ingest-react"]').click();
    await expect(page.locator('#docs-content-root h2')).toHaveText('Ingest in React');
    await expect(page.locator('#docs-content-root .docs-code-block pre').nth(1)).toContainText('@pallattu/react/ingest');

    // Open Ingest API directly from top Docs dropdown -> opens Ingest Wizard API Docs tab
    await page.locator('#btn-docs-menu').click();
    await page.locator('#docs-dropdown-menu [data-top-doc="ingest-api"]').click();
    const ingestCard2 = page.locator('#standalone-ingest-wizard').locator('xpath=ancestor::div[contains(@class, "demo-card")]');
    await expect(ingestCard2.locator('.component-api-pane .inline-docs-title').first()).toHaveText('Ingest API (@pallattu/ingest)');
    await expect(page.locator('body')).toHaveAttribute('data-product', 'ingest');
  });

  test('every demo card exposes an inline </> Code toggle with TypeScript and React tabs', async ({
    page,
  }) => {
    await page.goto(DEV_BASE);
    await page.waitForSelector('.pd-root');

    // Studio code toggle
    await page.locator('[data-code-toggle="deck-mount"]').click();
    await expect(page.locator('#studio-code-panel')).toBeVisible();
    await expect(page.locator('#studio-code-panel pre')).toContainText('new Deck');
    await page.locator('#studio-code-panel .card-code-tab', { hasText: 'React' }).click();
    await expect(page.locator('#studio-code-panel pre')).toContainText('<Deck');

    // Charts tab: Waterfall card code toggle
    await selectProduct(page, 'charts');
    const wfToggle = page.locator('[data-code-toggle="standalone-waterfall"]');
    await wfToggle.click();
    await expect(wfToggle).toHaveAttribute('aria-expanded', 'true');

    // Table tab: new Data Grid examples mount and expose </> Code toggles
    await selectProduct(page, 'table');
    await expect(page.locator('#standalone-grouped-table .pt-table-root')).toBeVisible();
    await expect(page.locator('#standalone-stream-table .pt-table-root')).toBeVisible();
    await expect(page.locator('#standalone-remote-table .pt-table-root')).toBeVisible();
    await expect(page.locator('#standalone-custom-table .pt-table-root')).toBeVisible();
    const remoteCodeToggle = page.locator('[data-code-toggle="standalone-remote-table"]');
    await remoteCodeToggle.click();
    await expect(remoteCodeToggle).toHaveAttribute('aria-expanded', 'true');

    // Clicking a sidebar example opens a dedicated single-example page without scrolling
    await page.locator('[data-scroll-target="standalone-remote-table"]').click();
    expect(page.url()).toContain('#example/standalone-remote-table');
    await expect(page.locator('.hero')).toBeHidden();
    await expect(page.locator('#btn-back-to-gallery')).toBeVisible();
    await expect(page.locator('#standalone-remote-table')).toBeVisible();
    await expect(page.locator('#standalone-tree-table')).toBeHidden();

    // Returning to gallery restores all Data Grid cards
    await page.locator('#btn-back-to-gallery').click();
    await expect(page.locator('#standalone-tree-table')).toBeVisible();

    // Layout tab: Layout card code toggle
    await selectProduct(page, 'layout');
    const layoutToggle = page.locator('[data-code-toggle="standalone-layout"]');
    await layoutToggle.click();
    await expect(layoutToggle).toHaveAttribute('aria-expanded', 'true');
  });

  test('new gallery coverage demos (returns report, custom widget, remote sort/filter, chart-grid sync, bubble/normalized, matrix links) work end-to-end', async ({
    page,
  }) => {
    const errors: string[] = [];
    page.on('pageerror', (err) => errors.push(err.message));

    await page.goto(DEV_BASE);
    await page.waitForSelector('.pd-root');

    // 1. Returns Report Studio example opens as a dedicated subpage (hero hidden, header shown, hash synced)
    await page.locator('[data-template-jump="returns-finished"]').click();
    expect(page.url()).toContain('#studio/returns-finished');
    await expect(page.locator('.hero')).toBeHidden();
    await expect(page.locator('#studio-page-header')).toBeVisible();
    await expect(page.locator('#studio-page-title')).toHaveText('Order Returns & Joins');
    await expect(page.locator('#returns-guide-banner')).toBeVisible();
    await expect(page.locator('#deck-mount')).toContainText('Monthly Distinct-Order Return Rate');
    await expect(page.locator('#deck-mount svg')).toContainText('March spike');
    await page.locator('#btn-returns-reopen').click();
    await expect(page.locator('#deck-mount svg')).toContainText('March spike');
    await page.locator('#btn-returns-load-blank').click();
    await expect(page.locator('#returns-guide-title')).toContainText('Blank Starting Point');

    // Back to Home button restores the landing hero
    await page.locator('#btn-studio-back-home').click();
    await expect(page.locator('.hero')).toBeVisible();
    await expect(page.locator('#studio-page-header')).toBeHidden();
    await page.locator('[data-template-jump="returns-finished"]').click();

    // 2. Studio custom widget & invalid options error isolation
    await page.locator('#btn-add-custom-widget').click();
    await expect(page.locator('#deck-mount .demo-status-banner-widget')).toBeVisible();
    await page.locator('#btn-add-invalid-widget').click();
    await expect(page.locator('#deck-mount')).toContainText('options.message must be a non-empty string');

    // 3. Charts: Explorer linked table sync + direct flat list of all 23 charts + Bubble/Normalized/Bar/Area/Pie/KPI
    await selectProduct(page, 'charts');
    await expect(page.locator('[data-charts-list="true"]')).toBeVisible();
    await expect(page.locator('#btn-charts-menu-toggle')).toHaveCount(0);
    await expect(page.locator('[data-charts-list="true"] [data-tab-jump="charts"]')).toHaveCount(32);
    await expect(page.locator('#standalone-explorer-table .pt-table-root')).toBeVisible();
    await expect(page.locator('#standalone-horizontal-stacked svg')).toBeVisible();
    await expect(page.locator('#standalone-diverging-bar svg')).toBeVisible();
    await expect(page.locator('#standalone-gauge svg')).toBeVisible();
    await expect(page.locator('#standalone-radar svg')).toBeVisible();
    await expect(page.locator('#standalone-dumbbell svg[role="img"]')).toBeVisible();
    await expect(page.locator('#standalone-calendar-heatmap svg')).toBeVisible();
    await expect(page.locator('#standalone-candlestick svg[role="img"]')).toBeVisible();
    await expect(page.locator('#standalone-sunburst svg')).toBeVisible();
    await expect(page.locator('#standalone-gantt svg')).toBeVisible();
    await expect(page.locator('#standalone-bubble svg')).toBeVisible();
    await expect(page.locator('#standalone-normalized svg')).toBeVisible();
    await expect(page.locator('#standalone-bar svg')).toBeVisible();
    await expect(page.locator('#standalone-area svg')).toBeVisible();
    await expect(page.locator('#standalone-pie svg')).toBeVisible();
    await expect(page.locator('#standalone-kpi')).toContainText('$2,480,000');
    await page.locator('[data-code-toggle="standalone-bubble"]').click();
    await page.locator('#standalone-bubble').locator('..').locator('.card-code-tab', { hasText: 'React' }).click();
    await expect(page.locator('#standalone-bubble').locator('..').locator('.card-code-panel pre')).toContainText(
      '@pallattu/react/charts'
    );

    // 4. Table: 100K remote row model honors global sort and shows request payload
    await selectProduct(page, 'table');
    await expect(page.locator('[data-hero-product="table"]')).toBeVisible();
    await page.locator('[data-scroll-target="standalone-remote-table"]').click();
    await expect(page.locator('#remote-request-preview')).toContainText('100,000 total matches');
    await page.locator('#standalone-remote-table [role="columnheader"]', { hasText: 'Amount' }).click();
    await expect(page.locator('#remote-request-preview')).toContainText('"key":"amount"');

    // Return to gallery and verify Editing Lifecycle custom cellRenderer + Save/Restore View
    await page.locator('#btn-back-to-gallery').click();
    await expect(page.locator('#standalone-custom-table')).toContainText('Healthy');
    await page.locator('#btn-custom-save-view').click();
    await expect(page.locator('#custom-edit-status')).toContainText('Saved view state');
    await page.locator('#btn-custom-restore-view').click();
    await expect(page.locator('#custom-edit-status')).toContainText('Restored saved');

    // 5. Capability Matrix links directly to live demos and API pages
    await page.locator('[data-doc="matrix"]').click();
    await expect(page.locator('#docs-content-root a[href="#example/standalone-bubble"]')).toBeVisible();
    await page.locator('#docs-content-root a[href="#example/standalone-bubble"]').click();
    expect(page.url()).toContain('#example/standalone-bubble');
    await expect(page.locator('#standalone-bubble')).toBeVisible();

    // 6. Schedule product showcase & <pallattu-schedule> render cleanly
    await selectProduct(page, 'schedule');
    await expect(page.locator('[data-hero-product="schedule"]')).toBeVisible();
    await expect(page.locator('#install-pill-cmd')).toHaveText('npm i @pallattu/schedule');
    await expect(page.locator('#standalone-schedule-view .ps-root')).toBeVisible();
    await expect(page.locator('#standalone-schedule-wc .ps-root')).toBeVisible();

    // 7. Quick Search jumps to Schedule inline API Docs tab
    await page.locator('#btn-quick-search').click();
    await page.locator('#quick-search-input').fill('computeCriticalPath');
    await page.locator('#quick-search-input').press('Enter');
    const scheduleCard = page.locator('#standalone-schedule-view').locator('xpath=ancestor::div[contains(@class, "demo-card")]');
    await expect(scheduleCard.locator('.component-api-pane .inline-docs-title').first()).toHaveText('Schedule API (@pallattu/schedule)');

    // 8. Flow product showcase & <pallattu-flow> render cleanly
    await selectProduct(page, 'flow');
    await expect(page.locator('[data-hero-product="flow"]')).toBeVisible();
    await expect(page.locator('#install-pill-cmd')).toHaveText('npm i @pallattu/flow');
    await expect(page.locator('#standalone-flow-canvas .pf-root')).toBeVisible();
    await expect(page.locator('#standalone-flow-wc .pf-root')).toBeVisible();

    // 9. Quick Search jumps to Flow inline API Docs tab, and Visual Flow Editor switches frameworks cleanly
    await page.locator('#btn-quick-search').click();
    await page.locator('#quick-search-input').fill('autoLayoutFlowGraph');
    await page.locator('#quick-search-input').press('Enter');
    const flowCard = page.locator('#standalone-flow-canvas').locator('xpath=ancestor::div[contains(@class, "demo-card")]');
    await expect(flowCard.locator('.component-api-pane .inline-docs-title').first()).toHaveText('Flow API (@pallattu/flow)');

    await page.locator('[data-sidebar-product="flow"] [data-scroll-target="standalone-flow-editor"]').click();
    expect(page.url()).toContain('#example/standalone-flow-editor');
    const flowEditorCard = page.locator('#standalone-flow-editor').locator('xpath=ancestor::div[contains(@class, "demo-card")]');
    await flowEditorCard.locator('[data-component-tab="api"]').click();
    await expect(flowEditorCard.locator('.component-api-pane')).toContainText('FlowEditor');
    await flowEditorCard.locator('.component-api-pane [data-fw-target="web-component"]').click();
    await expect(flowEditorCard.locator('.inline-fw-import')).toContainText('registerFlowEditorElement');
    await flowEditorCard.locator('.component-api-pane [data-fw-target="typescript"]').click();

    // 10. Query product showcase & <pallattu-query> render cleanly
    await selectProduct(page, 'query');
    await expect(page.locator('[data-hero-product="query"]')).toBeVisible();
    await expect(page.locator('#install-pill-cmd')).toHaveText('npm i @pallattu/query');
    await expect(page.locator('#standalone-query-builder .pq-root')).toBeVisible();
    await expect(page.locator('#standalone-query-wc .pq-root')).toBeVisible();

    // 11. Quick Search jumps to Query inline API Docs tab
    await page.locator('#btn-quick-search').click();
    await page.locator('#quick-search-input').fill('compileToSql');
    await page.locator('#quick-search-input').press('Enter');
    const queryCard = page.locator('#standalone-query-builder').locator('xpath=ancestor::div[contains(@class, "demo-card")]');
    await expect(queryCard.locator('.component-api-pane .inline-docs-title').first()).toHaveText('Query API (@pallattu/query)');

    // 12. Diff product showcase & <pallattu-diff> render cleanly
    await selectProduct(page, 'diff');
    await expect(page.locator('[data-hero-product="diff"]')).toBeVisible();
    await expect(page.locator('#install-pill-cmd')).toHaveText('npm i @pallattu/diff');
    await expect(page.locator('#standalone-diff-viewer .pdiff-root')).toBeVisible();
    await expect(page.locator('#standalone-diff-wc .pdiff-root')).toBeVisible();

    // 13. Quick Search jumps to Diff inline API Docs tab
    await page.locator('#btn-quick-search').click();
    await page.locator('#quick-search-input').fill('applyTableDiffDecisions');
    await page.locator('#quick-search-input').press('Enter');
    const diffCard = page.locator('#standalone-diff-viewer').locator('xpath=ancestor::div[contains(@class, "demo-card")]');
    await expect(diffCard.locator('.component-api-pane .inline-docs-title').first()).toHaveText('Diff API (@pallattu/diff)');

    // 14. Forms product showcase & <pallattu-form> render cleanly
    await selectProduct(page, 'forms');
    await expect(page.locator('[data-hero-product="forms"]')).toBeVisible();
    await expect(page.locator('#install-pill-cmd')).toHaveText('npm i @pallattu/forms');
    await expect(page.locator('#standalone-forms-wizard .pfm-root')).toBeVisible();
    await expect(page.locator('#standalone-forms-wc .pfm-root')).toBeVisible();

    // 15. Quick Search jumps to Forms inline API Docs tab
    await page.locator('#btn-quick-search').click();
    await page.locator('#quick-search-input').fill('serializeFormDraft');
    await page.locator('#quick-search-input').press('Enter');
    const formsCard = page.locator('#standalone-forms-wizard').locator('xpath=ancestor::div[contains(@class, "demo-card")]');
    await expect(formsCard.locator('.component-api-pane .inline-docs-title').first()).toHaveText('Forms API (@pallattu/forms)');

    // 16. UI Kit product showcase & all 4 demos render cleanly
    await selectProduct(page, 'ui');
    await expect(page.locator('[data-hero-product="ui"]')).toBeVisible();
    await expect(page.locator('#install-pill-cmd')).toHaveText('npm i @pallattu/ui');
    await expect(page.locator('#standalone-ui-stat-strip .pui-stat-strip')).toBeVisible();
    await expect(page.locator('#ui-tabs-mount .pui-tabs')).toBeVisible();
    await expect(page.locator('#ui-accordion-mount .pui-accordion')).toBeVisible();
    await expect(page.locator('#ui-stepper-mount .pui-stepper')).toBeVisible();
    await expect(page.locator('#ui-dialog-modal-mount [data-pui-dialog-trigger]')).toBeVisible();
    await expect(page.locator('#ui-menu-mount [data-pui-menu-trigger]')).toBeVisible();
    await expect(page.locator('#standalone-ui-toast #ui-toast-success')).toBeVisible();
    await expect(page.locator('#ui-kanban-mount .pui-kanban')).toBeVisible();
    await expect(page.locator('#ui-calendar-mount .pui-calendar')).toBeVisible();
    await expect(page.locator('#ui-timeline-mount .pui-timeline')).toBeVisible();
    await expect(page.locator('#ui-command-mount [data-pui-command-trigger]')).toBeVisible();
    await expect(page.locator('#ui-split-mount .pui-split')).toBeVisible();
    await expect(page.locator('#ui-date-picker-mount .pui-dp')).toBeVisible();
    await expect(page.locator('#ui-combobox-mount .pui-cb')).toBeVisible();
    await expect(page.locator('#ui-tree-mount .pui-tree')).toBeVisible();
    await expect(page.locator('#standalone-ui-progress .pui-progress').first()).toBeVisible();
    await expect(page.locator('#ui-switch-mount .pui-switch')).toBeVisible();
    await expect(page.locator('#ui-popover-mount [data-pui-popover-trigger]')).toBeVisible();
    await expect(page.locator('#ui-segmented-mount .pui-segmented')).toBeVisible();
    await expect(page.locator('#ui-pagination-mount .pui-pagination')).toBeVisible();
    await expect(page.locator('#ui-slider-single-mount .pui-slider')).toBeVisible();
    await expect(page.locator('#ui-upload-mount .pui-upload')).toBeVisible();
    await expect(page.locator('#ui-shell-mount .pui-shell')).toBeVisible();
    await expect(page.locator('#ui-banner-mount .pui-banner')).toBeVisible();
    await expect(page.locator('#ui-carousel-mount .pui-carousel')).toBeVisible();
    await expect(page.locator('#ui-toolbar-mount .pui-toolbar')).toBeVisible();
    await expect(page.locator('#ui-ctx-mount .pui-ctx-card')).toBeVisible();
    await expect(page.locator('#ui-rating-interactive-mount .pui-rating')).toBeVisible();
    await expect(page.locator('#ui-otp-mount .pui-otp-form')).toBeVisible();
    await expect(page.locator('#ui-color-mount .pui-color')).toBeVisible();
    await expect(page.locator('#ui-transfer-mount .pui-transfer')).toBeVisible();

    // 17. UI Kit flat Framework sidebar links work cleanly
    await page.locator('[data-sidebar-product="ui"] [data-doc="ui-react"]').click();
    await expect(page.locator('#docs-content-root h2')).toHaveText('UI Kit in React');
    await page.locator('[data-sidebar-product="ui"] [data-doc="ui-web-component"]').click();
    await expect(page.locator('#docs-content-root h2')).toHaveText('UI Kit Web Component (<pallattu-tabs>)');

    // 18. Quick Search jumps to unified UI Kit component pages with API Docs active
    await page.locator('#btn-quick-search').click();
    await page.locator('#quick-search-input').fill('UI Date Picker, Combobox & Tree');
    await page.locator('#quick-search-input').press('Enter');
    const dpCard = page.locator('#standalone-ui-date-picker').locator('xpath=ancestor::div[contains(@class, "demo-card")]');
    await expect(dpCard).toHaveClass(/focused-example/);
    await expect(dpCard.locator('[data-component-tab="api"]')).toHaveAttribute('aria-selected', 'true');
    await expect(dpCard.locator('.component-api-pane .inline-docs-title')).toHaveText('UI Date Picker, Combobox & Tree (@pallattu/ui/date-picker, /combobox, /tree)');
    await expect(dpCard.locator('.component-api-pane .docs-table tbody tr').first()).toBeVisible();

    await page.locator('#btn-quick-search').click();
    await page.locator('#quick-search-input').fill('UI Popover & Tooltip');
    await page.locator('#quick-search-input').press('Enter');
    const popCard = page.locator('#standalone-ui-popover').locator('xpath=ancestor::div[contains(@class, "demo-card")]');
    await expect(popCard).toHaveClass(/focused-example/);
    await expect(popCard.locator('.component-api-pane .inline-docs-title')).toHaveText('UI Popover & Tooltip (@pallattu/ui/popover)');

    await page.locator('#btn-quick-search').click();
    await page.locator('#quick-search-input').fill('UI Accessible Carousel');
    await page.locator('#quick-search-input').press('Enter');
    const carCard = page.locator('#standalone-ui-carousel').locator('xpath=ancestor::div[contains(@class, "demo-card")]');
    await expect(carCard).toHaveClass(/focused-example/);
    await expect(carCard.locator('.component-api-pane .inline-docs-title')).toHaveText('UI Accessible Carousel (@pallattu/ui/carousel)');

    expect(errors).toEqual([]);
  });

  test('focus-mode chart examples collapse empty grid wrappers and expand 3-column grid cards to full width', async ({
    page,
  }) => {
    const errors: string[] = [];
    page.on('pageerror', (err) => errors.push(err.message));

    await page.goto(`${DEV_BASE}/#example/standalone-bar`);
    await expect(page.locator('#standalone-bar svg[role="img"]')).toBeVisible();

    const barLayout = await page.evaluate(() => {
      const focusBar = document.getElementById('example-focus-bar')!.getBoundingClientRect();
      const card = document.querySelector('#tab-charts .demo-card.focused-example')!.getBoundingClientRect();
      const tabPanel = document.getElementById('tab-charts')!.getBoundingClientRect();
      return {
        gapBelowFocusBar: card.top - focusBar.bottom,
        widthRatio: card.width / tabPanel.width,
      };
    });
    expect(barLayout.gapBelowFocusBar).toBeGreaterThanOrEqual(0);
    expect(barLayout.gapBelowFocusBar).toBeLessThanOrEqual(24);
    expect(barLayout.widthRatio).toBeGreaterThanOrEqual(0.9);

    await page.goto(`${DEV_BASE}/#example/standalone-boxplot`);
    await expect(page.locator('#standalone-boxplot svg[role="img"]')).toBeVisible();

    const boxplotLayout = await page.evaluate(() => {
      const focusBar = document.getElementById('example-focus-bar')!.getBoundingClientRect();
      const card = document.querySelector('#tab-charts .demo-card.focused-example')!.getBoundingClientRect();
      const tabPanel = document.getElementById('tab-charts')!.getBoundingClientRect();
      return {
        gapBelowFocusBar: card.top - focusBar.bottom,
        widthRatio: card.width / tabPanel.width,
      };
    });
    expect(boxplotLayout.gapBelowFocusBar).toBeGreaterThanOrEqual(0);
    expect(boxplotLayout.gapBelowFocusBar).toBeLessThanOrEqual(24);
    expect(boxplotLayout.widthRatio).toBeGreaterThanOrEqual(0.9);
    expect(errors).toEqual([]);
  });

  test('Start Here landing experience renders live mini-sandbox, quickstart switcher, 12 blocks, SVG diagram, glossary, and doc highlights', async ({
    page,
  }) => {
    const errors: string[] = [];
    page.on('pageerror', (err) => errors.push(err.message));

    await page.goto(DEV_BASE);
    await page.waitForSelector('.pd-root');

    // Hero, story cards, 12 building blocks, and SVG architecture diagram are visible
    await expect(page.locator('.sh-hero-card h1')).toContainText('Add interactive tables, charts, and drag-and-drop dashboards');
    await expect(page.locator('.sh-story-card')).toHaveCount(3);
    await expect(page.locator('#sh-building-blocks .sh-block-card')).toHaveCount(13);
    await expect(page.locator('#sh-how-it-works svg[role="img"]')).toBeVisible();

    // Try It Live: Table mode toggles update live code
    await expect(page.locator('#sh-mini-preview .pt-table-root')).toBeVisible();
    await expect(page.locator('#sh-mini-code')).toContainText('editable: true');
    await page.locator('#sh-chk-editable').uncheck();
    await expect(page.locator('#sh-mini-code')).toContainText('editable: false');

    // Try It Live: Chart mode switches to Donut and updates code to @pallattu/charts/pie
    await page.locator('#sh-tab-chart').click();
    await expect(page.locator('#sh-tab-chart')).toHaveAttribute('aria-selected', 'true');
    await expect(page.locator('#sh-mini-preview svg[role="img"]')).toBeVisible();
    await page.locator('[data-sh-chart-type="donut"]').click();
    await expect(page.locator('#sh-mini-code')).toContainText('@pallattu/charts/pie');

    // Try It Live: Linked Mini Dashboard mounts chart + table without duplicating .pd-root
    await page.locator('#sh-tab-dashboard').click();
    await expect(page.locator('#sh-mini-preview svg[role="img"]')).toBeVisible();
    await expect(page.locator('#sh-mini-preview .pt-table-root')).toBeVisible();
    await expect(page.locator('.pd-root')).toHaveCount(1);

    // 2-minute Quickstart switches package, install command, and framework snippets
    await page.locator('#sh-quickstart [data-sh-qs-pkg="charts"]').click();
    await expect(page.locator('#sh-install-cmd')).toHaveText('npm install @pallattu/charts');
    await page.locator('#sh-fw-tablist [data-sh-fw="react"]').click();
    await expect(page.locator('#sh-install-cmd')).toHaveText('npm install @pallattu/charts @pallattu/react react react-dom');
    await expect(page.locator('#sh-fw-code')).toContainText('@pallattu/react/charts');
    await page.locator('#sh-fw-tablist [data-sh-fw="vue"]').click();
    await expect(page.locator('#sh-install-cmd')).toHaveText('npm install @pallattu/charts @pallattu/vue vue');
    await page.locator('#sh-fw-tablist [data-sh-fw="angular"]').click();
    await expect(page.locator('#sh-install-cmd')).toHaveText('npm install @pallattu/charts @pallattu/angular @angular/core');
    await page.locator('#sh-fw-tablist [data-sh-fw="svelte"]').click();
    await expect(page.locator('#sh-install-cmd')).toHaveText('npm install @pallattu/charts @pallattu/svelte svelte');
    await page.locator('#sh-fw-tablist [data-sh-fw="html"]').click();
    await page.locator('#sh-quickstart [data-sh-qs-pkg="table"]').click();
    await expect(page.locator('#sh-install-cmd')).toHaveText('npm install @pallattu/table');
    // DOC13: Flow and UI Kit quickstart paths
    await page.locator('#sh-quickstart [data-sh-qs-pkg="flow"]').click();
    await expect(page.locator('#sh-install-cmd')).toHaveText('npm install @pallattu/flow');
    await expect(page.locator('#sh-fw-code')).toContainText("from '@pallattu/flow'");
    await page.locator('#sh-quickstart [data-sh-qs-pkg="ui"]').click();
    await expect(page.locator('#sh-install-cmd')).toHaveText('npm install @pallattu/ui');
    await expect(page.locator('#sh-fw-code')).toContainText("from '@pallattu/ui/tabs'");
    await page.locator('#sh-fw-tablist [data-sh-fw="react"]').click();
    await expect(page.locator('#sh-install-cmd')).toHaveText('npm install @pallattu/ui @pallattu/react react react-dom');
    await expect(page.locator('#sh-fw-code')).toContainText("from '@pallattu/react/ui'");

    // Key Terms glossary <details> expands cleanly
    const firstTerm = page.locator('#sh-glossary details').first();
    await expect(firstTerm).not.toHaveAttribute('open', '');
    await firstTerm.locator('summary').click();
    await expect(firstTerm).toHaveAttribute('open', '');

    // Building block navigation switches to Flow and #btn-start-here returns home
    await page.locator('#sh-building-blocks [data-sh-product="flow"]').click();
    await expect(page.locator('body')).toHaveAttribute('data-product', 'flow');
    await expect(page.locator('[data-hero-product="flow"] h1')).toContainText('Interactive Flowcharts');
    await page.locator('#btn-start-here').click();
    await expect(page.locator('body')).toHaveAttribute('data-product', 'studio');
    await expect(page.locator('.sh-hero-card')).toBeVisible();

    // Doc & Framework headers show highlight pills and key takeaways
    await page.locator('[data-doc="getting-started"]').click();
    await expect(page.locator('#docs-content-root .docs-highlights .docs-pill')).toHaveCount(3);
    await expect(page.locator('#docs-content-root .docs-takeaways li')).toHaveCount(3);
    await page.locator('#btn-products-menu').click();
    await page.locator('#products-dropdown-menu [data-product-nav="table"]').click();
    await page.locator('#app-sidebar [data-doc="table-react"]').click();
    await expect(page.locator('#docs-content-root .docs-highlights .docs-pill')).toHaveCount(3);
    await expect(page.locator('#docs-content-root .docs-takeaways li')).toHaveCount(3);

    // Dark theme toggle causes zero errors
    await page.locator('#btn-toggle-theme').click();
    await expect(page.locator('body')).toHaveClass(/dark/);
    expect(errors).toEqual([]);
  });

  test('UI Kit sidebar removes duplicate Documentation section and embeds Overview, Demos, API Docs, and Accessibility tabs', async ({
    page,
  }) => {
    const errors: string[] = [];
    page.on('pageerror', (err) => errors.push(err.message));

    await page.goto(DEV_BASE);
    await page.waitForSelector('.pd-root');
    // Clear any saved framework preference for deterministic isolation
    await page.evaluate(() => localStorage.removeItem('pallattu-ui-framework'));
    await selectProduct(page, 'ui');

    // No separate per-component Documentation API list; 46 individual component & showcase items + Accessibility + 5 Framework adapters
    await expect(page.locator('[data-sidebar-product="ui"] [data-doc$="-api"]')).toHaveCount(0);
    await expect(page.locator('[data-sidebar-product="ui"] [data-tab-jump="ui"]')).toHaveCount(46);
    await expect(page.locator('[data-sidebar-product="ui"] [data-doc^="ui-"]')).toHaveCount(6);

    // Gallery defaults cards to Demos
    const carouselCard = page.locator('#standalone-ui-carousel').locator('xpath=ancestor::div[contains(@class, "demo-card")]');
    await expect(carouselCard.locator('[data-component-tab="demos"]')).toHaveAttribute('aria-selected', 'true');
    await expect(carouselCard.locator('#ui-carousel-mount .pui-carousel')).toBeVisible();

    // Open Accessible Carousel from sidebar -> opens Overview tab cleanly with 4 tabs & TypeScript selected
    await page.locator('[data-sidebar-product="ui"] [data-scroll-target="standalone-ui-carousel"]').click();
    expect(page.url()).toContain('#example/standalone-ui-carousel');
    await expect(carouselCard).toHaveClass(/focused-example/);
    await expect(page.locator('header.site-header #btn-copy-install')).toHaveCount(0);
    await expect(carouselCard.locator('#btn-copy-install')).toBeVisible();
    await expect(carouselCard.locator('[role="tab"]')).toHaveCount(4);
    await expect(carouselCard.locator('[data-component-tab="overview"]')).toHaveAttribute('aria-selected', 'true');
    await expect(page.locator('#install-pill-cmd')).toHaveText('npm i @pallattu/ui');
    await expect(carouselCard.locator('.inline-fw-quickstart pre')).toContainText('@pallattu/ui/carousel');
    await expect(carouselCard.locator('.component-demo-pane')).toBeHidden();

    // Switch Overview framework pill to React -> updates Quick Start & top install pill
    await carouselCard.locator('.component-overview-pane [data-fw-target="react"]').click();
    await expect(carouselCard.locator('.component-overview-pane [data-fw-target="react"]')).toHaveAttribute('aria-pressed', 'true');
    await expect(page.locator('#install-pill-cmd')).toHaveText('npm i @pallattu/react @pallattu/ui');
    await expect(carouselCard.locator('.inline-fw-quickstart pre')).toContainText('<Carousel');
    await expect(carouselCard.locator('.inline-fw-quickstart pre')).toContainText('@pallattu/react/ui');

    // Navigating to another component (Star Rating) preserves React automatically
    await page.locator('[data-sidebar-product="ui"] [data-scroll-target="standalone-ui-rating"]').click();
    const ratingCard = page.locator('#standalone-ui-rating').locator('xpath=ancestor::div[contains(@class, "demo-card")]');
    await expect(ratingCard.locator('.component-overview-pane [data-fw-target="react"]')).toHaveAttribute('aria-pressed', 'true');
    await expect(ratingCard.locator('.inline-fw-quickstart pre')).toContainText('<Rating');

    // Switch Star Rating to API Docs and cycle Vue, Angular, Svelte, Web Component
    await ratingCard.locator('[data-component-tab="api"]').click();
    await ratingCard.locator('.component-api-pane [data-fw-target="vue"]').click();
    await expect(page.locator('#install-pill-cmd')).toHaveText('npm i @pallattu/vue @pallattu/ui');
    await expect(ratingCard.locator('.inline-fw-import')).toContainText('@pallattu/vue/ui');
    await expect(ratingCard.locator('.inline-fw-api-section .docs-table')).toContainText(':options');
    await expect(ratingCard.locator('.component-api-pane .inline-docs-title')).toBeVisible();

    await ratingCard.locator('.component-api-pane [data-fw-target="angular"]').click();
    await expect(ratingCard.locator('.inline-fw-api-section .docs-table')).toContainText('<pallattu-rating-view>');

    await ratingCard.locator('.component-api-pane [data-fw-target="svelte"]').click();
    await expect(ratingCard.locator('.inline-fw-api-section .docs-table')).toContainText('use:rating');

    await ratingCard.locator('.component-api-pane [data-fw-target="web-component"]').click();
    await expect(ratingCard.locator('.inline-fw-api-section h4')).toContainText('<pallattu-rating>');

    // Reload preserves selected framework (Web Component) from localStorage
    await page.goto(`${DEV_BASE}#example/standalone-ui-carousel`);
    await expect(carouselCard.locator('.component-overview-pane [data-fw-target="web-component"]')).toHaveAttribute('aria-pressed', 'true');
    await expect(carouselCard.locator('.inline-fw-quickstart pre')).toContainText('registerCarouselElement');

    // Try Interactive Demo button switches to Demos tab, ArrowRight switches to API Docs & Accessibility
    await carouselCard.locator('.inline-try-demo-btn').click();
    expect(page.url()).toContain('#example/standalone-ui-carousel/demos');
    const demosTab = carouselCard.locator('[data-component-tab="demos"]');
    await expect(demosTab).toHaveAttribute('aria-selected', 'true');
    await expect(carouselCard.locator('#ui-carousel-mount .pui-carousel')).toBeVisible();

    await demosTab.focus();
    await page.keyboard.press('ArrowRight');
    expect(page.url()).toContain('#example/standalone-ui-carousel/api');
    await expect(carouselCard.locator('[data-component-tab="api"]')).toHaveAttribute('aria-selected', 'true');

    await page.keyboard.press('ArrowRight');
    expect(page.url()).toContain('#example/standalone-ui-carousel/accessibility');
    await expect(carouselCard.locator('[data-component-tab="accessibility"]')).toHaveAttribute('aria-selected', 'true');
    await expect(carouselCard.locator('.inline-a11y-badges .docs-pill')).toHaveCount(4);
    await expect(carouselCard.locator('.inline-a11y-badges')).toContainText('Target: WCAG 2.2 AA');
    await expect(carouselCard.locator('.inline-a11y-scope')).toContainText('release target');
    await expect(carouselCard.locator('.inline-a11y-kbd').first()).toBeVisible();

    // DOC12: All four component tabs have aria-controls pointing to existing panel IDs
    const tabLinks = await carouselCard.locator('[data-component-tab]').evaluateAll((tabs) =>
      tabs.map((tab) => {
        const controls = tab.getAttribute('aria-controls');
        const panel = controls ? document.getElementById(controls) : null;
        return {
          mode: tab.getAttribute('data-component-tab'),
          hasControls: Boolean(controls),
          panelExists: Boolean(panel),
          labelledByMatches:
            tab.getAttribute('data-component-tab') === 'demos'
              ? true
              : panel?.getAttribute('aria-labelledby') === tab.id,
        };
      })
    );
    expect(tabLinks).toEqual([
      { mode: 'overview', hasControls: true, panelExists: true, labelledByMatches: true },
      { mode: 'demos', hasControls: true, panelExists: true, labelledByMatches: true },
      { mode: 'api', hasControls: true, panelExists: true, labelledByMatches: true },
      { mode: 'accessibility', hasControls: true, panelExists: true, labelledByMatches: true },
    ]);

    // Back button returns to gallery with cards back on Demos
    await page.locator('#btn-back-to-gallery').click();
    await expect(carouselCard).not.toHaveClass(/focused-example/);
    await expect(carouselCard.locator('[data-component-tab="demos"]')).toHaveAttribute('aria-selected', 'true');
    await expect(carouselCard.locator('#ui-carousel-mount .pui-carousel')).toBeVisible();

    // Re-open Carousel and click React -> dynamic setup guide, plus open newly split Tooltip and Filter Chips directly
    await page.locator('[data-sidebar-product="ui"] [data-scroll-target="standalone-ui-tooltip"]').click();
    const tooltipCard = page.locator('#standalone-ui-tooltip').locator('xpath=ancestor::div[contains(@class, "demo-card")]');
    await tooltipCard.locator('.component-overview-pane [data-fw-target="react"]').click();
    await expect(tooltipCard.locator('.inline-fw-quickstart pre')).toContainText('<Tooltip');

    await page.locator('[data-sidebar-product="ui"] [data-scroll-target="standalone-ui-chips"]').click();
    const chipsCard = page.locator('#standalone-ui-chips').locator('xpath=ancestor::div[contains(@class, "demo-card")]');
    await expect(chipsCard.locator('.inline-fw-quickstart pre')).toContainText('<ChipGroup');

    // Display primitives (such as Badge) render real React component tags without dangerouslySetInnerHTML
    await page.locator('[data-sidebar-product="ui"] [data-scroll-target="standalone-ui-badge"]').click();
    const badgeCard = page.locator('#standalone-ui-badge').locator('xpath=ancestor::div[contains(@class, "demo-card")]');
    await expect(badgeCard.locator('.inline-fw-quickstart pre')).toContainText('<Badge');
    await expect(badgeCard.locator('.inline-fw-quickstart pre')).toContainText('@pallattu/react/ui');
    await expect(badgeCard.locator('.inline-fw-quickstart pre')).not.toContainText('dangerouslySetInnerHTML');

    // Design Tokens quick start populates cleanly across frameworks
    await page.locator('[data-sidebar-product="ui"] [data-scroll-target="standalone-ui-tokens"]').click();
    const tokensCard = page.locator('#standalone-ui-tokens').locator('xpath=ancestor::div[contains(@class, "demo-card")]');
    await expect(tokensCard.locator('.inline-fw-quickstart pre')).toContainText('createThemeCss');
    await expect(tokensCard.locator('.inline-fw-quickstart pre')).toContainText('injectUiStyles');

    await page.locator('[data-sidebar-product="ui"] [data-scroll-target="standalone-ui-carousel"]').click();
    await carouselCard.locator('.component-overview-pane .inline-fw-setup-btn').click();
    await expect(page.locator('#docs-content-root h2')).toHaveText('UI Kit in React');

    // Accessibility link in top UI Kit sidebar opens dedicated Accessibility guide page
    await page.locator('[data-sidebar-product="ui"] [data-doc="ui-accessibility"]').click();
    await expect(page.locator('#docs-content-root h2')).toHaveText('UI Kit Accessibility (WCAG 2.2 AA)');
    await expect(page.locator('body')).toHaveAttribute('data-product', 'ui');
    await expect(page.locator('[data-sidebar-product="ui"] [data-doc="ui-accessibility"]')).toHaveClass(/active/);
    expect(page.url()).toContain('#docs/ui-accessibility');

    // Reset saved framework back to TypeScript cleanly
    await page.evaluate(() => localStorage.removeItem('pallattu-ui-framework'));

    // Direct deep link #docs/ui-popover-api opens unified Popover page on API Docs tab
    await page.goto(`${DEV_BASE}#docs/ui-popover-api`);
    const popoverCard = page.locator('#standalone-ui-popover').locator('xpath=ancestor::div[contains(@class, "demo-card")]');
    await expect(popoverCard).toHaveClass(/focused-example/);
    await expect(popoverCard.locator('[data-component-tab="api"]')).toHaveAttribute('aria-selected', 'true');
    await expect(popoverCard.locator('.component-api-pane .inline-docs-title')).toHaveText('UI Popover & Tooltip (@pallattu/ui/popover)');

    // Dark theme works cleanly with zero errors
    await page.locator('#btn-toggle-theme').click();
    await expect(page.locator('body')).toHaveClass(/dark/);
    await expect(popoverCard.locator('.component-api-pane .inline-docs-title')).toBeVisible();

    expect(errors).toEqual([]);
  });
});

test('quick search opens Flow MCP documentation', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', error => errors.push(error.message));
  page.on('console', entry => { if (entry.type() === 'error') errors.push(entry.text()); });
  await page.goto(DEV_BASE);
  await page.locator('#btn-quick-search').click();
  await page.locator('#quick-search-input').fill('Flow MCP and ChatGPT');
  await page.locator('#quick-search-input').press('Enter');
  await expect(page).toHaveURL(/#docs\/flow-mcp-api/);
  await expect(page.getByText('Run the integration from a checkout').first()).toBeVisible();
  await expect(page.locator('body')).toHaveAttribute('data-product', 'flow');
  await expect(page.locator('#install-pill-cmd')).toHaveText('npm i @pallattu/flow');
  expect(errors).toEqual([]);
});

test('UX5.1: product catalog dropdown and Start Here cards are grouped by job-to-be-done', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  page.on('console', (entry) => {
    if (entry.type() === 'error') errors.push(entry.text());
  });

  await page.goto(DEV_BASE);
  await page.waitForSelector('.pd-root');

  // Product dropdown has 3 accessible groups with 13 menuitems total
  await page.locator('#btn-products-menu').click();
  const menu = page.locator('#products-dropdown-menu');
  await expect(menu).toBeVisible();
  const groups = menu.locator('[role="group"]');
  await expect(groups).toHaveCount(3);
  await expect(menu.locator('.nav-dropdown-group-label')).toHaveText([
    'Analytics & Data Grids',
    'Workflows & Diagrams',
    'App Shell & Data Pipelines',
  ]);
  await expect(menu.locator('[role="menuitem"]')).toHaveCount(13);

  // Desktop renders two products side-by-side in the same row with no horizontal overflow
  const desktopMenuBox = await menu.boundingBox();
  const deckBox = await menu.locator('[role="menuitem"][data-product-nav="studio"]').boundingBox();
  const tableBox = await menu.locator('[role="menuitem"][data-product-nav="table"]').boundingBox();
  const chartsBox = await menu.locator('[role="menuitem"][data-product-nav="charts"]').boundingBox();
  expect(desktopMenuBox).not.toBeNull();
  expect(deckBox).not.toBeNull();
  expect(tableBox).not.toBeNull();
  expect(chartsBox).not.toBeNull();
  expect(Math.abs(deckBox!.y - tableBox!.y)).toBeLessThanOrEqual(2);
  expect(tableBox!.x).toBeGreaterThan(deckBox!.x + deckBox!.width - 2);
  expect(chartsBox!.y).toBeGreaterThan(deckBox!.y + deckBox!.height - 2);
  const desktopViewport = page.viewportSize();
  expect(desktopMenuBox!.x + desktopMenuBox!.width).toBeLessThanOrEqual(desktopViewport!.width);

  // Keyboard ArrowDown/ArrowRight/ArrowLeft focuses active item first and crosses group boundaries cleanly
  await page.keyboard.press('ArrowDown');
  await expect(menu.locator('[role="menuitem"][data-product-nav="studio"]')).toBeFocused();
  await page.keyboard.press('ArrowRight');
  await expect(menu.locator('[role="menuitem"][data-product-nav="table"]')).toBeFocused();
  await page.keyboard.press('ArrowLeft');
  await expect(menu.locator('[role="menuitem"][data-product-nav="studio"]')).toBeFocused();
  await page.keyboard.press('ArrowDown');
  await expect(menu.locator('[role="menuitem"][data-product-nav="table"]')).toBeFocused();
  await page.keyboard.press('ArrowDown');
  await expect(menu.locator('[role="menuitem"][data-product-nav="charts"]')).toBeFocused();
  await page.keyboard.press('ArrowDown');
  await expect(menu.locator('[role="menuitem"][data-product-nav="flow"]')).toBeFocused();
  await page.keyboard.press('Escape');
  await expect(menu).toBeHidden();

  // Narrow viewport collapses product dropdown to a single column with no horizontal overflow
  await page.setViewportSize({ width: 390, height: 844 });
  await page.locator('#btn-products-menu').click();
  await expect(menu).toBeVisible();
  const mobileMenuBox = await menu.boundingBox();
  const mobileDeckBox = await menu.locator('[role="menuitem"][data-product-nav="studio"]').boundingBox();
  const mobileTableBox = await menu.locator('[role="menuitem"][data-product-nav="table"]').boundingBox();
  expect(mobileMenuBox).not.toBeNull();
  expect(mobileDeckBox).not.toBeNull();
  expect(mobileTableBox).not.toBeNull();
  expect(mobileTableBox!.y).toBeGreaterThan(mobileDeckBox!.y + mobileDeckBox!.height - 2);
  expect(mobileMenuBox!.x).toBeGreaterThanOrEqual(0);
  expect(mobileMenuBox!.x + mobileMenuBox!.width).toBeLessThanOrEqual(390);
  const mobileBtnBox = await page.locator('#btn-products-menu').boundingBox();
  expect(mobileMenuBox!.y).toBeGreaterThanOrEqual(mobileBtnBox!.y + mobileBtnBox!.height - 1);
  await page.keyboard.press('Escape');
  await expect(menu).toBeHidden();
  await page.setViewportSize({ width: desktopViewport!.width, height: desktopViewport!.height });

  // Start Here building blocks render all 3 pillars and navigate cleanly
  await page.locator('#btn-start-here').click();
  const blocks = page.locator('#sh-building-blocks');
  await expect(blocks.locator('.sh-blocks-pillar')).toHaveCount(3);
  await expect(blocks.locator('.sh-blocks-pillar-title')).toHaveText([
    'Analytics & Data Grids',
    'Workflows & Diagrams',
    'App Shell & Data Pipelines',
  ]);
  await expect(blocks.locator('[data-sh-product]')).toHaveCount(13);

  // Navigate from each pillar card
  await blocks.locator('[data-sh-product="charts"]').click();
  await expect(page.locator('body')).toHaveAttribute('data-product', 'charts');

  await page.locator('#btn-start-here').click();
  await blocks.locator('[data-sh-product="flow"]').click();
  await expect(page.locator('body')).toHaveAttribute('data-product', 'flow');

  await page.locator('#btn-start-here').click();
  await page.locator('#btn-toggle-theme').click();
  await expect(page.locator('body')).toHaveClass(/dark/);
  await blocks.locator('[data-sh-product="ingest"]').click();
  await expect(page.locator('body')).toHaveAttribute('data-product', 'ingest');

  expect(errors).toEqual([]);
});

test('UX5.2: Reference Operations App demo mounts all 7 packages via Quick Search in light and dark themes', async ({
  page,
}) => {
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  page.on('console', (entry) => {
    if (entry.type() === 'error') errors.push(entry.text());
  });

  await page.goto(DEV_BASE);
  await page.waitForSelector('.pd-root');

  await page.locator('#btn-quick-search').click();
  await page.locator('#quick-search-input').fill('Reference Operations App');
  await page.locator('#quick-search-input').press('Enter');

  await expect(page).toHaveURL(/#example\/standalone-reference-ops-app/);
  const app = page.locator('#standalone-reference-ops-app');
  await expect(app.locator('.pui-shell')).toBeVisible();
  await expect(app.locator('.pq-root')).toBeVisible();
  await expect(app.locator('.pt-table-root')).toBeVisible();
  await expect(app.locator('.pc-chart-root')).toBeVisible();
  await expect(app.locator('#ref-ops-command-mount')).toBeVisible();

  // Navigate to Import CSV view -> mounts Ingest
  await app.locator('.pui-shell-nav-link', { hasText: 'Import CSV' }).click();
  await expect(app.locator('.pi-root')).toBeVisible();

  // Navigate to Export Report view -> mounts Export
  await app.locator('.pui-shell-nav-link', { hasText: 'Export Report' }).click();
  await expect(app.locator('#ref-ops-export-mount .pe-root, #ref-ops-export-mount button').first()).toBeVisible();

  // Dark theme toggle keeps everything clean with zero errors
  await page.locator('#btn-toggle-theme').click();
  await expect(page.locator('body')).toHaveClass(/dark/);
  await app.locator('.pui-shell-nav-link', { hasText: 'Overview' }).click();
  await expect(app.locator('.pt-table-root')).toBeVisible();
  await expect(app.locator('.pc-chart-root')).toBeVisible();

  expect(errors).toEqual([]);
});

test('UX5.3: upgraded Theme Builder renders WCAG contrast gauges, OKLCH pairs, presets, and 5-package preview', async ({
  page,
}) => {
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  page.on('console', (entry) => {
    if (entry.type() === 'error') errors.push(entry.text());
  });

  await page.goto(`${DEV_BASE}#docs/theming-api`);
  const builder = page.locator('.tb-shell');
  await expect(builder).toBeVisible();

  // Live WCAG contrast gauges render with numeric ratios
  const contrastPanel = builder.locator('[data-tb-contrast="true"]');
  await expect(contrastPanel.locator('.tb-contrast-chip')).toHaveCount(3);
  await expect(contrastPanel).toContainText(':1');

  // Curated presets update controls
  await builder.locator('[data-tb-preset="editorial-warm"]').click();
  await expect(builder.locator('[data-tb="name"]')).toHaveValue('editorial-warm');
  await builder.locator('[data-tb-preset="high-contrast"]').click();
  await expect(builder.locator('[data-tb="name"]')).toHaveValue('high-contrast');
  await builder.locator('[data-tb-preset="compact-fintech"]').click();
  await expect(builder.locator('[data-tb="density"]')).toHaveValue('compact');

  // One-click OKLCH Light + Dark pair generation & Dark preview mode
  await builder.locator('[data-tb-action="generate-pair"]').click();
  await expect(builder.locator('[data-tb-code]')).toContainText('[data-theme="dark"]');
  await builder.locator('[data-tb-mode="dark"]').click();
  await expect(builder.locator('.tb-preview')).toHaveAttribute('data-theme', 'dark');
  await expect(contrastPanel).toContainText('AA');

  // All 5 packages mount inside the live preview
  const preview = builder.locator('.tb-preview');
  await expect(preview.locator('.pc-chart-root')).toBeVisible();
  await expect(preview.locator('.pt-table-root')).toBeVisible();
  await expect(preview.locator('.pui-surface').first()).toBeVisible();
  await expect(preview.locator('.pf-root')).toBeVisible();
  await expect(preview.locator('.pfm-root')).toBeVisible();

  expect(errors).toEqual([]);
});
