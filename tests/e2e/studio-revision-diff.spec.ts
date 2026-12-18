import { expect, test } from '@playwright/test';

const DEV_BASE = 'http://127.0.0.1:4173';

test.describe('Studio Optional Revision Diff (@pallattu/deck + @pallattu/diff)', () => {
  test('compares serialized host revisions for widget, layout, and filter diffs and renders with PallattuDiff', async ({
    page,
  }) => {
    const errors: string[] = [];
    page.on('pageerror', (err) => errors.push(err.message));
    page.on('console', (msg) => {
      if (msg.type() === 'error') errors.push(msg.text());
    });

    await page.goto(DEV_BASE);
    await page.waitForSelector('.pd-root');

    const result = await page.evaluate(async () => {
      const [{ createDefaultConfig, serializeDeckConfig, compareDeckRevisions, formatDeckRevisionSummary }, { diffJson, PallattuDiff }] =
        await Promise.all([
          import('/packages/deck/src/index.ts'),
          import('/packages/diff/src/index.ts'),
        ]);

      const rev1 = createDefaultConfig({
        id: 'rev-demo',
        title: 'Revenue Ops',
        revision: 1,
        widgets: [
          {
            id: 'w-chart',
            type: 'chart',
            title: 'Monthly ARR',
            position: { x: 0, y: 0, w: 6, h: 4 },
            datasetId: 'sales',
          },
        ],
        filters: [{ id: 'f-region', field: 'region', operator: 'eq', value: 'EMEA', scope: 'global' }],
      });

      const rev2 = createDefaultConfig({
        id: 'rev-demo',
        title: 'Revenue Ops',
        revision: 2,
        widgets: [
          {
            id: 'w-chart',
            type: 'chart',
            title: 'Net ARR',
            position: { x: 0, y: 0, w: 8, h: 4 },
            datasetId: 'sales',
          },
          {
            id: 'w-tbl',
            type: 'table',
            title: 'Pipeline Breakdown',
            position: { x: 8, y: 0, w: 4, h: 4 },
            datasetId: 'sales',
          },
        ],
        filters: [{ id: 'f-region', field: 'region', operator: 'in', value: ['EMEA', 'AMER'], scope: 'global' }],
      });

      const comparison = compareDeckRevisions(
        serializeDeckConfig(rev1),
        serializeDeckConfig(rev2),
        { diffJson, ignoreKeys: ['revision'] }
      );

      const host = document.createElement('div');
      host.id = 'studio-revision-diff-host';
      host.style.cssText = 'position:fixed;inset:0;height:680px;background:#fff;z-index:10000;overflow:auto;';
      document.body.appendChild(host);

      new PallattuDiff(host, {
        diff: comparison.jsonDiff,
        layout: 'side-by-side',
      });

      return {
        hasChanges: comparison.hasChanges,
        summary: comparison.summary,
        lines: formatDeckRevisionSummary(comparison),
      };
    });

    expect(result.hasChanges).toBe(true);
    expect(result.summary.widgets).toEqual({ added: 1, removed: 0, modified: 1 });
    expect(result.summary.layout).toEqual({ gridChanged: 0, movedOrResized: 1, structureChanged: 0 });
    expect(result.summary.filters).toEqual({ added: 0, removed: 0, modified: 1 });
    expect(result.lines.some((l) => l.includes('Widget added: "Pipeline Breakdown"'))).toBe(true);

    const diffHost = page.locator('#studio-revision-diff-host');
    await expect(diffHost.locator('.pdiff-root')).toBeVisible();
    expect(await diffHost.locator('.pdiff-item').count()).toBeGreaterThanOrEqual(4);
    expect(errors).toEqual([]);
  });
});
