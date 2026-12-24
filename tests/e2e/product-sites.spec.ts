import { expect, test } from '@playwright/test';

const DEV_BASE = 'http://127.0.0.1:4173';

const EXTRACTED_SITES = [
  { id: 'table', selector: '#standalone-table' },
  { id: 'charts', selector: '#standalone-bar svg' },
  { id: 'ui', selector: '#standalone-ui-tokens' },
  { id: 'schedule', selector: '#standalone-schedule-view' },
  { id: 'forms', selector: '#standalone-forms-wizard' },
  { id: 'query', selector: '#standalone-query-builder' },
  { id: 'diff', selector: '#standalone-diff-viewer' },
  { id: 'ingest', selector: '#standalone-ingest-wizard' },
  { id: 'export', selector: '#standalone-export-panel' },
  { id: 'transport', selector: '#standalone-transport-cache' },
  { id: 'layout', selector: '#standalone-layout' },
] as const;

test.describe('Standalone Product Sites (Suite Hub & All 12 Micro-Sites)', () => {
  test('renders Pallattu Suite Hub with featured sites, catalog cards, subdomain badges, and theme sync', async ({
    page,
  }) => {
    const errors: string[] = [];
    page.on('pageerror', (err) => errors.push(err.message));
    page.on('console', (msg) => {
      if (msg.type() === 'error') errors.push(msg.text());
    });

    await page.goto(`${DEV_BASE}/sites/hub/`);
    await expect(page.locator('#hub-hero-title')).toContainText('Embeddable analytics');
    await expect(page.locator('#featured-grid .hub-featured-card')).toHaveCount(3);
    await expect(page.locator('#suite-groups .hub-card')).toHaveCount(14);
    await expect(page.locator('#suite-groups .hub-domain-badge', { hasText: 'table.pallattu.dev' })).toBeVisible();
    await expect(page.locator('#suite-groups .hub-domain-badge', { hasText: 'charts.pallattu.dev' })).toBeVisible();

    // Toggle dark theme and verify cookie persists to standalone Flow site
    const toggleBtn = page.locator('#hub-theme-toggle');
    await toggleBtn.click();
    await expect(page.locator('body')).toHaveClass(/dark/);
    await expect(toggleBtn).toHaveAttribute('aria-pressed', 'true');

    // Keyboard skip link is present and focusable
    await page.locator('.skip-link').focus();
    await expect(page.locator('.skip-link')).toBeFocused();

    // Navigate directly to Flow micro-site and confirm theme carried over
    await page.locator('#featured-grid a', { hasText: 'Open Flow Site' }).click();
    await page.waitForURL('**/sites/flow/**');
    await expect(page.locator('body')).toHaveClass(/dark/);
    await expect(page.locator('#standalone-flow-canvas svg').first()).toBeVisible();

    expect(errors).toEqual([]);
  });

  test('renders standalone Pallattu Flow micro-site with all 36 demos, inline docs, standalone docs, and quick search', async ({
    page,
  }) => {
    const errors: string[] = [];
    page.on('pageerror', (err) => errors.push(err.message));
    page.on('console', (msg) => {
      if (msg.type() === 'error') errors.push(msg.text());
    });

    await page.goto(`${DEV_BASE}/sites/flow/`);
    await expect(page.locator('body')).toHaveAttribute('data-product', 'flow');
    await expect(page.locator('#tab-flow .demo-card')).toHaveCount(36);
    await expect(page.locator('#flow-sidebar-examples .sidebar-item')).toHaveCount(36);
    await expect(page.locator('#standalone-flow-canvas svg').first()).toBeVisible();
    await expect(page.locator('#standalone-flow-editor')).toBeVisible();

    // Open a standalone Flow example via sidebar and inspect inline API Docs & Accessibility tabs
    await page.locator('#flow-sidebar-examples [data-scroll-target="standalone-flow-sequence"]').click();
    await expect(page.locator('body')).toHaveClass(/example-focus-mode/);
    const seqCard = page.locator('#standalone-flow-sequence').locator('xpath=ancestor::div[contains(@class, "demo-card")]');
    await expect(seqCard).toHaveClass(/focused-example/);
    await seqCard.locator('[data-component-tab="api"]').click();
    await expect(seqCard.locator('.component-api-pane')).toBeVisible();
    await seqCard.locator('[data-component-tab="accessibility"]').click();
    await expect(seqCard.locator('.component-a11y-pane')).toBeVisible();

    // Open a standalone Flow doc page from sidebar
    await page.locator('#app-sidebar [data-doc="flow-mcp-api"]').click();
    await expect(page.locator('body')).toHaveClass(/docs-mode/);
    await expect(page.locator('#docs-content-root h2')).toBeVisible();
    expect(page.url()).toContain('#docs/flow-mcp-api');

    // Open Quick Search and jump back to a Flow diagram
    await page.locator('#btn-quick-search').click();
    await expect(page.locator('#quick-search-modal')).toBeVisible();
    await page.locator('#quick-search-input').fill('BPMN 2.0');
    await expect(page.locator('#quick-search-list .qs-item').first()).toContainText('BPMN 2.0');
    await page.locator('#quick-search-input').press('Enter');
    await expect(page.locator('body')).toHaveClass(/example-focus-mode/);
    const bpmnCard = page.locator('#standalone-flow-bpmn').locator('xpath=ancestor::div[contains(@class, "demo-card")]');
    await expect(bpmnCard).toHaveClass(/focused-example/);

    // Toggle dark theme on Flow site
    await page.locator('#btn-toggle-theme').click();
    await expect(page.locator('body')).toHaveClass(/dark/);

    expect(errors).toEqual([]);
  });

  for (const site of EXTRACTED_SITES) {
    test(`renders standalone ${site.id} micro-site with live demo, quick search, and theme toggle`, async ({
      page,
    }) => {
      const errors: string[] = [];
      page.on('pageerror', (err) => errors.push(err.message));
      page.on('console', (msg) => {
        if (msg.type() === 'error') errors.push(msg.text());
      });

      await page.goto(`${DEV_BASE}/sites/${site.id}/`);
      await expect(page.locator('body')).toHaveAttribute('data-product', site.id);
      await expect(page.locator(site.selector).first()).toBeVisible();

      // Quick search opens cleanly
      await page.locator('#btn-quick-search').click();
      await expect(page.locator('#quick-search-modal')).toBeVisible();
      await page.locator('#quick-search-input').press('Escape');
      await expect(page.locator('#quick-search-modal')).not.toBeVisible();

      // Theme toggle works cleanly
      await page.locator('#btn-toggle-theme').click();
      await expect(page.locator('body')).toHaveClass(/dark/);

      expect(errors).toEqual([]);
    });
  }
});
