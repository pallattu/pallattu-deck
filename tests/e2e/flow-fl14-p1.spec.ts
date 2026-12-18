import { expect, test } from '@playwright/test';

const DEV_URL = 'http://127.0.0.1:4173';

test.describe('Flow FL14 P1 Accessibility, High Zoom, and Lock Regressions', () => {
  test('FL14.1: eliminates nested buttons and exposes ER fields, cardinality, ports, sequence order, and SVG descriptions', async ({
    page,
  }) => {
    const consoleErrors: string[] = [];
    page.on('console', (msg) => {
      if (msg.type() === 'error') consoleErrors.push(msg.text());
    });

    await page.goto(DEV_URL);

    // 1. ER Diagram with typed capacity-bounded ports and cardinality markers
    await page.evaluate(async () => {
      const { PallattuFlow } = await import('/packages/flow/src/index.ts');
      document.body.innerHTML = '<div id="er-host" style="width:820px;height:460px;"></div>';
      const flow = new PallattuFlow(document.getElementById('er-host')!, {
        nodes: [
          {
            id: 'customer',
            label: 'Customer',
            shape: 'entity',
            x: 40,
            y: 80,
            fields: [
              { name: 'id', type: 'uuid', key: 'PK' },
              { name: 'email', type: 'text', key: 'UK' },
            ],
            ports: [
              { id: 'out-orders', label: 'Orders', direction: 'out', dataType: 'fk', maxConnections: 2 },
            ],
          },
          {
            id: 'order',
            label: 'Order',
            shape: 'entity',
            x: 340,
            y: 80,
            fields: [
              { name: 'id', type: 'uuid', key: 'PK' },
              { name: 'customer_id', type: 'uuid', key: 'FK' },
            ],
            ports: [
              { id: 'in-customer', label: 'Customer Ref', direction: 'in', dataType: 'fk', maxConnections: 1 },
            ],
          },
        ],
        edges: [
          {
            id: 'rel1',
            sourceNodeId: 'customer',
            sourcePortId: 'out-orders',
            targetNodeId: 'order',
            targetPortId: 'in-customer',
            label: 'places',
            markerStart: 'one',
            markerEnd: 'zeroOrMany',
            sourceLabel: '1',
            targetLabel: '0..*',
          },
        ],
      });
      (window as unknown as { __erFlow?: unknown }).__erFlow = flow;
    });

    // Zero nested interactive controls inside buttons
    const nestedCount = await page.evaluate(
      () => document.querySelectorAll('[role="button"] button, button [role="button"]').length
    );
    expect(nestedCount).toBe(0);

    // Rich ARIA labels on node, port, and relationship edge
    await expect(page.locator('.pf-node[data-node-id="customer"]')).toHaveAttribute(
      'aria-label',
      /Customer.*Fields: PK id uuid, UK email text/
    );
    await expect(
      page.locator('.pf-port[data-node-id="customer"][data-port-id="out-orders"]')
    ).toHaveAttribute('aria-label', /out port Orders, on Customer, type fk, max 2 connections/);
    await expect(page.locator('.pf-edge-group[data-edge-id="rel1"]')).toHaveAttribute(
      'aria-label',
      /places: Connection from Customer \(out port Orders, type fk, one \(1\)\) to Order \(in port Customer Ref, type fk, zero or many \(0\.\.\*\)\)/
    );

    // Open navigable text view via keyboard
    const tvBtn = page.locator('.pf-toolbar button[data-action="toggle-text-view"]');
    await tvBtn.focus();
    await page.keyboard.press('Enter');
    await expect(tvBtn).toHaveAttribute('aria-pressed', 'true');
    await expect(page.locator('.pf-text-view')).toBeVisible();
    await expect(page.locator('.pf-text-view')).toContainText('FK customer_id uuid');
    await expect(page.locator('.pf-text-view')).toContainText('zero or many (0..*)');

    // Activating an outline item selects and focuses the node on canvas
    const outlineOrderBtn = page.locator('.pf-text-view button[data-pf-outline-node="order"]');
    await outlineOrderBtn.focus();
    await page.keyboard.press('Enter');
    await expect(page.locator('.pf-node[data-node-id="order"]')).toBeFocused();
    await expect(page.locator('.pf-node[data-node-id="order"]')).toHaveAttribute('data-selected', 'true');

    const erSvg = await page.evaluate(() =>
      (window as unknown as { __erFlow: { exportSvg: () => string } }).__erFlow.exportSvg()
    );
    expect(erSvg).toContain('<title id="pf-svg-title">Flow graph</title>');
    expect(erSvg).toContain('<desc id="pf-svg-desc">Flow diagram (left to right) with 2 nodes, 1 connection');

    // 2. Specialized Sequence diagram ordered text view + SVG desc
    await page.evaluate(async () => {
      const { PallattuFlow } = await import('/packages/flow/src/index.ts');
      document.body.innerHTML = '<div id="seq-host" style="width:820px;height:460px;"></div>';
      const seqFlow = new PallattuFlow(document.getElementById('seq-host')!, {
        nodes: [],
        edges: [],
        sequence: {
          participants: [
            { id: 'client', label: 'Browser', kind: 'actor' },
            { id: 'api', label: 'Gateway API', kind: 'service' },
          ],
          messages: [
            { id: 'm1', from: 'client', to: 'api', label: 'POST /checkout', style: 'sync' },
            { id: 'm2', from: 'api', to: 'client', label: '202 Accepted', style: 'reply' },
          ],
        },
      });
      (window as unknown as { __seqFlow?: unknown }).__seqFlow = seqFlow;
    });

    const seqTvBtn = page.locator('.pf-toolbar button[data-action="toggle-text-view"]');
    await seqTvBtn.focus();
    await page.keyboard.press('Space');
    await expect(page.locator('.pf-text-view')).toBeVisible();
    const seqItems = page.locator('.pf-text-view ol li');
    await expect(seqItems).toHaveCount(4);
    await expect(seqItems.nth(2)).toContainText('1. Browser to Gateway API (synchronous call): POST /checkout');
    await expect(seqItems.nth(3)).toContainText('2. Gateway API to Browser (reply): 202 Accepted');

    await seqItems.nth(2).focus();
    await expect(seqItems.nth(2)).toBeFocused();

    const seqSvg = await page.evaluate(() =>
      (window as unknown as { __seqFlow: { exportSvg: () => string } }).__seqFlow.exportSvg()
    );
    expect(seqSvg).toContain('<title id="pf-svg-title">Flow sequence diagram</title>');
    expect(seqSvg).toContain('<desc id="pf-svg-desc">Sequence diagram with 2 participants and 2 messages.');

    expect(consoleErrors).toEqual([]);
  });

  test('FL14.2: supports keyboard pan, focus auto-scroll, non-drag move, large non-overlapping ports, and reduced motion at 200% zoom', async ({
    page,
  }) => {
    const consoleErrors: string[] = [];
    page.on('console', (msg) => {
      if (msg.type() === 'error') consoleErrors.push(msg.text());
    });

    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.goto(DEV_URL);

    // Mount standalone Flow at 200% zoom in light mode with animated edge and adjacent ports
    await page.evaluate(async () => {
      const { PallattuFlow } = await import('/packages/flow/src/index.ts');
      document.body.innerHTML = '<div id="zoom-host" style="width:640px;height:400px;"></div>';
      const flow = new PallattuFlow(document.getElementById('zoom-host')!, {
        theme: 'light',
        viewport: { x: 0, y: 0, zoom: 2 },
        gridSize: 16,
        nodes: [
          {
            id: 'a',
            label: 'Alpha',
            x: 40,
            y: 40,
            ports: [
              { id: 'single-out', label: 'Single', direction: 'out', side: 'right' },
              { id: 'in-1', label: 'In 1', direction: 'in', side: 'left' },
              { id: 'in-2', label: 'In 2', direction: 'in', side: 'left' },
            ],
          },
          {
            id: 'far',
            label: 'Far Node',
            x: 900,
            y: 360,
          },
        ],
        edges: [{ id: 'e1', sourceNodeId: 'a', targetNodeId: 'far', animated: true }],
      });
      (window as unknown as { __zoomFlow?: unknown }).__zoomFlow = flow;
    });

    // Reduced motion disables animated dash keyframes
    const animName = await page
      .locator('.pf-edge-group[data-edge-id="e1"] .pf-edge-path')
      .evaluate((el) => getComputedStyle(el).animationName);
    expect(animName).toBe('none');

    // Port hit target dimensions: single port >= 24px (at 2x zoom >= 48px CSS box), adjacent side ports do not overlap
    const portMetrics = await page.evaluate(() => {
      const single = document
        .querySelector('.pf-port[data-node-id="a"][data-port-id="single-out"]')!
        .getBoundingClientRect();
      const p1 = document
        .querySelector('.pf-port[data-node-id="a"][data-port-id="in-1"]')!
        .getBoundingClientRect();
      const p2 = document
        .querySelector('.pf-port[data-node-id="a"][data-port-id="in-2"]')!
        .getBoundingClientRect();
      return {
        singleWidth: single.width,
        singleHeight: single.height,
        p1,
        p2,
      };
    });
    expect(portMetrics.singleWidth).toBeGreaterThanOrEqual(47);
    expect(portMetrics.singleHeight).toBeGreaterThanOrEqual(47);
    // Non-overlapping along shared left side
    expect(Math.min(portMetrics.p1.bottom, portMetrics.p2.bottom)).toBeLessThanOrEqual(
      Math.max(portMetrics.p1.top, portMetrics.p2.top) + 1
    );

    // Keyboard panning via ArrowRight when nothing selected
    await page.locator('.pf-viewport').focus();
    const vpBeforePan = await page.evaluate(
      () => (window as unknown as { __zoomFlow: { getState: () => { viewport: { x: number; y: number } } } }).__zoomFlow.getState().viewport
    );
    await page.keyboard.press('ArrowRight');
    const vpAfterPan = await page.evaluate(
      () => (window as unknown as { __zoomFlow: { getState: () => { viewport: { x: number; y: number } } } }).__zoomFlow.getState().viewport
    );
    expect(vpAfterPan.x).toBeLessThan(vpBeforePan.x);

    // Focusing an off-screen node auto-pans it into the visible viewport
    const farNode = page.locator('.pf-node[data-node-id="far"]');
    await farNode.focus();
    const farInView = await page.evaluate(() => {
      const vp = document.querySelector('.pf-viewport')!.getBoundingClientRect();
      const n = document.querySelector('.pf-node[data-node-id="far"]')!.getBoundingClientRect();
      return n.left >= vp.left && n.right <= vp.right && n.top >= vp.top && n.bottom <= vp.bottom;
    });
    expect(farInView).toBe(true);

    // Select farNode and test Alt+ArrowLeft panning while node remains selected
    await page.keyboard.press('Enter');
    const beforeAltPan = await page.evaluate(
      () => (window as unknown as { __zoomFlow: { getState: () => { viewport: { x: number } } } }).__zoomFlow.getState().viewport.x
    );
    await page.keyboard.press('Alt+ArrowLeft');
    const afterAltPan = await page.evaluate(
      () => (window as unknown as { __zoomFlow: { getState: () => { viewport: { x: number } } } }).__zoomFlow.getState().viewport.x
    );
    expect(afterAltPan).toBeGreaterThan(beforeAltPan);

    // Non-drag move via single-click .pf-node-controls buttons (light + dark themes)
    const beforeMoveX = await page.evaluate(
      () => (window as unknown as { __zoomFlow: { getState: () => { nodes: Array<{ id: string; x: number }> } } }).__zoomFlow.getState().nodes.find((n) => n.id === 'far')!.x
    );
    await page.locator('.pf-node-controls button[data-move-dir="right"]').click();
    const afterMoveX = await page.evaluate(
      () => (window as unknown as { __zoomFlow: { getState: () => { nodes: Array<{ id: string; x: number }> } } }).__zoomFlow.getState().nodes.find((n) => n.id === 'far')!.x
    );
    expect(afterMoveX).toBe(beforeMoveX + 16);

    // Check dark theme + editor inspector X/Y & Move controls at 200% zoom
    await page.evaluate(async () => {
      const { PallattuFlowEditor } = await import('/packages/flow/src/entries/editor.ts');
      document.body.innerHTML = '<div id="ed-host" style="width:960px;height:520px;"></div>';
      const editor = new PallattuFlowEditor(document.getElementById('ed-host')!, {
        theme: 'dark',
        viewport: { x: 0, y: 0, zoom: 2 },
        nodes: [{ id: 'n1', label: 'Dark Node', x: 64, y: 64 }],
        edges: [],
      });
      editor.getFlow().selectNodes(['n1']);
      (window as unknown as { __ed?: unknown }).__ed = editor;
    });

    await page.locator('[data-pfe-move="down"]').click();
    await expect(page.locator('[data-pfe-prop="y"]')).toHaveValue('80');

    expect(consoleErrors).toEqual([]);
  });

  test('FL14.3: preserves locked nodes on autoLayout, mixed selections, inspector lock toggle, and DSL edits', async ({
    page,
  }) => {
    const consoleErrors: string[] = [];
    page.on('console', (msg) => {
      if (msg.type() === 'error') consoleErrors.push(msg.text());
    });

    await page.goto(DEV_URL);
    await page.evaluate(async () => {
      const { PallattuFlowEditor } = await import('/packages/flow/src/entries/editor.ts');
      document.body.innerHTML = '<div id="lock-host" style="width:1100px;height:660px;"></div>';
      const editor = new PallattuFlowEditor(document.getElementById('lock-host')!, {
        theme: 'light',
        nodes: [
          { id: 'pin', label: 'Pinned', x: 128, y: 64, locked: true },
          { id: 'a', label: 'Alpha', x: 400, y: 240 },
          { id: 'b', label: 'Beta', x: 560, y: 240 },
        ],
        edges: [
          { id: 'e1', sourceNodeId: 'pin', targetNodeId: 'a' },
          { id: 'e2', sourceNodeId: 'a', targetNodeId: 'b' },
        ],
      });
      (window as unknown as { __lockEditor?: unknown }).__lockEditor = editor;
    });

    // Auto Layout keeps locked node at (128, 64)
    await page.locator('[data-pfe-action="auto-layout"]').click();
    const afterLayout = await page.evaluate(() => {
      const nodes = (
        window as unknown as {
          __lockEditor: { getState: () => { nodes: Array<{ id: string; x: number; y: number }> } };
        }
      ).__lockEditor.getState().nodes;
      return {
        pin: nodes.find((n) => n.id === 'pin')!,
        a: nodes.find((n) => n.id === 'a')!,
      };
    });
    expect({ x: afterLayout.pin.x, y: afterLayout.pin.y }).toEqual({ x: 128, y: 64 });
    expect({ x: afterLayout.a.x, y: afterLayout.a.y }).not.toEqual({ x: 400, y: 240 });

    // Mixed selection: move only moves unlocked node, Delete only removes unlocked node, undo restores both
    await page.evaluate(() => {
      const ed = (
        window as unknown as {
          __lockEditor: {
            getFlow: () => { selectNodes: (ids: string[]) => void };
          };
        }
      ).__lockEditor;
      ed.getFlow().selectNodes(['pin', 'a']);
    });
    await page.locator('.pf-node[data-node-id="a"]').focus();
    await page.keyboard.press('ArrowRight');
    const afterMixedMove = await page.evaluate(() => {
      const nodes = (
        window as unknown as {
          __lockEditor: { getState: () => { nodes: Array<{ id: string; x: number; y: number }> } };
        }
      ).__lockEditor.getState().nodes;
      return {
        pin: nodes.find((n) => n.id === 'pin')!.x,
        a: nodes.find((n) => n.id === 'a')!.x,
      };
    });
    expect(afterMixedMove.pin).toBe(128);
    expect(afterMixedMove.a).toBe(afterLayout.a.x + 16);

    await page.keyboard.press('Delete');
    await expect(page.locator('.pf-node[data-node-id="pin"]')).toHaveCount(1);
    await expect(page.locator('.pf-node[data-node-id="a"]')).toHaveCount(0);

    // Undo restores deleted unlocked node
    await page.locator('[data-pfe-action="undo"]').click();
    await expect(page.locator('.pf-node[data-node-id="a"]')).toHaveCount(1);

    // Select pinned node -> inspector disables controls & shows lock hint; unlocking enables them while keeping focus on checkbox
    await page.evaluate(() => {
      const ed = (
        window as unknown as {
          __lockEditor: { getFlow: () => { selectNodes: (ids: string[]) => void } };
        }
      ).__lockEditor;
      ed.getFlow().selectNodes(['pin']);
    });
    const lockCheck = page.locator('[data-pfe-prop="locked"]');
    await expect(lockCheck).toBeChecked();
    await expect(lockCheck).toBeEnabled();
    await expect(page.locator('[data-pfe-locked-hint="true"]')).toBeVisible();
    await expect(page.locator('[data-pfe-prop="label"]')).toBeDisabled();
    await expect(page.locator('[data-pfe-inspector-delete="true"]')).toBeDisabled();

    await lockCheck.focus();
    await page.keyboard.press('Space');
    await expect(lockCheck).not.toBeChecked();
    await expect(lockCheck).toBeFocused();
    await expect(page.locator('[data-pfe-prop="label"]')).toBeEnabled();

    // Re-lock and apply a DSL direction change + new node -> locked node keeps (128, 64) and locked: true
    await page.keyboard.press('Space');
    await expect(lockCheck).toBeChecked();
    const applied = await page.evaluate(() => {
      const ed = (
        window as unknown as {
          __lockEditor: {
            applyDslText: (src: string) => boolean;
            getState: () => {
              direction: string;
              nodes: Array<{ id: string; label: string; x: number; y: number; locked?: boolean }>;
            };
          };
        }
      ).__lockEditor;
      const ok = ed.applyDslText('flow TB\npin["Pinned Header"] --> b\nb --> c');
      return { ok, state: ed.getState() };
    });
    expect(applied.ok).toBe(true);
    expect(applied.state.direction).toBe('TB');
    const pinAfterDsl = applied.state.nodes.find((n) => n.id === 'pin')!;
    expect(pinAfterDsl.locked).toBe(true);
    expect({ x: pinAfterDsl.x, y: pinAfterDsl.y }).toEqual({ x: 128, y: 64 });
    expect(pinAfterDsl.label).toBe('Pinned Header');

    expect(consoleErrors).toEqual([]);
  });
});
