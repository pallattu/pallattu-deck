import { readFileSync } from 'node:fs';
import { expect, test } from '@playwright/test';

const DEV_URL = 'http://127.0.0.1:4173';

test.describe('Flow Visual Editor (@pallattu/flow/editor)', () => {
  test('embeds standalone without Deck or Studio CSS and renders light/dark themes cleanly', async ({
    page,
  }) => {
    const consoleErrors: string[] = [];
    const pageErrors: string[] = [];
    page.on('console', (msg) => {
      if (msg.type() === 'error') consoleErrors.push(msg.text());
    });
    page.on('pageerror', (err) => pageErrors.push(err.message));

    await page.goto(DEV_URL);
    const hasDeckCss = await page.evaluate(async () => {
      const { PallattuFlowEditor } = await import('/packages/flow/src/entries/editor.ts');
      document.head.querySelectorAll('link[rel="stylesheet"], style').forEach((el) => el.remove());
      document.body.innerHTML = '<div id="standalone-editor-host" style="width:1100px;height:680px;"></div>';

      const editor = new PallattuFlowEditor(document.getElementById('standalone-editor-host')!, {
        theme: 'light',
        direction: 'LR',
        initialDsl: 'flow LR\ningest(CSV Ingest)::source --> store[(Warehouse)]::db',
      });
      (window as unknown as { __flowEditor?: unknown }).__flowEditor = editor;

      return {
        hasDeckRoot: Boolean(document.querySelector('.pd-root')),
        hasDeckStyles: Boolean(document.getElementById('pallattu-deck-styles')),
        hasEditorStyles: Boolean(document.getElementById('pallattu-flow-editor-styles')),
        hasFlowStyles: Boolean(document.getElementById('pallattu-flow-styles')),
      };
    });

    expect(hasDeckCss.hasDeckRoot).toBe(false);
    expect(hasDeckCss.hasDeckStyles).toBe(false);
    expect(hasDeckCss.hasEditorStyles).toBe(true);
    expect(hasDeckCss.hasFlowStyles).toBe(true);

    await expect(page.locator('.pfe-root')).toHaveAttribute('data-theme', 'light');
    await expect(page.locator('.pfe-palette')).toBeVisible();
    await expect(page.locator('.pfe-inspector')).toBeVisible();
    await expect(page.locator('.pfe-dsl-pane')).toBeVisible();
    await expect(page.locator('.pf-node')).toHaveCount(2);

    await page.evaluate(() => {
      const editor = (window as unknown as { __flowEditor: { update: (o: unknown) => void } }).__flowEditor;
      editor.update({ theme: 'dark' });
    });
    await expect(page.locator('.pfe-root')).toHaveAttribute('data-theme', 'dark');
    await expect(page.locator('.pf-root')).toHaveAttribute('data-theme', 'dark');

    expect(consoleErrors).toEqual([]);
    expect(pageErrors).toEqual([]);
  });

  test('supports palette insertion via click, drag-and-drop, and keyboard with focus movement', async ({
    page,
  }) => {
    const consoleErrors: string[] = [];
    page.on('console', (msg) => {
      if (msg.type() === 'error') consoleErrors.push(msg.text());
    });

    await page.goto(DEV_URL);
    await page.evaluate(async () => {
      const { PallattuFlowEditor } = await import('/packages/flow/src/entries/editor.ts');
      document.body.innerHTML = '<div id="host" style="width:1100px;height:680px;"></div>';
      const editor = new PallattuFlowEditor(document.getElementById('host')!, {
        theme: 'light',
        initialDsl: 'flow LR\nstart([Start]) --> end((Done))',
      });
      (window as unknown as { __flowEditor?: unknown }).__flowEditor = editor;
    });

    // 1. Click palette item -> inserts node & focuses it
    await page.locator('[data-pfe-palette-id="shape-diamond"]').click();
    await expect(page.locator('.pf-node')).toHaveCount(3);
    const clickedFocusId = await page.evaluate(() =>
      document.activeElement?.getAttribute('data-node-id')
    );
    expect(clickedFocusId).toBeTruthy();

    // 2. Drag palette item onto canvas -> inserts node & focuses it
    const dragItem = page.locator('[data-pfe-palette-id="icon-cache"]');
    const canvasHost = page.locator('[data-pfe-canvas-host="true"]');
    await dragItem.dragTo(canvasHost, { targetPosition: { x: 260, y: 180 } });
    await expect(page.locator('.pf-node')).toHaveCount(4);
    const draggedFocusId = await page.evaluate(() =>
      document.activeElement?.getAttribute('data-node-id')
    );
    expect(draggedFocusId).toBeTruthy();
    expect(draggedFocusId).not.toBe(clickedFocusId);

    // 3. Keyboard insertion via Enter -> inserts node & moves focus directly to inserted node
    const gatewayPaletteBtn = page.locator('[data-pfe-palette-id="icon-gateway"]');
    await gatewayPaletteBtn.focus();
    await page.keyboard.press('Enter');
    await expect(page.locator('.pf-node')).toHaveCount(5);
    const kbFocus = await page.evaluate(() => ({
      isPfNode: document.activeElement?.classList.contains('pf-node') ?? false,
      nodeId: document.activeElement?.getAttribute('data-node-id') ?? '',
      label: document.activeElement?.querySelector('.pf-node-title')?.textContent ?? '',
    }));
    expect(kbFocus.isPfNode).toBe(true);
    expect(kbFocus.label).toContain('API Gateway');

    expect(consoleErrors).toEqual([]);
  });

  test('renders context-relevant live property inspector for nodes and relationship cardinality', async ({
    page,
  }) => {
    await page.goto(DEV_URL);
    await page.evaluate(async () => {
      const { PallattuFlowEditor } = await import('/packages/flow/src/entries/editor.ts');
      document.body.innerHTML = '<div id="host" style="width:1100px;height:680px;"></div>';
      new PallattuFlowEditor(document.getElementById('host')!, {
        theme: 'light',
        nodes: [
          { id: 'customers', label: 'Customers', x: 64, y: 120, shape: 'rounded' },
          { id: 'orders', label: 'Orders', x: 360, y: 120, shape: 'cylinder' },
        ],
        edges: [
          { id: 'e1', sourceNodeId: 'customers', targetNodeId: 'orders', label: 'places' },
        ],
      });
    });

    // No selection: shows direction/layout controls, hides node/edge inputs
    await expect(page.locator('[data-pfe-prop="direction"]')).toBeVisible();
    await expect(page.locator('[data-pfe-prop="cardinality"]')).toHaveCount(0);

    // Select node: shows label, shape, icon, color, stereotype; hides cardinality
    await page.locator('.pf-node[data-node-id="customers"]').click();
    await expect(page.locator('[data-pfe-prop="shape"]')).toBeVisible();
    await expect(page.locator('[data-pfe-prop="icon"]')).toBeVisible();
    await expect(page.locator('[data-pfe-prop="stereotype"]')).toBeVisible();
    await expect(page.locator('[data-pfe-prop="cardinality"]')).toHaveCount(0);

    await page.locator('[data-pfe-prop="label"]').fill('Accounts');
    await page.locator('[data-pfe-prop="shape"]').selectOption('hexagon');
    await page.locator('[data-pfe-prop="icon"]').selectOption('user');
    await page.locator('[data-pfe-color="#2563eb"]').click();
    await page.locator('[data-pfe-prop="stereotype"]').fill('aggregate');

    const updatedNode = page.locator('.pf-node[data-node-id="customers"]');
    await expect(updatedNode.locator('.pf-node-title')).toHaveText('Accounts');
    await expect(updatedNode).toHaveAttribute('data-shape', 'hexagon');
    await expect(updatedNode.locator('.pf-node-icon')).toBeVisible();
    await expect(updatedNode.locator('.pf-node-stereotype')).toHaveText('<<aggregate>>');

    // Select edge: shows cardinality/markers, hides node shape/icon/stereotype
    const edgeEl = page.locator('.pf-edge-group[data-edge-id="e1"]');
    await edgeEl.focus();
    await page.keyboard.press('Enter');
    await expect(page.locator('[data-pfe-prop="cardinality"]')).toBeVisible();
    await expect(page.locator('[data-pfe-prop="shape"]')).toHaveCount(0);

    await page.locator('[data-pfe-prop="cardinality"]').selectOption('one-to-zero-or-many');
    await expect(page.locator('[data-pfe-prop="markerStart"]')).toHaveValue('one');
    await expect(page.locator('[data-pfe-prop="markerEnd"]')).toHaveValue('zeroOrMany');

    const dslText = await page.locator('[data-pfe-dsl-input="true"]').inputValue();
    expect(dslText).toContain('||--o{');
    expect(dslText).toContain('Accounts');
  });

  test('synchronizes canvas and DSL bidirectionally and preserves last valid diagram on parse errors', async ({
    page,
  }) => {
    await page.goto(DEV_URL);
    await page.evaluate(async () => {
      const { PallattuFlowEditor } = await import('/packages/flow/src/entries/editor.ts');
      document.body.innerHTML = '<div id="host" style="width:1100px;height:680px;"></div>';
      new PallattuFlowEditor(document.getElementById('host')!, {
        theme: 'light',
        dslSyncDebounceMs: 50,
        nodes: [
          { id: 'api', label: 'API Gateway', x: 80, y: 128, color: '#2563eb', icon: 'gateway' },
          { id: 'db', label: 'Primary DB', x: 352, y: 128, shape: 'cylinder', color: '#0891b2' },
        ],
        edges: [{ id: 'e1', sourceNodeId: 'api', targetNodeId: 'db', label: 'reads' }],
      });
    });

    const dslInput = page.locator('[data-pfe-dsl-input="true"]');
    const errorBanner = page.locator('[data-pfe-dsl-error="true"]');
    const statusBadge = page.locator('[data-pfe-dsl-status="true"]');

    // Edit DSL text: rename node and add a third node
    await dslInput.fill('flow LR\napi(Edge Gateway) -->|queries| db[(Primary DB)]\napi --> cache[(Redis)]');
    await expect(page.locator('.pf-node')).toHaveCount(3);
    await expect(page.locator('.pf-node[data-node-id="api"] .pf-node-title')).toHaveText('Edge Gateway');

    // Visual-only properties (x/y and icon) preserved across text edit
    const apiMeta = await page.evaluate(() => {
      const el = document.querySelector('.pf-node[data-node-id="api"]') as HTMLElement | null;
      return {
        left: el ? parseFloat(el.style.left) : -1,
        hasIcon: Boolean(el?.querySelector('.pf-node-icon')),
      };
    });
    expect(apiMeta.left).toBe(80);
    expect(apiMeta.hasIcon).toBe(true);

    // Enter broken DSL syntax -> error banner displays, canvas preserves 3 valid nodes
    await dslInput.fill('flow LR\napi ---> @@@invalid');
    await expect(errorBanner).toBeVisible();
    await expect(statusBadge).toHaveAttribute('data-state', 'error');
    await expect(page.locator('.pf-node')).toHaveCount(3);
    await expect(page.locator('.pf-node[data-node-id="api"] .pf-node-title')).toHaveText('Edge Gateway');

    // Fix DSL syntax -> error clears and canvas updates
    await dslInput.fill('flow LR\napi(Restored Gateway) -->|queries| db[(Primary DB)]\napi --> cache[(Redis)]');
    await expect(errorBanner).toBeHidden();
    await expect(statusBadge).toHaveAttribute('data-state', 'synced');
    await expect(page.locator('.pf-node[data-node-id="api"] .pf-node-title')).toHaveText('Restored Gateway');
  });

  test('supports full keyboard workflow: insert, edit in inspector & DSL, undo, redo, and export SVG', async ({
    page,
  }) => {
    const consoleErrors: string[] = [];
    page.on('console', (msg) => {
      if (msg.type() === 'error') consoleErrors.push(msg.text());
    });

    await page.goto(DEV_URL);
    await page.evaluate(async () => {
      const { PallattuFlowEditor } = await import('/packages/flow/src/entries/editor.ts');
      document.body.innerHTML = '<div id="host" style="width:1100px;height:680px;"></div>';
      new PallattuFlowEditor(document.getElementById('host')!, {
        theme: 'light',
        dslSyncDebounceMs: 30,
        initialDsl: 'flow LR\nintake(Intake) --> warehouse[(Warehouse)]',
      });
    });

    // 1. Insert node via keyboard Enter on palette item and confirm focus moved to new node
    const servicePaletteBtn = page.locator('[data-pfe-palette-id="shape-hexagon"]');
    await servicePaletteBtn.focus();
    await page.keyboard.press('Enter');
    await expect(page.locator('.pf-node')).toHaveCount(3);
    const insertedId = await page.evaluate(() => document.activeElement?.getAttribute('data-node-id') ?? '');
    expect(insertedId).toBeTruthy();

    // 2. Edit inserted node label via keyboard in Inspector
    const labelInput = page.locator('[data-pfe-prop="label"]');
    await labelInput.focus();
    await labelInput.fill('Enricher');
    await expect(page.locator(`.pf-node[data-node-id="${insertedId}"] .pf-node-title`)).toHaveText('Enricher');
    await expect(page.locator('[data-pfe-dsl-input="true"]')).toHaveValue(/Enricher/);

    // 3. Edit diagram in DSL textarea via keyboard + Ctrl+Enter
    const dslInput = page.locator('[data-pfe-dsl-input="true"]');
    await dslInput.focus();
    await dslInput.fill(`flow LR
intake(Intake) --> warehouse[(Warehouse)]
${insertedId}{{Enricher}} --> warehouse`);
    await page.keyboard.press('ControlOrMeta+Enter');
    await expect(page.locator('.pf-edge-group')).toHaveCount(2);

    // 4. Undo twice via keyboard on Undo toolbar button (reverts DSL edge edit, then inspector label edit)
    const undoBtn = page.locator('[data-pfe-action="undo"]');
    const redoBtn = page.locator('[data-pfe-action="redo"]');
    await undoBtn.focus();
    await page.keyboard.press('Enter');
    await expect(page.locator('.pf-edge-group')).toHaveCount(1);
    await page.keyboard.press('Enter');
    await expect(page.locator(`.pf-node[data-node-id="${insertedId}"] .pf-node-title`)).toHaveText('Service');

    // 5. Redo twice via keyboard on Redo toolbar button
    await redoBtn.focus();
    await page.keyboard.press('Enter');
    await expect(page.locator(`.pf-node[data-node-id="${insertedId}"] .pf-node-title`)).toHaveText('Enricher');
    await page.keyboard.press('Enter');
    await expect(page.locator('.pf-edge-group')).toHaveCount(2);

    // 6. Export resulting diagram by keyboard and inspect downloaded SVG content
    const exportBtn = page.locator('[data-pfe-action="export-svg"]');
    await exportBtn.focus();
    const downloadPromise = page.waitForEvent('download');
    await page.keyboard.press('Enter');
    const download = await downloadPromise;
    expect(download.suggestedFilename()).toBe('pallattu-flow.svg');
    const downloadedPath = await download.path();
    expect(downloadedPath).toBeTruthy();
    const svgContent = readFileSync(downloadedPath!, 'utf8');
    expect(svgContent).toContain('<svg');
    expect(svgContent).toContain('Enricher');
    expect(svgContent).toContain('Warehouse');

    expect(consoleErrors).toEqual([]);
  });
});
