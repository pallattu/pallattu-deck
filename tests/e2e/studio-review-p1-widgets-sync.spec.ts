import { expect, test } from '@playwright/test';

const PACKED_BASE = 'http://127.0.0.1:4179';

test('Deck review P1 (DK32-DK39): custom widget error/validation recovery, bookmark restore, and capability flags', async ({
  page,
}) => {
  const errors: string[] = [];
  page.on('pageerror', (err) => errors.push(err.message));
  page.on('console', (msg) => {
    if (msg.type() === 'error') errors.push(msg.text());
  });

  await page.goto(`${PACKED_BASE}/studio.html`);

  const result = await page.evaluate(async () => {
    const { Deck, createDefaultConfig, serializeDeckConfig } = await import('@pallattu/deck');
    const host = document.createElement('div');
    host.style.width = '1100px';
    host.style.height = '800px';
    document.body.appendChild(host);

    // 1. DK32: Isolate custom widget update() failure, keep sibling working, mark dirty, recover cleanly
    let dk32DestroyCount = 0;
    const dk32Deck = new Deck({
      config: createDefaultConfig({
        id: 'dk32',
        widgets: [
          { id: 'flaky', type: 'flaky-widget', title: 'OK', position: { x: 0, y: 0, w: 6, h: 2 } },
          { id: 'sib', type: 'sib-widget', title: 'Sibling 1', position: { x: 6, y: 0, w: 6, h: 2 } },
        ],
      }),
      widgets: [
        {
          type: 'flaky-widget',
          label: 'Flaky',
          mount({ container, widget }) {
            if (widget.title === 'BOOM') throw new Error('Update exploded');
            const el = document.createElement('div');
            el.className = 'flaky-val';
            el.textContent = `Mounted: ${widget.title}`;
            container.appendChild(el);
            return {
              update(next) {
                if (next.title === 'BOOM') throw new Error('Update exploded');
                el.textContent = `Updated: ${next.title}`;
              },
              destroy() {
                dk32DestroyCount += 1;
              },
            };
          },
        },
        {
          type: 'sib-widget',
          label: 'Sibling',
          mount({ container, widget }) {
            const el = document.createElement('div');
            el.className = 'sib-val';
            el.textContent = widget.title;
            container.appendChild(el);
            return {
              update(next) {
                el.textContent = next.title;
              },
            };
          },
        },
      ],
    });
    dk32Deck.mount(host);
    dk32Deck.updateWidget('flaky', { title: 'BOOM' });
    const dk32ErrorText =
      host.querySelector('[data-widget-id="flaky"] [data-pd-widget-error="true"]')?.textContent ?? '';
    const dk32SaveAfterCrash = dk32Deck.getSaveStatus().status;
    dk32Deck.updateWidget('sib', { title: 'Sibling 2' });
    const dk32SiblingText = host.querySelector('[data-widget-id="sib"] .sib-val')?.textContent ?? '';
    dk32Deck.updateWidget('flaky', { title: 'Recovered' });
    const dk32RecoveredText = host.querySelector('[data-widget-id="flaky"] .flaky-val')?.textContent ?? '';
    const dk32RecoveredHasError = Boolean(
      host.querySelector('[data-widget-id="flaky"] [data-pd-widget-error="true"]')
    );
    dk32Deck.destroy();
    host.innerHTML = '';

    // 2. DK33: Revalidate options on update, mount on invalid->valid, destroy once on valid->invalid
    let dk33ValidationCalls = 0;
    let dk33DestroyCount = 0;
    const dk33Deck = new Deck({
      config: createDefaultConfig({
        id: 'dk33',
        widgets: [
          {
            id: 'opt-w',
            type: 'validated-widget',
            title: 'Validated',
            position: { x: 0, y: 0, w: 6, h: 2 },
            options: { token: '' },
          },
        ],
      }),
      widgets: [
        {
          type: 'validated-widget',
          label: 'Validated',
          validateOptions(opts) {
            dk33ValidationCalls += 1;
            return typeof opts.token === 'string' && opts.token.trim().length > 0
              ? null
              : 'token is required';
          },
          mount({ container, widget }) {
            const el = document.createElement('div');
            el.className = 'val-ok';
            el.textContent = `Token=${String(widget.options?.token ?? '')}`;
            container.appendChild(el);
            return {
              update(next) {
                el.textContent = `Token=${String(next.options?.token ?? '')}`;
              },
              destroy() {
                dk33DestroyCount += 1;
              },
            };
          },
        },
      ],
    });
    dk33Deck.mount(host);
    const dk33InitialError = Boolean(host.querySelector('[data-pd-widget-error="true"]'));
    dk33Deck.updateWidget('opt-w', { options: { token: 'alpha' } });
    const dk33MountedText = host.querySelector('.val-ok')?.textContent ?? '';
    dk33Deck.updateWidget('opt-w', { options: { token: '' } });
    const dk33DestroyAfterInvalid1 = dk33DestroyCount;
    const dk33InvalidAgainError = Boolean(host.querySelector('[data-pd-widget-error="true"]'));
    dk33Deck.updateWidget('opt-w', { options: { token: '   ' } });
    const dk33DestroyAfterInvalid2 = dk33DestroyCount;
    dk33Deck.updateWidget('opt-w', { options: { token: 'beta' } });
    const dk33RemountedText = host.querySelector('.val-ok')?.textContent ?? '';
    dk33Deck.destroy();
    host.innerHTML = '';

    // 3. DK34: Invalid widget edit throws without affecting DOM, history, or serialization
    const dk34Deck = new Deck({
      config: createDefaultConfig({
        id: 'dk34',
        widgets: [{ id: 'w1', type: 'kpi', title: 'Valid KPI', position: { x: 0, y: 0, w: 4, h: 2 } }],
      }),
      mode: 'edit',
    });
    dk34Deck.mount(host);
    let dk34Threw = false;
    try {
      dk34Deck.updateWidget('w1', { position: { x: 0, y: 0, w: -1, h: 2 } });
    } catch {
      dk34Threw = true;
    }
    const dk34Width = dk34Deck.exportConfig().widgets[0]?.position.w;
    const dk34Serializable = serializeDeckConfig(dk34Deck.exportConfig()).includes('Valid KPI');
    const dk34SaveStatus = dk34Deck.getSaveStatus().status;
    dk34Deck.destroy();
    host.innerHTML = '';

    // 4. DK37: Restore bookmark state on reused visible and off-page cards; reset when absent
    const makeStatefulWidget = () => ({
      type: 'counter',
      label: 'Counter',
      mount({ container }: { container: HTMLElement }) {
        let count = 0;
        const el = document.createElement('div');
        el.className = 'counter-val';
        el.textContent = String(count);
        container.appendChild(el);
        return {
          getState: () => ({ count }),
          setState: (s: Record<string, unknown>) => {
            count = Number(s.count ?? 0);
            el.textContent = String(count);
          },
          resetState: () => {
            count = 0;
            el.textContent = '0';
          },
          update: () => {
            el.textContent = String(count);
          },
        };
      },
    });

    const dk37Deck = new Deck({
      config: createDefaultConfig({
        id: 'dash-a',
        pages: [{ id: 'p1', title: 'P1' }, { id: 'p2', title: 'P2' }],
        activePageId: 'p1',
        widgets: [
          { id: 'c1', type: 'counter', title: 'C1', pageId: 'p1', position: { x: 0, y: 0, w: 6, h: 2 } },
          { id: 'c2', type: 'counter', title: 'C2', pageId: 'p1', position: { x: 6, y: 0, w: 6, h: 2 } },
        ],
        activeBookmarkId: 'bm-a',
        bookmarks: [
          { id: 'bm-a', name: 'A', filters: [], widgetStates: { c1: { count: 1 }, c2: { count: 2 } } },
        ],
      }),
      widgets: [makeStatefulWidget()],
    });
    dk37Deck.mount(host);
    const dk37BeforeC1 = host.querySelector('[data-widget-id="c1"] .counter-val')?.textContent;
    const dk37BeforeC2 = host.querySelector('[data-widget-id="c2"] .counter-val')?.textContent;

    dk37Deck.loadConfig(
      createDefaultConfig({
        id: 'dash-b',
        pages: [{ id: 'p1', title: 'P1' }, { id: 'p2', title: 'P2' }],
        activePageId: 'p1',
        widgets: [
          { id: 'c1', type: 'counter', title: 'C1', pageId: 'p1', position: { x: 0, y: 0, w: 6, h: 2 } },
          { id: 'c2', type: 'counter', title: 'C2', pageId: 'p2', position: { x: 0, y: 0, w: 6, h: 2 } },
        ],
        activeBookmarkId: 'bm-b',
        bookmarks: [
          { id: 'bm-b', name: 'B', filters: [], widgetStates: { c1: { count: 99 }, c2: { count: 88 } } },
        ],
      })
    );
    const dk37AfterC1 = host.querySelector('[data-widget-id="c1"] .counter-val')?.textContent;
    dk37Deck.setActivePage('p2');
    const dk37AfterC2 = host.querySelector('[data-widget-id="c2"] .counter-val')?.textContent;

    // Load dashboard C with no bookmark state -> resets c1 back to 0
    dk37Deck.loadConfig(
      createDefaultConfig({
        id: 'dash-c',
        widgets: [{ id: 'c1', type: 'counter', title: 'C1', position: { x: 0, y: 0, w: 6, h: 2 } }],
      })
    );
    const dk37ResetC1 = host.querySelector('[data-widget-id="c1"] .counter-val')?.textContent;
    dk37Deck.destroy();
    host.innerHTML = '';

    // 5. DK38: allowEdit: false prevents setMode('edit') UI controls while host APIs work
    const dk38Deck = new Deck({
      config: createDefaultConfig({ id: 'dk38' }),
      capabilities: { allowEdit: false },
    });
    dk38Deck.mount(host);
    dk38Deck.setMode('edit');
    const dk38Mode = dk38Deck.getMode();
    const dk38HasEditBand = Boolean(host.querySelector('.pd-toolbar-edit-band'));
    const dk38HasAddBtn = Boolean(host.querySelector('.pd-widget-picker-trigger'));
    dk38Deck.addWidget({ id: 'h1', type: 'kpi', title: 'Host Widget', position: { x: 0, y: 0, w: 4, h: 2 } });
    const dk38HostWidgetRendered = Boolean(host.querySelector('[data-widget-id="h1"]'));
    dk38Deck.destroy();
    host.innerHTML = '';

    // 6. DK39: allowExport and allowShare respected independently across table, chart, and Explain
    const inspectCaps = (caps: { allowExport: boolean; allowShare: boolean }) => {
      const d = new Deck({
        config: createDefaultConfig({
          id: `dk39-${caps.allowExport}-${caps.allowShare}`,
          widgets: [
            {
              id: 't1',
              type: 'table',
              title: 'Sales Table',
              position: { x: 0, y: 0, w: 6, h: 4 },
              query: { datasetId: 'sales' },
              options: { exportable: true },
            },
            {
              id: 'ch1',
              type: 'chart',
              title: 'Sales Chart',
              position: { x: 6, y: 0, w: 6, h: 4 },
              query: { datasetId: 'sales', groupBy: ['region'], aggregations: [{ field: 'amount', op: 'sum', as: 'total' }] },
              options: { xField: 'region', yField: 'total' },
            },
          ],
        }),
        datasets: [{ id: 'sales', rows: [{ region: 'North', amount: 100 }] }],
        enableExplain: true,
        capabilities: caps,
      });
      d.mount(host);
      d.explainWidgetMetric('ch1');
      const snapshot = {
        hasTableCsv: Boolean(host.querySelector('[data-pt-export-csv="true"]')),
        hasChartExportBar: Boolean(host.querySelector('.pd-chart-export-bar')),
        hasExplainShare: Boolean(host.querySelector('[data-pd-explain-share="true"]')),
      };
      d.destroy();
      host.innerHTML = '';
      return snapshot;
    };

    const dk39BothOff = inspectCaps({ allowExport: false, allowShare: false });
    const dk39ExportOffOnly = inspectCaps({ allowExport: false, allowShare: true });
    const dk39ShareOffOnly = inspectCaps({ allowExport: true, allowShare: false });

    host.remove();

    return {
      dk32ErrorText,
      dk32SaveAfterCrash,
      dk32SiblingText,
      dk32RecoveredText,
      dk32RecoveredHasError,
      dk32DestroyCount,
      dk33ValidationCalls,
      dk33InitialError,
      dk33MountedText,
      dk33DestroyAfterInvalid1,
      dk33InvalidAgainError,
      dk33DestroyAfterInvalid2,
      dk33RemountedText,
      dk34Threw,
      dk34Width,
      dk34Serializable,
      dk34SaveStatus,
      dk37BeforeC1,
      dk37BeforeC2,
      dk37AfterC1,
      dk37AfterC2,
      dk37ResetC1,
      dk38Mode,
      dk38HasEditBand,
      dk38HasAddBtn,
      dk38HostWidgetRendered,
      dk39BothOff,
      dk39ExportOffOnly,
      dk39ShareOffOnly,
    };
  });

  // DK32
  expect(result.dk32ErrorText).toContain('Update exploded');
  expect(result.dk32SaveAfterCrash).toBe('dirty');
  expect(result.dk32SiblingText).toBe('Sibling 2');
  expect(result.dk32RecoveredHasError).toBe(false);
  expect(result.dk32RecoveredText).toBe('Mounted: Recovered');
  expect(result.dk32DestroyCount).toBe(2); // once on crash, once on deck destroy

  // DK33
  expect(result.dk33ValidationCalls).toBeGreaterThanOrEqual(5);
  expect(result.dk33InitialError).toBe(true);
  expect(result.dk33MountedText).toBe('Token=alpha');
  expect(result.dk33DestroyAfterInvalid1).toBe(1);
  expect(result.dk33InvalidAgainError).toBe(true);
  expect(result.dk33DestroyAfterInvalid2).toBe(1);
  expect(result.dk33RemountedText).toBe('Token=beta');

  // DK34
  expect(result.dk34Threw).toBe(true);
  expect(result.dk34Width).toBe(4);
  expect(result.dk34Serializable).toBe(true);
  expect(result.dk34SaveStatus).toBe('clean');

  // DK37
  expect(result.dk37BeforeC1).toBe('1');
  expect(result.dk37BeforeC2).toBe('2');
  expect(result.dk37AfterC1).toBe('99');
  expect(result.dk37AfterC2).toBe('88');
  expect(result.dk37ResetC1).toBe('0');

  // DK38
  expect(result.dk38Mode).toBe('view');
  expect(result.dk38HasEditBand).toBe(false);
  expect(result.dk38HasAddBtn).toBe(false);
  expect(result.dk38HostWidgetRendered).toBe(true);

  // DK39
  expect(result.dk39BothOff).toEqual({
    hasTableCsv: false,
    hasChartExportBar: false,
    hasExplainShare: false,
  });
  expect(result.dk39ExportOffOnly).toEqual({
    hasTableCsv: false,
    hasChartExportBar: false,
    hasExplainShare: true,
  });
  expect(result.dk39ShareOffOnly).toEqual({
    hasTableCsv: true,
    hasChartExportBar: true,
    hasExplainShare: false,
  });

  expect(errors).toEqual([]);
});
