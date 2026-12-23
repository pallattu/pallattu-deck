import { expect, test } from '@playwright/test';

const PACKED_BASE = 'http://127.0.0.1:4179';

test('Deck review P1 (DK19-DK31): cross-dataset scope, explain close on load, and remote KPI explain with retry', async ({
  page,
}) => {
  const errors: string[] = [];
  page.on('pageerror', (err) => errors.push(err.message));
  page.on('console', (msg) => {
    if (msg.type() === 'error') errors.push(msg.text());
  });

  await page.goto(`${PACKED_BASE}/studio.html`);

  const result = await page.evaluate(async () => {
    const { Deck, createDefaultConfig } = await import('@pallattu/deck');
    const host = document.createElement('div');
    host.style.width = '1100px';
    host.style.height = '720px';
    document.body.appendChild(host);

    let failFirstRemoteExplain = true;
    let resolveDelayedDetail: ((v: { status: 'ready'; rows: Array<{ id: string }> }) => void) | null = null;
    let capturedAbort = false;
    let mode: 'delay' | 'remote' = 'delay';

    const deck = new Deck({
      config: createDefaultConfig({
        id: 'exp-a',
        widgets: [
          {
            id: 'k1',
            type: 'kpi',
            title: 'Local KPI A',
            position: { x: 0, y: 0, w: 4, h: 2 },
            query: { datasetId: 'local', aggregations: [{ field: 'n', op: 'sum', as: 'total' }] },
            options: { yField: 'total' },
          },
        ],
      }),
      datasets: [{ id: 'local', rows: [{ n: 12 }] }],
      enableExplain: true,
      onExplainDetail: async (_ctx, signal) => {
        if (mode === 'delay') {
          signal?.addEventListener('abort', () => {
            capturedAbort = true;
          });
          return await new Promise<{ status: 'ready'; rows: Array<{ id: string }> }>((res) => {
            resolveDelayedDetail = res;
          });
        }
        return { status: 'ready', rows: [{ id: 'ROW-9' }] };
      },
    });
    deck.mount(host);

    // Register remote source before loading report B so the mounted KPI doesn't throw during sync mount
    deck.registerAsyncSource({
      id: 'remote',
      query: async () => {
        if (failFirstRemoteExplain) {
          failFirstRemoteExplain = false;
          throw new Error('Temporary remote outage');
        }
        return { rows: [{ total: 9 }], totalRows: 1, schema: [] };
      },
    });

    // 1. DK30: open Explain on A, then load B (reusing k1) -> aborts & closes drawer
    deck.explainWidgetMetric('k1');
    const openBeforeLoad = Boolean(host.querySelector('.pd-explain-open'));
    deck.loadConfig(
      createDefaultConfig({
        id: 'exp-b',
        widgets: [
          {
            id: 'k1',
            type: 'kpi',
            title: 'Remote KPI B',
            position: { x: 0, y: 0, w: 4, h: 2 },
            query: { datasetId: 'remote', aggregations: [{ field: 'n', op: 'sum', as: 'total' }] },
            options: { yField: 'total' },
          },
        ],
      })
    );
    const openAfterLoad = Boolean(host.querySelector('.pd-explain-open'));
    resolveDelayedDetail?.({ status: 'ready', rows: [{ id: 'STALE-A' }] });
    await new Promise((r) => setTimeout(r, 20));
    const hasStaleText = (host.textContent ?? '').includes('STALE-A');

    // 2. DK31: Remote KPI Explain fails once, retry loads value 9 and ROW-9
    mode = 'remote';
    failFirstRemoteExplain = true;
    deck.explainWidgetMetric('k1');
    await new Promise((r) => setTimeout(r, 30));
    const errorStateText =
      host.querySelector('[data-pd-explain-state="error"]')?.textContent ?? '';
    host.querySelector<HTMLButtonElement>('[data-pd-explain-retry="true"]')?.click();
    await new Promise((r) => setTimeout(r, 30));
    const drawerAfterRetry = host.querySelector('.pd-explain-drawer')?.textContent ?? '';

    deck.destroy();
    host.remove();

    return {
      openBeforeLoad,
      openAfterLoad,
      capturedAbort,
      hasStaleText,
      errorStateText,
      drawerAfterRetry,
    };
  });

  expect(result.openBeforeLoad).toBe(true);
  expect(result.openAfterLoad).toBe(false);
  expect(result.capturedAbort).toBe(true);
  expect(result.hasStaleText).toBe(false);
  expect(result.errorStateText).toContain('Temporary remote outage');
  expect(result.drawerAfterRetry).toContain('9');
  expect(result.drawerAfterRetry).toContain('ROW-9');
  expect(errors).toEqual([]);
});
