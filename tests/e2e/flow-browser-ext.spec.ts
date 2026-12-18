import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { expect, test } from '@playwright/test';

const ROOT = resolve(fileURLToPath(new URL('.', import.meta.url)), '../..');

test.describe('Flow Browser Extension Content Script', () => {
  test('renders GitHub and GitLab Markdown blocks, toggles Source view, and switches dark mode', async ({
    page,
  }) => {
    const consoleErrors: string[] = [];
    const pageErrors: string[] = [];
    page.on('console', (msg) => {
      if (msg.type() === 'error') consoleErrors.push(msg.text());
    });
    page.on('pageerror', (err) => pageErrors.push(err.message));

    const scriptSource = readFileSync(resolve(ROOT, 'extensions/browser-flow/dist/content.js'), 'utf8');
    const cssSource = readFileSync(resolve(ROOT, 'extensions/browser-flow/styles.css'), 'utf8');

    await page.setContent(`
      <!doctype html>
      <html lang="en" data-color-mode="light">
        <head><style>${cssSource}</style></head>
        <body>
          <article class="markdown-body">
            <div class="highlight highlight-source-pallattu-flow">
              <pre><code>flow LR
gateway(API Gateway) --> auth([Auth Service]) --> db[(Users DB)]</code></pre>
            </div>
            <pre data-canonical-lang="pflow"><code class="language-pflow">sequence
participant web "Web App"
participant api "API"
web -> api: POST /session</code></pre>
            <pre><code class="language-typescript">console.log("untouched");</code></pre>
          </article>
        </body>
      </html>
    `);

    await page.addScriptTag({ content: scriptSource });

    const figures = page.locator('figure.pf-ext-diagram');
    await expect(figures).toHaveCount(2);
    await expect(figures.nth(0).locator('svg')).toBeVisible();
    await expect(figures.nth(0)).toContainText('API Gateway');
    await expect(figures.nth(1).locator('svg')).toBeVisible();
    await expect(figures.nth(1)).toContainText('POST /session');
    await expect(figures.nth(0)).toHaveAttribute('data-pf-ext-theme', 'light');

    // Non-flow code block remains untouched
    await expect(page.locator('code.language-typescript')).toBeVisible();

    // Toggle Source / Diagram on first card
    const sourceBtn = figures.nth(0).getByRole('button', { name: 'Source' });
    const diagramBtn = figures.nth(0).getByRole('button', { name: 'Diagram' });
    await sourceBtn.click();
    await expect(sourceBtn).toHaveAttribute('aria-pressed', 'true');
    await expect(diagramBtn).toHaveAttribute('aria-pressed', 'false');
    await expect(page.locator('.highlight-source-pallattu-flow')).toBeVisible();

    await diagramBtn.click();
    await expect(diagramBtn).toHaveAttribute('aria-pressed', 'true');
    await expect(page.locator('.highlight-source-pallattu-flow')).toBeHidden();

    // Dynamic SPA navigation injects another block and MutationObserver renders it
    await page.evaluate(() => {
      const article = document.querySelector('article.markdown-body')!;
      const dynamicPre = document.createElement('pre');
      dynamicPre.setAttribute('lang', 'pallattu-flow-json');
      const code = document.createElement('code');
      code.textContent = JSON.stringify({
        schemaVersion: 1,
        nodes: [
          { id: 's1', label: 'Dynamic Node', x: 0, y: 0 },
          { id: 's2', label: 'Rendered Live', x: 0, y: 0 },
        ],
        edges: [{ id: 'e1', sourceNodeId: 's1', targetNodeId: 's2' }],
      });
      dynamicPre.appendChild(code);
      article.appendChild(dynamicPre);
    });

    await expect(figures).toHaveCount(3);
    await expect(figures.nth(2)).toContainText('Rendered Live');

    // Theme flip via host attribute re-renders diagrams in dark theme
    await page.evaluate(() => {
      document.documentElement.setAttribute('data-color-mode', 'dark');
    });
    await expect(figures.nth(0)).toHaveAttribute('data-pf-ext-theme', 'dark');

    // F28: Replace source text of rendered block (preserving Diagram/Source choice) and remove source block
    await sourceBtn.click();
    await expect(sourceBtn).toHaveAttribute('aria-pressed', 'true');
    await page.evaluate(() => {
      const code = document.querySelector('.highlight-source-pallattu-flow code')!;
      code.textContent = 'flow LR\nupdated(Updated Gateway) --> db[(Users DB)]';
    });
    await expect(figures).toHaveCount(3);
    // Source view preserved while updated figure renders when switched back to Diagram
    await expect(sourceBtn).toHaveAttribute('aria-pressed', 'true');
    await diagramBtn.click();
    await expect(figures.nth(0)).toContainText('Updated Gateway');

    // Removing the dynamic pre element disposes its rendered figure without leaving stale diagrams
    await page.evaluate(() => {
      document.querySelector('pre[lang="pallattu-flow-json"]')?.remove();
    });
    await expect(figures).toHaveCount(2);

    // F29: Body-level data-theme changes when no root theme override exists
    await page.evaluate(() => {
      document.documentElement.removeAttribute('data-color-mode');
      document.body.setAttribute('data-theme', 'dark');
    });
    await expect(figures.nth(0)).toHaveAttribute('data-pf-ext-theme', 'dark');

    await page.evaluate(() => {
      document.body.removeAttribute('data-theme');
    });
    await expect(figures.nth(0)).toHaveAttribute('data-pf-ext-theme', 'light');

    expect(consoleErrors).toEqual([]);
    expect(pageErrors).toEqual([]);
  });
});
