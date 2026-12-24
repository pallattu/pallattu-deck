import { expect, test } from '@playwright/test';

const PACKED_BASE = 'http://127.0.0.1:4179';

test('Deck review P2 (DK48-DK54): Web Component datasets/attrs, config dir/messages, refresh resolution, late registration, live callbacks, and cancelled resizes', async ({
  page,
}) => {
  const errors: string[] = [];
  page.on('pageerror', (err) => errors.push(err.message));
  page.on('console', (msg) => {
    if (msg.type() === 'error') errors.push(msg.text());
  });

  await page.goto(`${PACKED_BASE}/studio.html`);

  const result = await page.evaluate(async () => {
    const { Deck, createDefaultConfig, registerDeckElement } = await import('@pallattu/deck');
    registerDeckElement();

    const waitFrames = async (count = 3) => {
      for (let i = 0; i < count; i++) {
        await new Promise((r) => requestAnimationFrame(r));
      }
    };

    // 1. DK48 & DK49: Web Component dataset reconciliation and live dir/density attribute updates
    const el = document.createElement('pallattu-deck') as HTMLElement & {
      datasets: Array<{ id: string; rows: Array<Record<string, unknown>> }>;
      deck: InstanceType<typeof Deck> | null;
      config: unknown;
    };
    el.setAttribute('dir', 'rtl');
    el.setAttribute('density', 'compact');
    el.datasets = [{ id: 'ds-x', rows: [{ n: 1 }] }];
    document.body.appendChild(el);
    el.deck?.registerDataset({ id: 'ds-host', rows: [{ n: 2 }] });

    const dk49InitialDir = el.querySelector('.pd-root')?.getAttribute('dir');
    const dk49InitialDensity = el.deck?.exportConfig().density;

    // Replace property-owned datasets with [] -> ds-x removed, ds-host preserved
    el.datasets = [];
    const dk48AfterClear = {
      hasX: Boolean(el.deck?.getDataset('ds-x')),
      hasHost: Boolean(el.deck?.getDataset('ds-host')),
    };

    // Live dir change + density attribute removal
    el.setAttribute('dir', 'ltr');
    el.removeAttribute('density');
    const dk49AfterAttrChange = {
      dir: el.querySelector('.pd-root')?.getAttribute('dir'),
      density: el.deck?.exportConfig().density,
    };

    // Programmatic density edit survives disconnect/reconnect even though attribute is absent/different
    el.setAttribute('density', 'compact');
    el.deck?.setDensity('spacious');
    el.remove();
    document.body.appendChild(el);
    const dk49AfterReconnect = {
      density: el.deck?.exportConfig().density,
      hasXAfterReconnect: Boolean(el.deck?.getDataset('ds-x')),
    };
    el.remove();

    // 2. DK50: Loaded config dir + messages apply live; host overrides take precedence
    const host = document.createElement('div');
    host.style.width = '1000px';
    document.body.appendChild(host);
    const d50 = new Deck({
      config: createDefaultConfig({
        id: 'dk50',
        dir: 'rtl',
        messages: { editDashboard: 'Custom Edit' },
      }),
    });
    d50.mount(host);
    const dk50Dir = host.querySelector('.pd-root')?.getAttribute('dir');
    const dk50BtnText = host.querySelector('[data-pd-focus-key="mode"]')?.textContent;
    d50.destroy();
    host.innerHTML = '';

    // 3. DK51: refreshWidget resolves effective conditional presentation title matching normal render
    const receivedTitles: string[] = [];
    const d51 = new Deck({
      config: createDefaultConfig({
        id: 'dk51',
        parameters: [{ id: 'metric', label: 'Metric', type: 'string', options: [{ label: 'Rev', value: 'rev' }], defaultValue: 'rev' }],
        widgets: [
          {
            id: 'cond-w',
            type: 'cond-widget',
            title: 'Base Title',
            position: { x: 0, y: 0, w: 6, h: 2 },
            conditionalPresentation: [
              {
                id: 'rev-style',
                when: { parameterId: 'metric', operator: 'eq', value: 'rev' },
                title: 'Effective Revenue',
              },
            ],
          },
        ],
      }),
      widgets: [
        {
          type: 'cond-widget',
          label: 'Conditional',
          mount({ widget }) {
            receivedTitles.push(`mount:${widget.title}`);
            return {
              update(next) {
                receivedTitles.push(`update:${next.title}`);
              },
            };
          },
        },
      ],
    });
    d51.mount(host);
    d51.refreshWidget('cond-w');
    d51.destroy();
    host.innerHTML = '';

    // 4. DK52: Late widget registration mounts unknown cards, preserves neighbor state, and doesn't remount void widgets
    let voidMountCount = 0;
    const d52 = new Deck({
      config: createDefaultConfig({
        id: 'dk52',
        widgets: [
          { id: 'late', type: 'late-widget', title: 'Late', position: { x: 0, y: 0, w: 6, h: 2 } },
          { id: 'neighbor', type: 'state-widget', title: 'Neighbor', position: { x: 6, y: 0, w: 3, h: 2 } },
          { id: 'void-w', type: 'void-widget', title: 'Void', position: { x: 9, y: 0, w: 3, h: 2 } },
        ],
      }),
      widgets: [
        {
          type: 'state-widget',
          label: 'Stateful',
          mount({ container }) {
            let n = 7;
            const span = document.createElement('span');
            span.className = 'neighbor-state';
            span.textContent = String(n);
            container.appendChild(span);
            return {
              getState: () => ({ n }),
              setState: (s) => { n = Number(s.n ?? 0); span.textContent = String(n); },
            };
          },
        },
        {
          type: 'void-widget',
          label: 'Void',
          mount({ container }) {
            voidMountCount += 1;
            container.textContent = 'Void OK';
          },
        },
      ],
    });
    d52.mount(host);
    const dk52UnknownBefore = Boolean(host.querySelector('.pd-widget-unknown'));
    d52.registerWidget({
      type: 'late-widget',
      label: 'Late',
      mount({ container }) {
        container.textContent = 'Late Mounted';
      },
    });
    const dk52LateText = host.querySelector('[data-widget-id="late"] .pd-widget-body')?.textContent;
    const dk52NeighborText = host.querySelector('.neighbor-state')?.textContent;
    d52.destroy();
    host.innerHTML = '';

    // 5. DK53: Mounted widget callbacks read current renamed title and updated datasetId
    let capturedEmitFilter: ((r: { field: string; operator: 'eq'; value: string } | null) => void) | null = null;
    let capturedEmitDrill: ((d: { field: string; value: string }) => void) | null = null;
    let lastDrillEvent: { widgetId: string; datasetId?: string } | null = null;
    const d53 = new Deck({
      config: createDefaultConfig({
        id: 'dk53',
        widgets: [
          { id: 'w-live', type: 'cb-widget', title: 'Orders', datasetId: 'ds-1', position: { x: 0, y: 0, w: 6, h: 2 } },
        ],
      }),
      datasets: [
        { id: 'ds-1', rows: [{ region: 'North' }] },
        { id: 'ds-2', rows: [{ region: 'South' }] },
      ],
      onDrillThrough: (ev) => {
        lastDrillEvent = { widgetId: ev.widgetId, datasetId: ev.datasetId };
      },
      widgets: [
        {
          type: 'cb-widget',
          label: 'Callback Test',
          mount({ emitFilter, emitDrillThrough }) {
            capturedEmitFilter = emitFilter;
            capturedEmitDrill = emitDrillThrough ?? null;
          },
        },
      ],
    });
    d53.mount(host);
    d53.updateWidget('w-live', { title: 'Orders Q4', datasetId: 'ds-2' });
    capturedEmitFilter?.({ field: 'region', operator: 'eq', value: 'South' });
    capturedEmitDrill?.({ field: 'region', value: 'South' });
    const emittedFilter = d53.exportConfig().filters[0];
    d53.destroy();
    host.innerHTML = '';

    // 6. DK54: Queued expand resize frame is cancelled when destroyed before next animation frame
    let resizeCallsAfterDestroy = 0;
    let destroyed = false;
    const d54 = new Deck({
      config: createDefaultConfig({
        id: 'dk54',
        widgets: [{ id: 'r1', type: 'resize-widget', title: 'R1', position: { x: 0, y: 0, w: 6, h: 2 } }],
      }),
      widgets: [
        {
          type: 'resize-widget',
          label: 'Resize Test',
          mount() {
            return {
              resize() {
                if (destroyed) resizeCallsAfterDestroy += 1;
              },
              destroy() {
                destroyed = true;
              },
            };
          },
        },
      ],
    });
    d54.mount(host);
    d54.toggleExpandWidget('r1');
    d54.destroy();
    await waitFrames(3);
    host.remove();

    return {
      dk49InitialDir,
      dk49InitialDensity,
      dk48AfterClear,
      dk49AfterAttrChange,
      dk49AfterReconnect,
      dk50Dir,
      dk50BtnText,
      receivedTitles,
      dk52UnknownBefore,
      dk52LateText,
      dk52NeighborText,
      voidMountCount,
      emittedFilterLabel: emittedFilter?.provenance?.label,
      emittedFilterDs: emittedFilter?.datasetId,
      lastDrillEvent,
      resizeCallsAfterDestroy,
    };
  });

  expect(result.dk49InitialDir).toBe('rtl');
  expect(result.dk49InitialDensity).toBe('compact');
  expect(result.dk48AfterClear).toEqual({ hasX: false, hasHost: true });
  expect(result.dk49AfterAttrChange).toEqual({ dir: 'ltr', density: undefined });
  expect(result.dk49AfterReconnect).toEqual({ density: 'spacious', hasXAfterReconnect: false });
  expect(result.dk50Dir).toBe('rtl');
  expect(result.dk50BtnText).toBe('Custom Edit');
  expect(result.receivedTitles).toEqual([
    'mount:Effective Revenue',
    'update:Effective Revenue',
  ]);
  expect(result.dk52UnknownBefore).toBe(true);
  expect(result.dk52LateText).toBe('Late Mounted');
  expect(result.dk52NeighborText).toBe('7');
  expect(result.voidMountCount).toBe(1);
  expect(result.emittedFilterLabel).toBe('Orders Q4');
  expect(result.emittedFilterDs).toBe('ds-2');
  expect(result.lastDrillEvent).toEqual({ widgetId: 'w-live', datasetId: 'ds-2' });
  expect(result.resizeCallsAfterDestroy).toBe(0);
  expect(errors).toEqual([]);
});
