import { expect, test } from '@playwright/test';

const DEV_URL = 'http://127.0.0.1:4173';

test.describe('Flow FL15 Batch 4: Save/Reopen, Ports/Reconnection, Find/Trace', () => {
  test('FL15.1: saves JSON with metadata/diagramKind/viewport, reopens cleanly, previews invalid JSON safely, and preserves dirty state on failed host save', async ({
    page,
  }) => {
    const consoleErrors: string[] = [];
    page.on('console', (msg) => {
      if (msg.type() === 'error') consoleErrors.push(msg.text());
    });

    await page.goto(DEV_URL);
    const result = await page.evaluate(async () => {
      const { PallattuFlowEditor } = await import('/packages/flow/src/entries/editor.ts');
      document.body.innerHTML = '<div id="host" style="width:980px;height:660px;"></div>';

      let shouldFailSave = true;
      let dirtyEvents: Array<{ dirty: boolean }> = [];
      let hostErrors: string[] = [];
      let lastSavedJson = '';

      const host = document.getElementById('host')!;
      const editor = new PallattuFlowEditor(host, {
        documentId: 'pipeline-1',
        documentTitle: 'ETL Architecture',
        documentMetadata: { team: 'analytics', tier: 1 },
        diagramKind: 'er',
        direction: 'TB',
        viewport: { x: 48, y: 32, zoom: 1.2 },
        nodes: [
          {
            id: 'orders',
            label: 'Orders',
            shape: 'entity',
            x: 80,
            y: 64,
            fields: [{ name: 'id', type: 'uuid', key: 'PK' }],
          },
          {
            id: 'items',
            label: 'Items',
            shape: 'entity',
            x: 320,
            y: 64,
            fields: [{ name: 'order_id', type: 'uuid', key: 'FK' }],
          },
        ],
        edges: [{ id: 'e1', sourceNodeId: 'orders', targetNodeId: 'items', label: 'has' }],
        onDirtyChange: (dirty) => {
          dirtyEvents.push({ dirty });
        },
        onError: (err) => {
          hostErrors.push(err.message);
        },
        onSave: async (_snap, json) => {
          if (shouldFailSave) {
            throw new Error('503 Storage unavailable');
          }
          lastSavedJson = json;
        },
      });

      const dirtyInitial = editor.isDirty();
      const dirtyBadgeInitial = document.querySelector('[data-pfe-dirty-badge]')?.getAttribute('data-dirty');

      // Edit node coordinate -> dirty flips true
      editor.updateNode('orders', { x: 144, y: 96 });
      const dirtyAfterEdit = editor.isDirty();
      const dirtyBadgeAfterEdit = document.querySelector('[data-pfe-dirty-badge]')?.getAttribute('data-dirty');

      // Failed host save preserves dirty state & open edits and shows alert
      const saveFailedResult = await editor.saveDocument({ includeViewport: true });
      const dirtyAfterFailedSave = editor.isDirty();
      const docErrorAfterFailedSave = document.querySelector('[data-pfe-doc-error]')?.textContent ?? '';
      const editedXStillIntact = editor.getState().nodes.find((n) => n.id === 'orders')!.x;

      // Preview invalid JSON leaves open document intact
      const badPreview = editor.previewImportJson('{"schemaVersion":99,"nodes":[],"edges":[]}');
      const badImport = editor.importJson('{broken json');
      const docErrorAfterBadImport = document.querySelector('[data-pfe-doc-error]')?.textContent ?? '';
      const countStillIntact = editor.getState().nodes.length;

      // Succeed save, export JSON, close, reopen in a fresh editor
      shouldFailSave = false;
      const saveOkResult = await editor.saveDocument({ includeViewport: true });
      const dirtyAfterGoodSave = editor.isDirty();
      editor.destroy();

      const editor2 = new PallattuFlowEditor(host, { nodes: [], edges: [] });
      const importRes = editor2.importJson(lastSavedJson, { recordHistory: false, restoreViewport: true });
      const reopened = editor2.getState();
      editor2.destroy();

      return {
        dirtyInitial,
        dirtyBadgeInitial,
        dirtyAfterEdit,
        dirtyBadgeAfterEdit,
        saveFailedResult,
        dirtyAfterFailedSave,
        docErrorAfterFailedSave,
        editedXStillIntact,
        badPreviewOk: badPreview.ok,
        badImportOk: badImport.ok,
        docErrorAfterBadImport,
        countStillIntact,
        saveOkResult,
        dirtyAfterGoodSave,
        importOk: importRes.ok,
        reopenedX: reopened.nodes.find((n) => n.id === 'orders')!.x,
        reopenedY: reopened.nodes.find((n) => n.id === 'orders')!.y,
        reopenedDirection: reopened.direction,
        reopenedKind: reopened.diagramKind,
        reopenedId: reopened.documentId,
        reopenedTitle: reopened.documentTitle,
        reopenedMeta: reopened.documentMetadata,
        reopenedViewport: reopened.viewport,
        reopenedDirty: reopened.dirty,
        dirtyEvents,
        hostErrorsCount: hostErrors.length,
      };
    });

    expect(result.dirtyInitial).toBe(false);
    expect(result.dirtyBadgeInitial).toBe('false');
    expect(result.dirtyAfterEdit).toBe(true);
    expect(result.dirtyBadgeAfterEdit).toBe('true');
    expect(result.saveFailedResult).toBe(false);
    expect(result.dirtyAfterFailedSave).toBe(true);
    expect(result.docErrorAfterFailedSave).toContain('503 Storage unavailable');
    expect(result.editedXStillIntact).toBe(144);
    expect(result.badPreviewOk).toBe(false);
    expect(result.badImportOk).toBe(false);
    expect(result.docErrorAfterBadImport).toContain('Import failed:');
    expect(result.countStillIntact).toBe(2);
    expect(result.saveOkResult).toBe(true);
    expect(result.dirtyAfterGoodSave).toBe(false);
    expect(result.importOk).toBe(true);
    expect(result.reopenedX).toBe(144);
    expect(result.reopenedY).toBe(96);
    expect(result.reopenedDirection).toBe('TB');
    expect(result.reopenedKind).toBe('er');
    expect(result.reopenedId).toBe('pipeline-1');
    expect(result.reopenedTitle).toBe('ETL Architecture');
    expect(result.reopenedMeta).toEqual({ team: 'analytics', tier: 1 });
    expect(result.reopenedViewport).toEqual({ x: 48, y: 32, zoom: 1.2 });
    expect(result.reopenedDirty).toBe(false);
    expect(result.dirtyEvents.length).toBeGreaterThanOrEqual(2);
    expect(result.hostErrorsCount).toBeGreaterThanOrEqual(2);
    expect(consoleErrors).toEqual([]);
  });

  test('FL15.2: adds/edits ports, reconnects edges via inspector and handles (keyboard + Escape cancel), explains rejections, and supports 1-step undo', async ({
    page,
  }) => {
    const consoleErrors: string[] = [];
    page.on('console', (msg) => {
      if (msg.type() === 'error') consoleErrors.push(msg.text());
    });

    await page.goto(DEV_URL);
    await page.evaluate(async () => {
      const { PallattuFlowEditor } = await import('/packages/flow/src/entries/editor.ts');
      document.body.innerHTML = '<div id="host" style="width:1000px;height:660px;"></div>';

      const editor = new PallattuFlowEditor(document.getElementById('host')!, {
        nodes: [
          {
            id: 'src',
            label: 'Source',
            x: 64,
            y: 120,
            ports: [{ id: 'out_json', label: 'JSON', direction: 'out', dataType: 'json', maxConnections: 1 }],
          },
          {
            id: 'dst1',
            label: 'Target A',
            x: 360,
            y: 64,
            ports: [{ id: 'in_json', label: 'In JSON', direction: 'in', dataType: 'json', maxConnections: 2 }],
          },
          {
            id: 'dst2',
            label: 'Target B',
            x: 360,
            y: 224,
            ports: [
              { id: 'in_json_2', label: 'Alt JSON', direction: 'in', dataType: 'json' },
              { id: 'in_xml_bad', label: 'XML Only', direction: 'in', dataType: 'xml' },
            ],
          },
        ],
        edges: [
          {
            id: 'edge-main',
            sourceNodeId: 'src',
            sourcePortId: 'out_json',
            targetNodeId: 'dst1',
            targetPortId: 'in_json',
            label: 'Preserve Me',
          },
        ],
      });
      (window as unknown as { __fl15Editor?: typeof editor }).__fl15Editor = editor;
    });

    // 1. Select dst1 and add a port via Inspector, editing its label, direction, side, type, capacity
    await page.locator('.pf-node[data-node-id="dst1"]').click();
    await page.locator('[data-pfe-add-port]').click();
    const addedPortCard = page.locator('[data-pfe-ports-section] [data-pfe-port-id]').nth(1);
    await expect(addedPortCard).toBeVisible();
    await addedPortCard.locator('input[data-pfe-prop$=":label"]').fill('Overflow');
    await addedPortCard.locator('select[data-pfe-prop$=":side"]').selectOption('bottom');
    await addedPortCard.locator('input[data-pfe-prop$=":dataType"]').fill('json');
    await addedPortCard.locator('input[data-pfe-prop$=":maxConnections"]').fill('3');
    await addedPortCard.locator('input[data-pfe-prop$=":maxConnections"]').dispatchEvent('change');

    // 2. Select edge-main, verify endpoint handles + inspector rejection on incompatible xml port
    await page.evaluate(() => {
      (window as unknown as {
        __fl15Editor: { getFlow: () => { selectEdges: (ids: string[]) => void } };
      }).__fl15Editor
        .getFlow()
        .selectEdges(['edge-main']);
    });

    const targetHandle = page.locator('.pf-edge-handle[data-edge-id="edge-main"][data-endpoint="target"]');
    await expect(targetHandle).toBeVisible();

    // Try reconnecting to incompatible port via inspector
    await page.locator('[data-pfe-inspector] select[data-pfe-prop="targetNodeId"]').selectOption('dst2');
    // Immediately switched cleanly to compatible port in_json_2 on dst2; now pick incompatible in_xml_bad
    await page.locator('[data-pfe-inspector] select[data-pfe-prop="targetPortId"]').selectOption('in_xml_bad');

    const afterRejection = await page.evaluate(() => {
      const ed = (window as unknown as {
        __fl15Editor: {
          getState: () => {
            edges: Array<{ id: string; label?: string; targetNodeId: string; targetPortId?: string }>;
          };
        };
      }).__fl15Editor;
      return {
        alertText: document.querySelector('[data-pfe-reconnect-error]')?.textContent ?? '',
        edge: ed.getState().edges[0],
        selectVal: (
          document.querySelector('[data-pfe-inspector] select[data-pfe-prop="targetPortId"]') as HTMLSelectElement
        ).value,
      };
    });
    expect(afterRejection.alertText).toContain('json');
    expect(afterRejection.alertText).toContain('xml');
    expect(afterRejection.edge?.id).toBe('edge-main');
    expect(afterRejection.edge?.label).toBe('Preserve Me');
    expect(afterRejection.edge?.targetNodeId).toBe('dst2');
    expect(afterRejection.edge?.targetPortId).toBe('in_json_2');
    expect(afterRejection.selectVal).toBe('in_json_2');

    // 3. Test keyboard reconnect handle: Enter -> Escape cancel -> zero change, then Enter -> dst1:in_json -> 1-step undo
    await targetHandle.focus();
    await page.keyboard.press('Enter');
    await expect(targetHandle).toHaveAttribute('data-pending', 'true');
    await page.keyboard.press('Escape');
    const afterEsc = await page.evaluate(() => {
      const ed = (window as unknown as {
        __fl15Editor: { getState: () => { edges: Array<{ targetNodeId: string; targetPortId?: string }> } };
      }).__fl15Editor;
      return ed.getState().edges[0];
    });
    expect(afterEsc?.targetNodeId).toBe('dst2');

    await targetHandle.focus();
    await page.keyboard.press('Enter');
    const dst1Port = page.locator('.pf-port[data-node-id="dst1"][data-port-id="in_json"]');
    await dst1Port.focus();
    await page.keyboard.press('Enter');

    const afterKeyboardReconnect = await page.evaluate(() => {
      const ed = (window as unknown as {
        __fl15Editor: {
          getState: () => { edges: Array<{ id: string; label?: string; targetNodeId: string; targetPortId?: string }> };
          undo: () => boolean;
        };
      }).__fl15Editor;
      const reconnected = ed.getState().edges[0];
      ed.undo();
      const undone = ed.getState().edges[0];
      return { reconnected, undone };
    });

    expect(afterKeyboardReconnect.reconnected?.id).toBe('edge-main');
    expect(afterKeyboardReconnect.reconnected?.label).toBe('Preserve Me');
    expect(afterKeyboardReconnect.reconnected?.targetNodeId).toBe('dst1');
    expect(afterKeyboardReconnect.undone?.targetNodeId).toBe('dst2');
    expect(consoleErrors).toEqual([]);
  });

  test('FL15.3: searches by ID/label/type/field, centers/focuses matches, traces cyclic incoming/outgoing paths + disconnected nodes, and restores prior viewport without touching undo history', async ({
    page,
  }) => {
    const consoleErrors: string[] = [];
    page.on('console', (msg) => {
      if (msg.type() === 'error') consoleErrors.push(msg.text());
    });

    await page.goto(DEV_URL);
    await page.evaluate(async () => {
      const { PallattuFlow } = await import('/packages/flow/src/index.ts');
      document.body.innerHTML = '<div id="host" style="width:760px;height:460px;"></div>';

      const flow = new PallattuFlow(document.getElementById('host')!, {
        viewport: { x: 18, y: 24, zoom: 1 },
        nodes: [
          { id: 'gw', label: 'Ingress Gateway', type: 'gateway', x: 64, y: 96 },
          {
            id: 'orders',
            label: 'Orders Entity',
            type: 'entity',
            shape: 'entity',
            x: 1120,
            y: 640,
            fields: [{ name: 'tracking_uuid', type: 'uuid', key: 'PK' }],
          },
          { id: 'billing', label: 'Billing Worker', type: 'worker', x: 1440, y: 640 },
          { id: 'orphan', label: 'Orphan Node', type: 'archive', x: 320, y: 280 },
        ],
        edges: [
          { id: 'e1', sourceNodeId: 'gw', targetNodeId: 'orders', label: 'create' },
          { id: 'e2', sourceNodeId: 'orders', targetNodeId: 'billing', label: 'charge' },
          { id: 'e3', sourceNodeId: 'billing', targetNodeId: 'gw', label: 'callback' },
        ],
      });
      (window as unknown as { __findFlow?: typeof flow }).__findFlow = flow;
    });

    // Open Find panel via Ctrl/Cmd+F
    await page.locator('.pf-viewport').focus();
    await page.keyboard.press('Control+f');
    const findInput = page.locator('[data-pf-find-input]');
    await expect(findInput).toBeFocused();

    // 1. No matches state
    await findInput.fill('nonexistent_xyz');
    await expect(page.locator('[data-pf-find-status]')).toHaveText('No matches');

    // 2. Search by ER field -> click result -> centers viewport and focuses node
    await findInput.fill('tracking_uuid');
    const hit = page.locator('[data-pf-find-hit="orders"]');
    await expect(hit).toBeVisible();
    await hit.click();

    const afterFocus = await page.evaluate(() => {
      const flow = (window as unknown as {
        __findFlow: { getState: () => { viewport: { x: number; y: number; zoom: number }; canUndo: boolean; dirty: boolean } };
      }).__findFlow;
      return {
        activeNodeId: document.activeElement?.getAttribute('data-node-id'),
        highlighted: document.querySelector('.pf-node[data-node-id="orders"]')?.getAttribute('data-highlighted'),
        viewport: flow.getState().viewport,
        canUndo: flow.getState().canUndo,
        dirty: flow.getState().dirty,
      };
    });
    expect(afterFocus.activeNodeId).toBe('orders');
    expect(afterFocus.highlighted).toBe('true');
    expect(afterFocus.viewport.x).toBeLessThan(-200);
    expect(afterFocus.canUndo).toBe(false);
    expect(afterFocus.dirty).toBe(false);

    // 3. Trace outgoing and incoming cyclic dependencies via panel buttons
    await page.locator('[data-pf-trace="outgoing"]').click();
    await expect(page.locator('[data-pf-trace-edges]')).toContainText('Orders Entity -> Billing Worker: charge');
    await expect(page.locator('.pf-edge-group[data-edge-id="e2"]')).toHaveAttribute('data-highlighted', 'true');
    await expect(page.locator('.pf-node[data-node-id="orphan"]')).toHaveAttribute('data-dimmed', 'true');

    // 4. Trace disconnected node cleanly
    await findInput.fill('orphan');
    await page.locator('[data-pf-find-hit="orphan"]').click();
    await page.locator('[data-pf-trace="incoming"]').click();
    await expect(page.locator('[data-pf-trace-edges]')).toContainText('No incoming connections for Orphan Node');

    // 5. Restore prior viewport and check history remains untouched
    await page.locator('[data-pf-find-restore]').click();
    const afterRestore = await page.evaluate(() => {
      const flow = (window as unknown as {
        __findFlow: { getState: () => { viewport: { x: number; y: number; zoom: number }; canUndo: boolean; dirty: boolean } };
      }).__findFlow;
      return flow.getState();
    });
    expect(afterRestore.viewport).toEqual({ x: 18, y: 24, zoom: 1 });
    expect(afterRestore.canUndo).toBe(false);
    expect(afterRestore.dirty).toBe(false);
    expect(consoleErrors).toEqual([]);
  });
});
