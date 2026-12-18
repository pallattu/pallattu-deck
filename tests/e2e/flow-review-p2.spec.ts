import { expect, test } from '@playwright/test';

const DEV_URL = 'http://127.0.0.1:4173';

test.describe('Flow P2 Review Regressions (F17-F27)', () => {
  test('F17: preserves TB direction across editor attribute changes, panel toggles, and edits', async ({
    page,
  }) => {
    const consoleErrors: string[] = [];
    page.on('console', (msg) => {
      if (msg.type() === 'error') consoleErrors.push(msg.text());
    });

    await page.goto(DEV_URL);
    await page.evaluate(async () => {
      const { registerPallattuFlowEditorElement } = await import('/packages/flow/src/entries/editor.ts');
      registerPallattuFlowEditorElement();
      document.body.innerHTML = '<div id="mount"></div>';
      const el = document.createElement('pallattu-flow-editor') as HTMLElement & { dsl: string };
      el.dsl = 'flow TB\na(Top) --> b(Bottom)';
      document.getElementById('mount')!.appendChild(el);
      (window as unknown as { __el?: typeof el }).__el = el;
    });

    await expect(page.locator('[data-pfe-prop="direction"]')).toHaveValue('TB');
    await expect(page.locator('[data-pfe-dsl-input="true"]')).toHaveValue(/^flow TB/);

    // Change theme and toggle panels — TB direction must stay intact
    await page.evaluate(() => {
      const el = (window as unknown as { __el: HTMLElement }).__el;
      el.setAttribute('theme', 'dark');
      el.setAttribute('show-palette', 'false');
      el.setAttribute('show-palette', 'true');
    });

    await expect(page.locator('.pfe-root')).toHaveAttribute('data-theme', 'dark');
    await expect(page.locator('[data-pfe-prop="direction"]')).toHaveValue('TB');
    await expect(page.locator('[data-pfe-dsl-input="true"]')).toHaveValue(/^flow TB/);

    // Subsequent node edit preserves flow TB header
    await page.locator('[data-pfe-palette-id="shape-rect"]').click();
    await expect(page.locator('[data-pfe-dsl-input="true"]')).toHaveValue(/^flow TB/);

    // Explicit direction attribute override updates direction intentionally
    await page.evaluate(() => {
      const el = (window as unknown as { __el: HTMLElement }).__el;
      el.setAttribute('direction', 'RL');
    });
    await expect(page.locator('[data-pfe-dsl-input="true"]')).toHaveValue(/^flow RL/);

    expect(consoleErrors).toEqual([]);
  });

  test('F18, F19, F22: reconciles selection on update, blocks post-destroy mutations, and clamps changed zoom limits', async ({
    page,
  }) => {
    const consoleErrors: string[] = [];
    page.on('console', (msg) => {
      if (msg.type() === 'error') consoleErrors.push(msg.text());
    });

    await page.goto(DEV_URL);

    // F18: Selection reconciliation on graph replacement
    const f18 = await page.evaluate(async () => {
      const { PallattuFlow } = await import('/packages/flow/src/index.ts');
      document.body.innerHTML = '<div id="host" style="width:760px;height:420px;"></div>';
      const selectEvents: Array<{ nodeIds: string[]; edgeIds: string[] }> = [];
      const flow = new PallattuFlow(document.getElementById('host')!, {
        editable: true,
        nodes: [
          { id: 'a', label: 'A', x: 40, y: 80 },
          { id: 'b', label: 'B', x: 240, y: 80 },
        ],
        edges: [{ id: 'e1', sourceNodeId: 'a', targetNodeId: 'b' }],
        onSelect: (ev) => selectEvents.push(ev),
      });

      flow.focusNode('a');
      flow.selectNodes(['a']);
      const beforeUpdateCount = selectEvents.length;

      flow.update({
        nodes: [
          { id: 'c', label: 'C', x: 40, y: 80 },
          { id: 'd', label: 'D', x: 240, y: 80 },
        ],
        edges: [],
      });

      const afterUpdateSelected = flow.getState().selectedNodeIds;
      const onSelectAfterUpdate = selectEvents.slice(beforeUpdateCount);
      const focusInsideRoot = Boolean(
        document.activeElement && document.getElementById('host')!.contains(document.activeElement)
      );

      flow.deleteSelection();
      const afterDeleteState = flow.getState();

      // F22: Zoom limits immediate clamp
      flow.setViewport({ zoom: 0.25, x: 0, y: 0 });
      const vpEvents: Array<{ zoom: number }> = [];
      flow.update({
        onViewportChange: (vp) => vpEvents.push({ zoom: vp.zoom }),
        minZoom: 1,
      });
      const zoomAfterMinRaise = flow.getState().viewport.zoom;
      const eventsOnClamp = vpEvents.length;

      // Update within bounds should not emit spurious viewport event
      flow.update({ maxZoom: 3 });
      const eventsWithinBounds = vpEvents.length - eventsOnClamp;

      // Lower maxZoom below current zoom -> clamps down
      flow.update({ maxZoom: 1, minZoom: 0.5 });
      flow.setViewport({ zoom: 0.9, x: 0, y: 0 });
      flow.update({ maxZoom: 0.75 });
      const zoomAfterMaxDrop = flow.getState().viewport.zoom;
      const labelText = document.querySelector('.pf-zoom-label')?.textContent ?? '';

      return {
        afterUpdateSelected,
        onSelectAfterUpdateCount: onSelectAfterUpdate.length,
        focusInsideRoot,
        canUndoAfterNoopDelete: afterDeleteState.canUndo,
        nodesAfterDelete: afterDeleteState.nodes.length,
        zoomAfterMinRaise,
        eventsOnClamp,
        eventsWithinBounds,
        zoomAfterMaxDrop,
        labelText,
      };
    });

    expect(f18.afterUpdateSelected).toEqual([]);
    expect(f18.onSelectAfterUpdateCount).toBe(1);
    expect(f18.focusInsideRoot).toBe(true);
    expect(f18.canUndoAfterNoopDelete).toBe(false);
    expect(f18.nodesAfterDelete).toBe(2);
    expect(f18.zoomAfterMinRaise).toBe(1);
    expect(f18.eventsOnClamp).toBe(1);
    expect(f18.eventsWithinBounds).toBe(0);
    expect(f18.zoomAfterMaxDrop).toBe(0.75);
    expect(f18.labelText).toBe('75%');

    // F19: Stale handle after destroy() cannot mutate state, fire callbacks, or steal focus
    const f19 = await page.evaluate(async () => {
      const { PallattuFlow } = await import('/packages/flow/src/index.ts');
      document.body.innerHTML = '<div id="host" style="width:760px;height:420px;"></div><button id="outside">Outside</button>';
      let selectCalls = 0;
      let changeCalls = 0;
      const staleFlow = new PallattuFlow(document.getElementById('host')!, {
        editable: true,
        nodes: [{ id: 'n', label: 'N', x: 64, y: 64 }],
        edges: [],
        onSelect: () => {
          selectCalls += 1;
        },
        onChange: () => {
          changeCalls += 1;
        },
      });
      staleFlow.destroy();

      const outsideBtn = document.getElementById('outside') as HTMLButtonElement;
      outsideBtn.focus();

      staleFlow.selectNodes(['n']);
      staleFlow.deleteSelection();
      staleFlow.setViewport({ zoom: 1.5 });
      const stateAfterDestroy = staleFlow.getState();

      // Remount fresh flow on same container, call stale methods again
      const freshFlow = new PallattuFlow(document.getElementById('host')!, {
        editable: true,
        nodes: [{ id: 'fresh', label: 'Fresh', x: 80, y: 80 }],
        edges: [],
      });
      outsideBtn.focus();
      staleFlow.selectNodes(['n']);
      staleFlow.deleteSelection();
      const outsideStillFocused = document.activeElement === outsideBtn;
      const freshNodeCount = freshFlow.getState().nodes.length;
      freshFlow.destroy();

      return {
        selectCalls,
        changeCalls,
        staleSelected: stateAfterDestroy.selectedNodeIds,
        staleNodes: stateAfterDestroy.nodes.length,
        outsideStillFocused,
        freshNodeCount,
      };
    });

    expect(f19.selectCalls).toBe(0);
    expect(f19.changeCalls).toBe(0);
    expect(f19.staleSelected).toEqual([]);
    expect(f19.staleNodes).toBe(1);
    expect(f19.outsideStillFocused).toBe(true);
    expect(f19.freshNodeCount).toBe(1);

    expect(consoleErrors).toEqual([]);
  });

  test('F20: pointercancel restores original positions, clears previews, ignores secondary pointer, and preserves redo', async ({
    page,
  }) => {
    const consoleErrors: string[] = [];
    page.on('console', (msg) => {
      if (msg.type() === 'error') consoleErrors.push(msg.text());
    });

    await page.goto(DEV_URL);
    const res = await page.evaluate(async () => {
      const { PallattuFlow } = await import('/packages/flow/src/index.ts');
      document.body.innerHTML = '<div id="host" style="width:820px;height:480px;"></div>';
      const moveEvents: unknown[] = [];
      const flow = new PallattuFlow(document.getElementById('host')!, {
        editable: true,
        nodes: [
          { id: 'n1', label: 'One', x: 64, y: 80, ports: [{ id: 'out', direction: 'out' }] },
          { id: 'n2', label: 'Two', x: 320, y: 80, ports: [{ id: 'in', direction: 'in' }] },
        ],
        edges: [],
        onChange: (ev) => {
          if (ev.action === 'move') moveEvents.push(ev);
        },
      });

      // Create an undo+redo entry first
      flow.updateNode('n1', { label: 'One v2' });
      flow.undo();
      const redoBeforeCancel = flow.getState().canRedo;

      // 1. Start node drag with pointerId 1, move, ignore secondary pointerup (pointerId 2), then pointercancel (pointerId 1)
      const n1El = document.querySelector('.pf-node[data-node-id="n1"]')!;
      const rect = n1El.getBoundingClientRect();
      n1El.dispatchEvent(
        new PointerEvent('pointerdown', {
          bubbles: true,
          button: 0,
          pointerId: 1,
          clientX: rect.left + 20,
          clientY: rect.top + 20,
        })
      );
      window.dispatchEvent(
        new PointerEvent('pointermove', {
          bubbles: true,
          pointerId: 1,
          clientX: rect.left + 140,
          clientY: rect.top + 100,
        })
      );
      // Secondary pointer release mid-drag must not end primary drag
      window.dispatchEvent(
        new PointerEvent('pointerup', {
          bubbles: true,
          pointerId: 2,
          clientX: rect.left + 140,
          clientY: rect.top + 100,
        })
      );
      const posMidDrag = { x: flow.getState().nodes[0]!.x, y: flow.getState().nodes[0]!.y };

      // Primary pointercancel restores original position and preserves redo
      window.dispatchEvent(
        new PointerEvent('pointercancel', {
          bubbles: true,
          pointerId: 1,
        })
      );
      const posAfterCancel = { x: flow.getState().nodes[0]!.x, y: flow.getState().nodes[0]!.y };
      const redoAfterCancel = flow.getState().canRedo;

      // 2. Canceled link drag clears draft edge & candidates
      const portEl = document.querySelector('.pf-port[data-node-id="n1"][data-port-id="out"]')!;
      const pRect = portEl.getBoundingClientRect();
      portEl.dispatchEvent(
        new PointerEvent('pointerdown', {
          bubbles: true,
          button: 0,
          pointerId: 3,
          clientX: pRect.left + 4,
          clientY: pRect.top + 4,
        })
      );
      window.dispatchEvent(
        new PointerEvent('pointermove', {
          bubbles: true,
          pointerId: 3,
          clientX: pRect.left + 80,
          clientY: pRect.top + 20,
        })
      );
      const draftDuringConnect = Boolean(document.querySelector('.pf-draft-edge'));
      window.dispatchEvent(new PointerEvent('pointercancel', { bubbles: true, pointerId: 3 }));
      const draftAfterCancel = Boolean(document.querySelector('.pf-draft-edge'));

      // 3. Canceled marquee clears marquee rect
      const vp = document.querySelector('.pf-viewport')!;
      const vpRect = vp.getBoundingClientRect();
      vp.dispatchEvent(
        new PointerEvent('pointerdown', {
          bubbles: true,
          button: 0,
          shiftKey: true,
          pointerId: 4,
          clientX: vpRect.left + 10,
          clientY: vpRect.top + 10,
        })
      );
      window.dispatchEvent(
        new PointerEvent('pointermove', {
          bubbles: true,
          pointerId: 4,
          clientX: vpRect.left + 120,
          clientY: vpRect.top + 120,
        })
      );
      const marqueeVisibleDuring = !(document.querySelector('.pf-marquee') as HTMLElement).hidden;
      window.dispatchEvent(new PointerEvent('pointercancel', { bubbles: true, pointerId: 4 }));
      const marqueeHiddenAfter = (document.querySelector('.pf-marquee') as HTMLElement).hidden;

      flow.destroy();
      return {
        redoBeforeCancel,
        posMidDrag,
        posAfterCancel,
        moveEventsCount: moveEvents.length,
        redoAfterCancel,
        draftDuringConnect,
        draftAfterCancel,
        marqueeVisibleDuring,
        marqueeHiddenAfter,
      };
    });

    expect(res.redoBeforeCancel).toBe(true);
    expect(res.posMidDrag.x).not.toBe(64);
    expect(res.posAfterCancel).toEqual({ x: 64, y: 80 });
    expect(res.moveEventsCount).toBe(0);
    expect(res.redoAfterCancel).toBe(true);
    expect(res.draftDuringConnect).toBe(true);
    expect(res.draftAfterCancel).toBe(false);
    expect(res.marqueeVisibleDuring).toBe(true);
    expect(res.marqueeHiddenAfter).toBe(true);

    expect(consoleErrors).toEqual([]);
  });

  test('F21: respects snapToGrid: false on explicit, drop, and keyboard palette insertion across zoom levels', async ({
    page,
  }) => {
    const consoleErrors: string[] = [];
    page.on('console', (msg) => {
      if (msg.type() === 'error') consoleErrors.push(msg.text());
    });

    await page.goto(DEV_URL);
    const result = await page.evaluate(async () => {
      const { PallattuFlowEditor } = await import('/packages/flow/src/entries/editor.ts');
      document.body.innerHTML = '<div id="host" style="width:1100px;height:680px;"></div>';
      const editor = new PallattuFlowEditor(document.getElementById('host')!, {
        theme: 'light',
        snapToGrid: false,
        gridSize: 16,
        nodes: [],
        edges: [],
      });
      (window as unknown as { __f21Editor?: unknown }).__f21Editor = editor;

      const explicit = editor.insertPaletteItem('shape-rect', { x: 23, y: 39 })!;

      // Zoom to 0.75 and insert at unaligned viewport center via API
      editor.getFlow().setViewport({ x: 11, y: 17, zoom: 0.75 });
      const vpRect = document.querySelector('.pf-viewport')!.getBoundingClientRect();
      const expectedCenter075 = editor.getFlow().clientToWorld(
        vpRect.left + vpRect.width / 2,
        vpRect.top + vpRect.height / 2,
        false
      );
      const centeredUnsnapped075 = editor.insertPaletteItem('shape-rounded')!;

      // Drop coordinate helper with snapToGrid: false
      const dropPos = editor.getFlow().clientToWorld(vpRect.left + 123, vpRect.top + 145, false);
      const droppedUnsnapped = editor.insertPaletteItem('shape-circle', dropPos)!;

      // Zoom to 1.5 and check viewport center for keyboard insertion
      editor.getFlow().setViewport({ x: 7, y: 13, zoom: 1.5 });
      const expectedCenter15 = editor.getFlow().clientToWorld(
        vpRect.left + vpRect.width / 2,
        vpRect.top + vpRect.height / 2,
        false
      );

      return {
        explicit: { x: explicit.x, y: explicit.y },
        centeredUnsnapped075: { x: centeredUnsnapped075.x, y: centeredUnsnapped075.y },
        expectedCenter075: { x: Math.round(expectedCenter075.x), y: Math.round(expectedCenter075.y) },
        droppedUnsnapped: { x: droppedUnsnapped.x, y: droppedUnsnapped.y },
        expectedDrop: { x: Math.round(dropPos.x), y: Math.round(dropPos.y) },
        expectedCenter15: { x: Math.round(expectedCenter15.x), y: Math.round(expectedCenter15.y) },
      };
    });

    expect(result.explicit).toEqual({ x: 23, y: 39 });
    expect(result.centeredUnsnapped075).toEqual(result.expectedCenter075);
    expect(result.droppedUnsnapped).toEqual(result.expectedDrop);

    // Keyboard Enter on palette item with snapToGrid: false at 1.5x zoom
    const rectBtn = page.locator('.pfe-palette-item[data-pfe-palette-id="shape-diamond"]');
    await rectBtn.focus();
    await page.keyboard.press('Enter');

    const afterKeyboardAndSnap = await page.evaluate(() => {
      const editor = (window as unknown as {
        __f21Editor: {
          getFlow: () => {
            getState: () => { nodes: Array<{ id: string; x: number; y: number }> };
            setViewport: (v: { x: number; y: number; zoom: number }) => void;
          };
          update: (opts: { snapToGrid: boolean }) => void;
          insertPaletteItem: (id: string, pos?: { x: number; y: number }) => { x: number; y: number } | null;
          destroy: () => void;
        };
      }).__f21Editor;
      const nodes = editor.getFlow().getState().nodes;
      const kbInserted = nodes[nodes.length - 1]!;

      // Re-enable snapToGrid -> explicit uncolliding (223, 239) snaps to (224, 240)
      editor.update({ snapToGrid: true });
      const explicitSnapped = editor.insertPaletteItem('shape-diamond', { x: 223, y: 239 })!;
      editor.destroy();
      return {
        kbInserted: { x: kbInserted.x, y: kbInserted.y },
        explicitSnapped: { x: explicitSnapped.x, y: explicitSnapped.y },
      };
    });

    expect(afterKeyboardAndSnap.kbInserted).toEqual(result.expectedCenter15);
    expect(afterKeyboardAndSnap.explicitSnapped).toEqual({ x: 224, y: 240 });

    expect(consoleErrors).toEqual([]);
  });

  test('F25, F26, F27: keeps long edge labels inside SVG/PNG/FitView, isolates Markdown markers, and rolls back failing throw-mode interactive blocks', async ({
    page,
  }) => {
    const consoleErrors: string[] = [];
    page.on('console', (msg) => {
      if (msg.type() === 'error') consoleErrors.push(msg.text());
    });

    await page.goto(DEV_URL);

    // F25: Long 80-W edge label + endpoint labels in LR and TB
    const f25 = await page.evaluate(async () => {
      const { PallattuFlow } = await import('/packages/flow/src/index.ts');
      document.body.innerHTML = '<div id="host" style="width:900px;height:480px;"></div>';
      const flow = new PallattuFlow(document.getElementById('host')!, {
        direction: 'LR',
        nodes: [
          { id: 'a', label: 'A', x: 100, y: 100 },
          { id: 'b', label: 'B', x: 360, y: 100 },
        ],
        edges: [
          {
            id: 'e1',
            sourceNodeId: 'a',
            targetNodeId: 'b',
            label: 'W'.repeat(80),
            sourceLabel: '0..*',
            targetLabel: '1..*',
          },
        ],
      });
      const svgMarkup = flow.exportSvg();
      const pngDataUrl = await flow.exportPngDataUrl(900, 480);
      flow.fitView();
      const fitZoom = flow.getState().viewport.zoom;

      // Measure rendered SVG text bbox against SVG viewBox
      const wrap = document.createElement('div');
      wrap.innerHTML = svgMarkup;
      document.body.appendChild(wrap);
      const svgEl = wrap.querySelector('svg')!;
      const vb = svgEl.viewBox.baseVal;
      const textEl = svgEl.querySelector('[data-edge-id="e1"] text') as SVGTextElement;
      const textBox = textEl.getBBox();

      flow.destroy();
      return {
        vbLeft: vb.x,
        vbRight: vb.x + vb.width,
        textLeft: textBox.x,
        textRight: textBox.x + textBox.width,
        pngOk: pngDataUrl.startsWith('data:image/png;base64,'),
        fitZoom,
      };
    });

    expect(f25.textLeft).toBeGreaterThanOrEqual(f25.vbLeft);
    expect(f25.textRight).toBeLessThanOrEqual(f25.vbRight);
    expect(f25.pngOk).toBe(true);
    expect(f25.fitZoom).toBeLessThan(1);

    // F26: Two Markdown flowcharts (light + dark) get scoped marker IDs; removing first keeps second intact
    const f26 = await page.evaluate(async () => {
      const { renderFlowBlocks } = await import('/packages/flow/src/markdown-browser.ts');
      document.body.innerHTML = `
        <div id="md-wrap">
          <pre data-pf-theme="light"><code class="language-pallattu-flow">flow LR\na --> b</code></pre>
          <pre data-pf-theme="dark"><code class="language-pallattu-flow">flow LR\nc --> d</code></pre>
        </div>
      `;
      const res = renderFlowBlocks(document.getElementById('md-wrap')!);
      const figures = Array.from(document.querySelectorAll('figure.pf-md-diagram'));
      const marker0 = figures[0]!.querySelector('marker')?.id ?? '';
      const marker1 = figures[1]!.querySelector('marker')?.id ?? '';
      const path1Marker = figures[1]!.querySelector('path[marker-end]')?.getAttribute('marker-end') ?? '';

      figures[0]!.remove();
      const secondMarkerStillExists = Boolean(document.getElementById(marker1));
      res.destroy();
      return { marker0, marker1, path1Marker, secondMarkerStillExists };
    });

    expect(f26.marker0).toBeTruthy();
    expect(f26.marker1).toBeTruthy();
    expect(f26.marker0).not.toBe(f26.marker1);
    expect(f26.path1Marker).toBe(`url(#${f26.marker1})`);
    expect(f26.secondMarkerStillExists).toBe(true);

    // F27: Throwing from flowOptions.onViewportChange during initial fitView in throw mode restores original block + cleans up
    const f27 = await page.evaluate(async () => {
      const { renderFlowBlocks } = await import('/packages/flow/src/markdown-browser.ts');
      document.body.innerHTML = `
        <div id="md-err">
          <pre><code class="language-pallattu-flow">flow LR\na --> b</code></pre>
          <pre><code class="language-pallattu-flow">flow LR\nc --> d</code></pre>
        </div>
      `;
      const container = document.getElementById('md-err')!;
      let calls = 0;
      let threw = false;
      try {
        renderFlowBlocks(container, {
          mode: 'interactive',
          onError: 'throw',
          flowOptions: {
            onViewportChange: () => {
              calls += 1;
              if (calls === 2) {
                throw new Error('Viewport hook failed on block 2');
              }
            },
          },
        });
      } catch {
        threw = true;
      }

      const preCountAfterThrow = container.querySelectorAll('pre > code').length;
      const liveCanvasCountAfterThrow = container.querySelectorAll('.pf-root').length;

      // Retry succeeds cleanly
      const retryRes = renderFlowBlocks(container, { mode: 'interactive', onError: 'throw' });
      const liveCanvasAfterRetry = container.querySelectorAll('.pf-root').length;
      retryRes.destroy();

      return { threw, preCountAfterThrow, liveCanvasCountAfterThrow, liveCanvasAfterRetry };
    });

    expect(f27.threw).toBe(true);
    expect(f27.preCountAfterThrow).toBe(2);
    expect(f27.liveCanvasCountAfterThrow).toBe(0);
    expect(f27.liveCanvasAfterRetry).toBe(2);

    expect(consoleErrors).toEqual([]);
  });
});
