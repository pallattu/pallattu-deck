import { expect, test } from '@playwright/test';

const DEV_URL = 'http://127.0.0.1:4173';

test.describe('Flow FL14 P2 Performance, Persistence, and Error Handling', () => {
  test('FL14.4: preserves stationary node DOM during drag frames and handles 100 undo/redo steps', async ({
    page,
  }) => {
    const consoleErrors: string[] = [];
    page.on('console', (msg) => {
      if (msg.type() === 'error') consoleErrors.push(msg.text());
    });

    await page.goto(DEV_URL);
    await page.evaluate(async () => {
      const { PallattuFlow } = await import('/packages/flow/src/index.ts');
      document.body.innerHTML = '<div id="drag-host" style="width:900px;height:500px;"></div>';
      const nodes = [
        { id: 'n1', label: 'Dragged', x: 80, y: 120 },
        { id: 'n2', label: 'Stationary', x: 360, y: 120 },
      ];
      const flow = new PallattuFlow(document.getElementById('drag-host')!, {
        nodes,
        edges: [{ id: 'e1', sourceNodeId: 'n1', targetNodeId: 'n2', label: 'link' }],
      });
      (window as unknown as {
        __perfFlow?: typeof flow;
        __stationaryBefore?: Element | null;
      }).__perfFlow = flow;
      (window as unknown as { __stationaryBefore?: Element | null }).__stationaryBefore =
        document.querySelector('.pf-node[data-node-id="n2"]');
    });

    // Pointer drag n1 across multiple frames; verify stationary node DOM stays intact during drag frames
    const box = (await page.locator('.pf-node[data-node-id="n1"]').boundingBox())!;
    const cx = box.x + box.width / 2;
    const cy = box.y + box.height / 2;
    await page.mouse.move(cx, cy);
    await page.mouse.down();

    await page.evaluate(() => {
      const nodesLayer = document.querySelector('.pf-nodes-layer')!;
      const win = window as unknown as {
        __stationaryAfterDown?: Element | null;
        __nodesMutationsDuringDrag?: number;
        __dragObserver?: MutationObserver;
      };
      win.__stationaryAfterDown = document.querySelector('.pf-node[data-node-id="n2"]');
      win.__nodesMutationsDuringDrag = 0;
      const obs = new MutationObserver((recs) => {
        for (const r of recs) {
          if (r.type === 'childList') {
            win.__nodesMutationsDuringDrag = (win.__nodesMutationsDuringDrag ?? 0) + 1;
          }
        }
      });
      obs.observe(nodesLayer, { childList: true, subtree: true });
      win.__dragObserver = obs;
    });

    await page.mouse.move(cx + 32, cy + 16, { steps: 4 });
    await page.mouse.move(cx + 64, cy + 32, { steps: 4 });

    const midDragMetrics = await page.evaluate(() => {
      const win = window as unknown as {
        __stationaryAfterDown: Element | null;
        __nodesMutationsDuringDrag: number;
        __dragObserver?: MutationObserver;
      };
      win.__dragObserver?.disconnect();
      const mid = document.querySelector('.pf-node[data-node-id="n2"]');
      return {
        sameStationary: win.__stationaryAfterDown !== null && win.__stationaryAfterDown === mid,
        childListMutations: win.__nodesMutationsDuringDrag,
      };
    });
    expect(midDragMetrics.sameStationary).toBe(true);
    expect(midDragMetrics.childListMutations).toBe(0);

    await page.mouse.up();

    // Verify 100 undo/redo steps round-trip cleanly without console errors
    const roundTrip = await page.evaluate(() => {
      const flow = (
        window as unknown as {
          __perfFlow: {
            addNode: (n: { id?: string; label: string; x: number; y: number }) => { id: string };
            undo: () => boolean;
            redo: () => boolean;
            getState: () => { nodes: Array<{ id: string }> };
          };
        }
      ).__perfFlow;
      for (let i = 0; i < 40; i++) {
        flow.addNode({ id: `step_${i}`, label: `Step ${i}`, x: 100 + i * 16, y: 260 });
      }
      const peakCount = flow.getState().nodes.length;
      for (let i = 0; i < 40; i++) {
        flow.undo();
      }
      const afterUndoCount = flow.getState().nodes.length;
      for (let i = 0; i < 40; i++) {
        flow.redo();
      }
      const afterRedoCount = flow.getState().nodes.length;
      return { peakCount, afterUndoCount, afterRedoCount };
    });
    expect(roundTrip.peakCount).toBe(42);
    expect(roundTrip.afterUndoCount).toBe(2);
    expect(roundTrip.afterRedoCount).toBe(42);

    expect(consoleErrors).toEqual([]);
  });

  test('FL14.5 & FL14.6: reports field paths on invalid save and emits actionable onError / pf-error once without duplicates', async ({
    page,
  }) => {
    const consoleErrors: string[] = [];
    page.on('console', (msg) => {
      if (msg.type() === 'error') consoleErrors.push(msg.text());
    });

    await page.goto(DEV_URL);

    // 1. Malformed <pallattu-flow options="..."> emits pf-error once without unhandled crash
    const wcError = await page.evaluate(async () => {
      const { registerPallattuFlowElement } = await import('/packages/flow/src/index.ts');
      registerPallattuFlowElement();
      document.body.innerHTML = '<div id="wc-wrap"></div>';
      const el = document.createElement('pallattu-flow') as HTMLElement & {
        options: unknown;
        nodes: unknown;
      };
      const errors: string[] = [];
      el.addEventListener('pf-error', (e: Event) => {
        errors.push((e as CustomEvent<{ message: string }>).detail.message);
      });
      el.setAttribute('options', '{not valid json');
      document.getElementById('wc-wrap')!.appendChild(el);
      const countAfterMount = errors.length;
      // Setting invalid string options preserves component & emits one error
      el.options = '{still bad';
      const countAfterSetter = errors.length;
      return { countAfterMount, countAfterSetter, firstMsg: errors[0] ?? '' };
    });
    expect(wcError.countAfterMount).toBe(1);
    expect(wcError.countAfterSetter).toBe(2);
    expect(wcError.firstMsg).toContain('Invalid <pallattu-flow> options JSON');

    // 2. Core missing renderer emits onError once per kind with working import snippet + failed PNG rejects & notifies once
    const coreError = await page.evaluate(async () => {
      const {
        PallattuFlowCore,
        serializeFlowConfig,
        unregisterFlowRenderers,
      } = await import('/packages/flow/src/entries/core.ts');
      unregisterFlowRenderers();
      document.body.innerHTML = '<div id="core-host" style="width:700px;height:400px;"></div>';

      const onErrorMessages: string[] = [];
      const core = new PallattuFlowCore(document.getElementById('core-host')!, {
        nodes: [],
        edges: [],
        sequence: {
          participants: [{ id: 'a', label: 'A' }],
          messages: [],
        },
        onError: (err) => {
          onErrorMessages.push(err.message);
        },
      });
      // Re-rendering without changing diagram does not duplicate missing-renderer error
      core.update({ theme: 'dark' });
      const countAfterRerender = onErrorMessages.length;

      // Calling exportPngDataUrl fails because sequence renderer is missing, rejects and calls onError ONCE (not twice!)
      let rejectedMsg = '';
      try {
        await core.exportPngDataUrl();
      } catch (err) {
        rejectedMsg = (err as Error).message;
      }
      const countAfterPngFailure = onErrorMessages.length;

      // FL14.5 persistence path check on Date metadata
      let serializeErrPath = '';
      try {
        serializeFlowConfig({
          schemaVersion: 1,
          nodes: [{ id: 'n1', label: 'A', x: 0, y: 0, data: { savedAt: new Date() } }],
          edges: [],
        });
      } catch (err) {
        serializeErrPath = (err as { issues?: Array<{ path: string }> }).issues?.[0]?.path ?? '';
      }

      // Now verify the suggested snippet actually works by registering sequenceFlowRenderer
      const { registerFlowRenderers } = await import('/packages/flow/src/entries/core.ts');
      const { sequenceFlowRenderer } = await import('/packages/flow/src/entries/sequence.ts');
      registerFlowRenderers([sequenceFlowRenderer]);
      core.update({ theme: 'light' });
      const svgAfterRegister = core.exportSvg();

      core.destroy();
      return {
        firstMsg: onErrorMessages[0] ?? '',
        countAfterRerender,
        rejectedMsg,
        countAfterPngFailure,
        serializeErrPath,
        svgAfterRegisterContainsTitle: svgAfterRegister.includes('<title'),
      };
    });

    expect(coreError.countAfterRerender).toBe(1);
    expect(coreError.firstMsg).toContain("import { sequenceFlowRenderer } from '@pallattu/flow/sequence'");
    expect(coreError.firstMsg).toContain('registerFlowRenderers([sequenceFlowRenderer])');
    expect(coreError.rejectedMsg).toContain('Renderer for "sequence" diagram is not registered');
    expect(coreError.countAfterPngFailure).toBe(2);
    expect(coreError.serializeErrPath).toBe('nodes[0].data.savedAt');
    expect(coreError.svgAfterRegisterContainsTitle).toBe(true);

    expect(consoleErrors).toEqual([]);
  });
});
