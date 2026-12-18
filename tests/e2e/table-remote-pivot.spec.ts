import { expect, test } from '@playwright/test';

const DEV_BASE = 'http://127.0.0.1:4173';

test.describe('Table Remote Pivot & Nested Grouping Integration', () => {
  test('bridges @pallattu/transport createHttpRemotePivotSource with PallattuTable across nested expansion, retry recovery, and stale filter invalidation', async ({
    page,
  }) => {
    const errors: string[] = [];
    page.on('pageerror', (err) => errors.push(err.message));
    page.on('console', (msg) => {
      if (msg.type() === 'error') errors.push(msg.text());
    });

    await page.setViewportSize({ width: 1280, height: 900 });
    await page.goto(DEV_BASE);
    await page.waitForSelector('.pd-root');

    await page.evaluate(async () => {
      const [{ PallattuTable, createRemotePivotRowSource, createRemotePivotColumnDefs }, { createHttpRemotePivotSource }] =
        await Promise.all([
          import('/packages/table/src/index.ts'),
          import('/packages/transport/src/index.ts'),
        ]);

      const host = document.createElement('div');
      host.id = 'remote-pivot-e2e-host';
      host.style.cssText = 'position:fixed;inset:0;height:820px;background:#fff;z-index:10000;';
      document.body.appendChild(host);

      let failDeOnce = true;
      let slowAmerMs = 0;
      (window as unknown as { __setSlowAmer: (ms: number) => void }).__setSlowAmer = (ms: number) => {
        slowAmerMs = ms;
      };

      const mockFetch = async (_input: RequestInfo | URL, init?: RequestInit): Promise<Response> => {
        const req = JSON.parse(String(init?.body ?? '{}')) as {
          searchQuery?: string;
          groupPath?: string[];
        };
        const path = req.groupPath ?? [];

        if (path.length === 1 && path[0] === 'AMER' && slowAmerMs > 0) {
          await new Promise((resolve) => setTimeout(resolve, slowAmerMs));
        }

        if (req.searchQuery === 'apac') {
          return new Response(
            JSON.stringify({
              totalRows: 1,
              rows: [],
              groups: [
                {
                  groupKey: 'APAC',
                  label: 'APAC',
                  path: ['APAC'],
                  childCount: 1,
                  aggregates: { 'Q1::revenue': 950, 'Q2::revenue': 1250 },
                },
              ],
              pivot: { pivotMode: true, pivotCols: ['quarter'], pivotValues: ['Q1', 'Q2'] },
            }),
            { status: 200, headers: { 'Content-Type': 'application/json' } }
          );
        }

        if (path.length === 0) {
          return new Response(
            JSON.stringify({
              totalRows: 3,
              rows: [],
              groups: [
                {
                  groupKey: 'EMEA',
                  label: 'EMEA',
                  path: ['EMEA'],
                  childCount: 2,
                  aggregates: { 'Q1::revenue': 3200, 'Q2::revenue': 4100 },
                },
                {
                  groupKey: 'AMER',
                  label: 'AMER',
                  path: ['AMER'],
                  childCount: 1,
                  aggregates: { 'Q1::revenue': 1900, 'Q2::revenue': 2400 },
                },
              ],
              aggregates: { 'Q1::revenue': 5100, 'Q2::revenue': 6500 },
              pivot: { pivotMode: true, pivotCols: ['quarter'], pivotValues: ['Q1', 'Q2'] },
            }),
            { status: 200, headers: { 'Content-Type': 'application/json' } }
          );
        }

        if (path.length === 1 && path[0] === 'EMEA') {
          return new Response(
            JSON.stringify({
              totalRows: 2,
              rows: [],
              groups: [
                { groupKey: 'EMEA/DE', label: 'Germany', path: ['EMEA', 'DE'], childCount: 1, aggregates: { 'Q1::revenue': 1800, 'Q2::revenue': 2300 } },
                { groupKey: 'EMEA/FR', label: 'France', path: ['EMEA', 'FR'], childCount: 1, aggregates: { 'Q1::revenue': 1400, 'Q2::revenue': 1800 } },
              ],
            }),
            { status: 200, headers: { 'Content-Type': 'application/json' } }
          );
        }

        if (path.length === 1 && path[0] === 'AMER') {
          return new Response(
            JSON.stringify({
              totalRows: 1,
              rows: [{ id: 'AMER-1', entity: 'New York Hub', 'Q1::revenue': 1900, 'Q2::revenue': 2400 }],
            }),
            { status: 200, headers: { 'Content-Type': 'application/json' } }
          );
        }

        if (path.length === 2 && path[0] === 'EMEA' && path[1] === 'FR') {
          return new Response(
            JSON.stringify({
              totalRows: 1,
              rows: [{ id: 'FR-1', entity: 'Paris Enterprise', 'Q1::revenue': 1400, 'Q2::revenue': 1800 }],
            }),
            { status: 200, headers: { 'Content-Type': 'application/json' } }
          );
        }

        if (path.length === 2 && path[0] === 'EMEA' && path[1] === 'DE') {
          if (failDeOnce) {
            failDeOnce = false;
            return new Response(JSON.stringify({ error: 'DE remote shard failed' }), {
              status: 502,
              statusText: 'Bad Gateway',
              headers: { 'Content-Type': 'application/json' },
            });
          }
          return new Response(
            JSON.stringify({
              totalRows: 1,
              rows: [{ id: 'DE-1', entity: 'Berlin Manufacturing', 'Q1::revenue': 1800, 'Q2::revenue': 2300 }],
            }),
            { status: 200, headers: { 'Content-Type': 'application/json' } }
          );
        }

        return new Response(JSON.stringify({ totalRows: 0, rows: [] }), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        });
      };

      const transport = createHttpRemotePivotSource({
        url: '/api/pivot',
        fetch: mockFetch,
        blockSize: 10,
      });

      const baseColumns = [{ key: 'entity', label: 'Account', width: 220 }];
      let table: InstanceType<typeof PallattuTable> | null = null;

      const remoteRowSource = createRemotePivotRowSource({
        transport,
        defaultGroupKeys: ['region', 'country'],
        defaultMeasures: [{ field: 'revenue', aggFunc: 'sum' }],
        defaultPivot: { pivotMode: true, pivotCols: ['quarter'] },
        onPivotMetadataChange: (pivot) => {
          table?.setColumns(
            createRemotePivotColumnDefs(baseColumns, pivot, [{ field: 'revenue', aggFunc: 'sum' }])
          );
        },
      });

      table = new PallattuTable(host, {
        rows: [],
        rowKey: 'id',
        searchable: true,
        exportable: false,
        groupBy: ['region', 'country'],
        columns: createRemotePivotColumnDefs(
          baseColumns,
          { pivotMode: true, pivotCols: ['quarter'], pivotValues: ['Q1', 'Q2'] },
          [{ field: 'revenue', aggFunc: 'sum' }]
        ),
        remoteRowSource,
      });
    });

    const host = page.locator('#remote-pivot-e2e-host');
    await expect(host).toContainText('EMEA');
    await expect(host).toContainText('Q1');
    await expect(host).toContainText('Q2');

    // Expand EMEA -> France & Germany
    await host.locator('[role="row"][aria-expanded]', { hasText: 'EMEA' }).click();
    await expect(host).toContainText('France');
    await expect(host).toContainText('Germany');

    // Expand France -> succeeds
    await host.locator('[role="row"][aria-expanded]', { hasText: 'France' }).click();
    await expect(host).toContainText('Paris Enterprise');

    // Expand Germany -> fails once, then retry recovers keeping France expanded
    await host.locator('[role="row"][aria-expanded]', { hasText: 'Germany' }).click();
    const banner = host.locator('[data-pt-remote-banner="true"]');
    await expect(banner).toBeVisible();
    await banner.locator('button').click();
    await expect(host).toContainText('Berlin Manufacturing');
    await expect(host).toContainText('Paris Enterprise');

    // Trigger slow AMER expansion, then immediately filter to "apac" -> stale AMER ignored
    await page.evaluate(() => {
      (window as unknown as { __setSlowAmer: (ms: number) => void }).__setSlowAmer(120);
    });
    await host.locator('[role="row"][aria-expanded]', { hasText: 'AMER' }).click();
    const searchInput = host.locator('input[type="search"]').first();
    await searchInput.fill('apac');

    await expect(host).toContainText('APAC');
    await page.waitForTimeout(180);
    await expect(host).not.toContainText('New York Hub');
    await expect(host).not.toContainText('EMEA');

    expect(errors).toEqual([]);
  });
});
