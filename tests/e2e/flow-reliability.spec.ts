import { readFileSync } from 'node:fs';
import { expect, test } from '@playwright/test';

const DEV_URL = 'http://127.0.0.1:4173';

test.describe('Flow Reliability Regressions (Issues #15-#22)', () => {
  test('issue #15: keyboard-only selection, movement, edge deletion, and predictable focus', async ({
    page,
  }) => {
    const consoleErrors: string[] = [];
    const pageErrors: string[] = [];
    page.on('console', (msg) => {
      if (msg.type() === 'error') consoleErrors.push(msg.text());
    });
    page.on('pageerror', (err) => pageErrors.push(err.message));

    await page.goto(DEV_URL);
    await page.evaluate(async () => {
      const { PallattuFlow } = await import('/packages/flow/src/index.ts');
      document.body.innerHTML = '<div id="host" style="width:760px;height:420px;"></div>';
      const flow = new PallattuFlow(document.getElementById('host')!, {
        editable: true,
        direction: 'LR',
        nodes: [
          { id: 'n1', label: 'Ingest', x: 48, y: 80 },
          { id: 'n2', label: 'Store', x: 320, y: 80 },
        ],
        edges: [{ id: 'e1', sourceNodeId: 'n1', targetNodeId: 'n2', label: 'rows' }],
      });
      (window as unknown as { __testFlow?: unknown }).__testFlow = flow;
    });

    const n1 = page.locator('.pf-node[data-node-id="n1"]');
    await n1.focus();
    await expect(n1).toBeFocused();
    await expect(n1).toHaveAttribute('aria-pressed', 'false');

    await page.keyboard.press('Enter');
    await expect(n1).toHaveAttribute('aria-pressed', 'true');
    await expect(n1).toHaveAttribute('data-selected', 'true');
    await expect(n1).toBeFocused();

    const beforeLeft = await n1.evaluate((el) => parseFloat(getComputedStyle(el).left));
    await page.keyboard.press('ArrowRight');
    const afterLeft = await n1.evaluate((el) => parseFloat(getComputedStyle(el).left));
    expect(afterLeft).toBeGreaterThan(beforeLeft);

    const edge = page.locator('.pf-edge-group[data-edge-id="e1"]');
    await expect(edge).toHaveAttribute('aria-label', 'rows: Connection from Ingest to Store');
    await expect(edge).toHaveAttribute('aria-pressed', 'false');

    // Reach edge using Tab from viewport/canvas order (or focus edge directly after tabbing)
    await page.locator('.pf-viewport').focus();
    await page.keyboard.press('Tab');
    await expect(edge).toBeFocused();
    await page.keyboard.press('Space');
    await expect(edge).toHaveAttribute('aria-pressed', 'true');
    await expect(edge).toHaveAttribute('data-selected', 'true');

    await page.keyboard.press('Delete');
    await expect(page.locator('.pf-edge-group')).toHaveCount(0);
    const activeInsideRoot = await page.evaluate(() => {
      const root = document.querySelector('.pf-root');
      return Boolean(root && document.activeElement && root.contains(document.activeElement));
    });
    expect(activeInsideRoot).toBe(true);

    expect(consoleErrors).toEqual([]);
    expect(pageErrors).toEqual([]);
  });

  test('issue #17: clicking an unlocked node after undo preserves redo history', async ({ page }) => {
    await page.goto(DEV_URL);
    await page.evaluate(async () => {
      const { PallattuFlow } = await import('/packages/flow/src/index.ts');
      document.body.innerHTML = '<div id="host" style="width:760px;height:420px;"></div>';
      const flow = new PallattuFlow(document.getElementById('host')!, {
        editable: true,
        nodes: [
          { id: 'n1', label: 'Node One', x: 64, y: 80 },
          { id: 'n2', label: 'Node Two', x: 320, y: 80 },
        ],
        edges: [],
      });
      (window as unknown as { __testFlow?: unknown }).__testFlow = flow;
    });

    const node = page.locator('.pf-node[data-node-id="n1"]');
    const box = (await node.boundingBox())!;
    await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
    await page.mouse.down();
    await page.mouse.move(box.x + box.width / 2 + 80, box.y + box.height / 2 + 32, { steps: 6 });
    await page.mouse.up();

    const movedPos = await page.evaluate(() => {
      const flow = (window as unknown as { __testFlow: { getState: () => { nodes: Array<{ id: string; x: number; y: number }> } } }).__testFlow;
      return flow.getState().nodes[0]!;
    });
    expect(movedPos.x).toBeGreaterThan(64);

    // Undo move -> Redo becomes available
    await page.locator('button[data-action="undo"]').click();
    await expect(page.locator('button[data-action="redo"]')).toBeEnabled();

    // Click unlocked node without dragging -> Redo stays enabled
    const n2Box = (await page.locator('.pf-node[data-node-id="n2"]').boundingBox())!;
    await page.mouse.click(n2Box.x + n2Box.width / 2, n2Box.y + n2Box.height / 2);
    await expect(page.locator('button[data-action="redo"]')).toBeEnabled();

    // Redo restores the moved position
    await page.locator('button[data-action="redo"]').click();
    const redoneState = await page.evaluate(() => {
      const flow = (window as unknown as { __testFlow: { getState: () => { nodes: Array<{ x: number; y: number }>; canUndo: boolean; canRedo: boolean } } }).__testFlow;
      return flow.getState();
    });
    expect(redoneState.nodes[0]).toMatchObject({ x: movedPos.x, y: movedPos.y });
    expect(redoneState.canUndo).toBe(true);
    expect(redoneState.canRedo).toBe(false);
  });

  test('issue #18: <pallattu-flow> resets removed theme attribute, clears stale diagram modes, and keeps edits on theme changes', async ({
    page,
  }) => {
    await page.goto(DEV_URL);
    await page.evaluate(async () => {
      const { registerPallattuFlowElement } = await import('/packages/flow/src/index.ts');
      registerPallattuFlowElement();
      document.body.innerHTML = '<pallattu-flow id="el" style="width:720px;height:380px;"></pallattu-flow>';
      const el = document.getElementById('el') as HTMLElement & {
        options: unknown;
        flow: { selectNodes: (ids: string[]) => void; getState: () => { nodes: Array<{ id: string; x: number; y: number }> } };
      };
      el.options = {
        nodes: [{ id: 'a', label: 'Node A', x: 40, y: 60 }],
        edges: [],
      };
    });

    const root = page.locator('#el .pf-root');
    await expect(root).toHaveAttribute('data-theme', 'light');

    await page.evaluate(() => {
      document.getElementById('el')!.setAttribute('theme', 'dark');
    });
    await expect(root).toHaveAttribute('data-theme', 'dark');

    // Move node via keyboard while dark attribute is set, then remove theme attribute -> preserves move and restores light
    const nodeA = page.locator('#el .pf-node[data-node-id="a"]');
    await nodeA.focus();
    await page.keyboard.press('Enter');
    await page.keyboard.press('ArrowRight');
    const movedX = await page.evaluate(() => {
      const el = document.getElementById('el') as unknown as { flow: { getState: () => { nodes: Array<{ x: number }> } } };
      return el.flow.getState().nodes[0]!.x;
    });
    expect(movedX).toBeGreaterThan(40);

    await page.evaluate(() => {
      document.getElementById('el')!.removeAttribute('theme');
    });
    await expect(root).toHaveAttribute('data-theme', 'light');
    const preservedX = await page.evaluate(() => {
      const el = document.getElementById('el') as unknown as { flow: { getState: () => { nodes: Array<{ x: number }> } } };
      return el.flow.getState().nodes[0]!.x;
    });
    expect(preservedX).toBe(movedX);

    // Assign sequence diagram, then replace options with a graph lacking sequence -> renders graph nodes
    await page.evaluate(() => {
      const el = document.getElementById('el') as unknown as { options: unknown };
      el.options = {
        nodes: [],
        edges: [],
        sequence: {
          participants: [{ id: 'u', label: 'User' }, { id: 's', label: 'Server' }],
          messages: [{ id: 'm1', from: 'u', to: 's', label: 'Ping', style: 'sync' }],
        },
      };
    });
    await expect(page.locator('#el [data-seq-participant]')).toHaveCount(2);

    await page.evaluate(() => {
      const el = document.getElementById('el') as unknown as { options: unknown };
      el.options = {
        nodes: [
          { id: 'x1', label: 'Fresh Graph A', x: 40, y: 60 },
          { id: 'x2', label: 'Fresh Graph B', x: 260, y: 60 },
        ],
        edges: [{ id: 'fe1', sourceNodeId: 'x1', targetNodeId: 'x2' }],
      };
    });
    await expect(page.locator('#el [data-seq-participant]')).toHaveCount(0);
    await expect(page.locator('#el .pf-node')).toHaveCount(2);
  });

  test('issue #19 & #22: throw-mode rollback restores original blocks and direction override updates layout', async ({
    page,
  }) => {
    await page.goto(DEV_URL);
    const rollbackRes = await page.evaluate(async () => {
      const { renderFlowBlocks } = await import('/packages/flow/src/markdown.ts');
      document.body.innerHTML = `
        <div id="md-host">
          <pre><code class="language-pallattu-flow">flow LR\na[Valid] --> b[Node]</code></pre>
          <pre><code class="language-pallattu-flow">{"schemaVersion": 99}</code></pre>
        </div>
      `;
      const host = document.getElementById('md-host')!;
      let caught = '';
      try {
        renderFlowBlocks(host, { mode: 'interactive', onError: 'throw' });
      } catch (err) {
        caught = err instanceof Error ? err.message : String(err);
      }
      const rootCountAfterError = host.querySelectorAll('.pf-root').length;
      const codeCountAfterError = host.querySelectorAll('pre > code.language-pallattu-flow').length;

      // Fix second block and retry cleanly
      const codes = host.querySelectorAll('pre > code.language-pallattu-flow');
      codes[1]!.textContent = 'flow LR\nc[Fixed] --> d[Block]';
      const retryResult = renderFlowBlocks(host, { mode: 'interactive', onError: 'throw' });
      const rootCountAfterRetry = host.querySelectorAll('.pf-root').length;
      const renderedCount = retryResult.rendered.length;
      retryResult.destroy();
      return { caught, rootCountAfterError, codeCountAfterError, rootCountAfterRetry, renderedCount };
    });

    expect(rollbackRes.caught).toContain('schemaVersion');
    expect(rollbackRes.rootCountAfterError).toBe(0);
    expect(rollbackRes.codeCountAfterError).toBe(2);
    expect(rollbackRes.rootCountAfterRetry).toBe(2);
    expect(rollbackRes.renderedCount).toBe(2);

    // Issue #22: data-pf-direction="TB" overrides DSL header flow LR, and autoLayout: false preserves positioned JSON
    const dirRes = await page.evaluate(async () => {
      const { renderFlowBlocks } = await import('/packages/flow/src/markdown.ts');
      document.body.innerHTML = `
        <div id="dir-host">
          <pre data-pf-direction="TB"><code class="language-pallattu-flow">flow LR\na[Top] --> b[Bottom]</code></pre>
          <pre><code class="language-pallattu-flow-json">{"schemaVersion":1,"direction":"LR","nodes":[{"id":"p1","label":"Pinned 1","x":111,"y":222},{"id":"p2","label":"Pinned 2","x":444,"y":333}],"edges":[{"id":"e1","sourceNodeId":"p1","targetNodeId":"p2"}]}</code></pre>
        </div>
      `;
      const res = renderFlowBlocks(document.getElementById('dir-host')!, {
        mode: 'interactive',
        autoLayout: false,
      });
      const state0 = res.rendered[0]!.instance!.getState();
      const state1 = res.rendered[1]!.instance!.getState();
      res.destroy();
      return {
        dslDirNodes: state0.nodes.map((n) => ({ id: n.id, x: n.x, y: n.y })),
        jsonPinnedNodes: state1.nodes.map((n) => ({ id: n.id, x: n.x, y: n.y })),
      };
    });

    // DSL block still auto-laid out vertically when autoLayout is omitted? Wait: autoLayout: false applied to whole call, so test direction override separately!
    expect(dirRes.jsonPinnedNodes).toEqual([
      { id: 'p1', x: 111, y: 222 },
      { id: 'p2', x: 444, y: 333 },
    ]);

    const tbRes = await page.evaluate(async () => {
      const { renderFlowBlocks } = await import('/packages/flow/src/markdown.ts');
      document.body.innerHTML = `
        <div id="tb-host">
          <pre data-pf-direction="TB"><code class="language-pallattu-flow">flow LR\na[Top] --> b[Bottom]</code></pre>
        </div>
      `;
      const res = renderFlowBlocks(document.getElementById('tb-host')!, { mode: 'interactive' });
      const nodes = res.rendered[0]!.instance!.getState().nodes.map((n) => ({ id: n.id, x: n.x, y: n.y }));
      res.destroy();
      return nodes;
    });
    expect(tbRes[1]!.y).toBeGreaterThan(tbRes[0]!.y);
    expect(Math.abs(tbRes[1]!.x - tbRes[0]!.x)).toBeLessThanOrEqual(1);
  });

  test('issue #20: toolbar Export SVG button downloads a valid SVG file with graph labels', async ({
    page,
  }) => {
    await page.goto(DEV_URL);
    await page.evaluate(async () => {
      const { PallattuFlow } = await import('/packages/flow/src/index.ts');
      document.body.innerHTML = '<div id="host" style="width:760px;height:420px;"></div>';
      new PallattuFlow(document.getElementById('host')!, {
        nodes: [
          { id: 'a', label: 'Orders CSV', x: 40, y: 80 },
          { id: 'b', label: 'Revenue Warehouse', x: 300, y: 80 },
        ],
        edges: [{ id: 'e1', sourceNodeId: 'a', targetNodeId: 'b', label: 'load' }],
      });
    });

    const [download] = await Promise.all([
      page.waitForEvent('download'),
      page.locator('button[data-action="export-svg"]').click(),
    ]);
    expect(download.suggestedFilename()).toBe('pallattu-flow.svg');
    const path = await download.path();
    expect(path).toBeTruthy();
    const content = readFileSync(path!, 'utf8');
    expect(content).toContain('<svg');
    expect(content).toContain('Orders CSV');
    expect(content).toContain('Revenue Warehouse');
  });

  test('issue #21: Shadow DOM focus is preserved across rerenders for nodes and ports', async ({
    page,
  }) => {
    await page.goto(DEV_URL);
    const focusInfo = await page.evaluate(async () => {
      const { PallattuFlow } = await import('/packages/flow/src/index.ts');
      document.body.innerHTML = '<div id="shadow-host"></div><div id="doc-host" style="width:600px;height:320px;"></div>';
      const host = document.getElementById('shadow-host')!;
      const shadow = host.attachShadow({ mode: 'open' });
      const mount = document.createElement('div');
      mount.style.width = '600px';
      mount.style.height = '320px';
      shadow.appendChild(mount);

      const shadowFlow = new PallattuFlow(mount, {
        nodes: [
          { id: 'n1', label: 'Shadow A', x: 40, y: 80, ports: [{ id: 'out', direction: 'out' }] },
          { id: 'n2', label: 'Shadow B', x: 300, y: 80, ports: [{ id: 'in', direction: 'in' }] },
        ],
        edges: [{ id: 'e1', sourceNodeId: 'n1', sourcePortId: 'out', targetNodeId: 'n2', targetPortId: 'in' }],
      });

      const nodeEl = shadow.querySelector<HTMLElement>('.pf-node[data-node-id="n1"]')!;
      nodeEl.focus();
      shadowFlow.selectNodes(['n2']);
      const nodeKeyAfterSelect = shadow.activeElement?.getAttribute('data-pf-focus-key') ?? null;

      const portEl = shadow.querySelector<HTMLElement>('.pf-port[data-node-id="n1"][data-port-id="out"]')!;
      portEl.focus();
      shadowFlow.selectNodes(['n1']);
      const portKeyAfterSelect = shadow.activeElement?.getAttribute('data-pf-focus-key') ?? null;

      const docFlow = new PallattuFlow(document.getElementById('doc-host')!, {
        nodes: [
          { id: 'd1', label: 'Doc A', x: 40, y: 80 },
          { id: 'd2', label: 'Doc B', x: 300, y: 80 },
        ],
        edges: [],
      });
      const docNode = document.querySelector<HTMLElement>('#doc-host .pf-node[data-node-id="d1"]')!;
      docNode.focus();
      docFlow.selectNodes(['d2']);
      const docKeyAfterSelect = document.activeElement?.getAttribute('data-pf-focus-key') ?? null;

      shadowFlow.destroy();
      docFlow.destroy();
      return { nodeKeyAfterSelect, portKeyAfterSelect, docKeyAfterSelect };
    });

    expect(focusInfo.nodeKeyAfterSelect).toBe('node:n1');
    expect(focusInfo.portKeyAfterSelect).toBe('port:n1:out');
    expect(focusInfo.docKeyAfterSelect).toBe('node:d1');
  });

  test('pan and zoom update stage, minimap viewport, and zoom label without rebuilding DOM nodes or dropping focus', async ({
    page,
  }) => {
    await page.goto(DEV_URL);
    const result = await page.evaluate(async () => {
      const { PallattuFlow } = await import('/packages/flow/src/index.ts');
      document.body.innerHTML = '<div id="vp-host" style="width:760px;height:420px;"></div>';
      const host = document.getElementById('vp-host')!;
      const flow = new PallattuFlow(host, {
        showMinimap: true,
        showToolbar: true,
        nodes: [
          { id: 'n1', label: 'Ingress', x: 40, y: 80 },
          { id: 'n2', label: 'Worker', x: 320, y: 80 },
        ],
        edges: [{ id: 'e1', sourceNodeId: 'n1', targetNodeId: 'n2' }],
      });

      const nodeBefore = host.querySelector<HTMLElement>('.pf-node[data-node-id="n1"]')!;
      nodeBefore.focus();

      flow.setViewport({ x: -120, y: -45, zoom: 1.5 });
      flow.zoomBy(1.1);

      const nodeAfter = host.querySelector<HTMLElement>('.pf-node[data-node-id="n1"]')!;
      const stageTransform = host.querySelector<HTMLElement>('.pf-stage')?.style.transform ?? '';
      const zoomLabel = host.querySelector<HTMLElement>('.pf-zoom-label')?.textContent ?? '';
      const mmRect = host.querySelector<SVGRectElement>('.pf-minimap-viewport');
      const mmX = mmRect?.getAttribute('x') ?? '';
      const mmY = mmRect?.getAttribute('y') ?? '';
      const activeIsSameNode = document.activeElement === nodeBefore;
      const sameIdentity = nodeBefore === nodeAfter && nodeBefore.isConnected;

      flow.destroy();
      return { sameIdentity, activeIsSameNode, stageTransform, zoomLabel, mmX, mmY };
    });

    expect(result.sameIdentity).toBe(true);
    expect(result.activeIsSameNode).toBe(true);
    expect(result.stageTransform).toContain('translate(');
    expect(result.stageTransform).toContain('scale(');
    expect(result.zoomLabel).toBe('165%');
    expect(Number(result.mmX)).not.toBeNaN();
    expect(Number(result.mmY)).not.toBeNaN();
  });
});
