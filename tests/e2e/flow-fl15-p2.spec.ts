import { expect, test } from '@playwright/test';

const DEV_URL = 'http://127.0.0.1:4173';

test.describe('Flow FL15 Batch 5: Clipboard, Group/Swimlane Authoring, and Align/Distribute/Resize', () => {
  test('FL15.4: copies/pastes/duplicates selected nodes and internal links with new IDs, unlocks copies, 1-step undo, and leaves text input clipboard intact', async ({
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
            id: 'a',
            label: 'Locked Origin',
            locked: true,
            x: 64,
            y: 80,
            ports: [{ id: 'out', direction: 'out', dataType: 'json' }],
          },
          {
            id: 'b',
            label: 'Middle Step',
            x: 288,
            y: 80,
            ports: [
              { id: 'in', direction: 'in', dataType: 'json' },
              { id: 'out', direction: 'out', dataType: 'json' },
            ],
          },
          {
            id: 'c',
            label: 'External Sink',
            x: 528,
            y: 80,
            ports: [{ id: 'in', direction: 'in', dataType: 'json' }],
          },
        ],
        edges: [
          { id: 'e_int', sourceNodeId: 'a', sourcePortId: 'out', targetNodeId: 'b', targetPortId: 'in', label: 'internal' },
          { id: 'e_ext', sourceNodeId: 'b', sourcePortId: 'out', targetNodeId: 'c', targetPortId: 'in', label: 'external' },
        ],
      });
      editor.getFlow().selectNodes(['a', 'b']);
      (window as unknown as { __clipEditor?: typeof editor }).__clipEditor = editor;
    });

    // Duplicate selection via Control+c then Control+v inside canvas
    await page.locator('.pf-node[data-node-id="b"]').focus();
    await page.keyboard.press('Control+c');
    await page.keyboard.press('Control+v');

    const afterPaste = await page.evaluate(() => {
      const ed = (window as unknown as {
        __clipEditor: {
          getState: () => {
            nodes: Array<{ id: string; locked?: boolean; x: number; y: number }>;
            edges: Array<{ id: string; sourceNodeId: string; targetNodeId: string }>;
            selectedNodeIds: string[];
          };
          undo: () => boolean;
        };
      }).__clipEditor;
      const st = ed.getState();
      return {
        nodeCount: st.nodes.length,
        edgeCount: st.edges.length,
        selected: st.selectedNodeIds,
        copyNodeA: st.nodes.find((n) => n.id === 'a-copy'),
        copyEdge: st.edges.find((e) => e.id === 'e_int-copy'),
      };
    });

    expect(afterPaste.nodeCount).toBe(5);
    expect(afterPaste.edgeCount).toBe(3); // external edge e_ext excluded!
    expect(afterPaste.selected).toEqual(['a-copy', 'b-copy']);
    expect(afterPaste.copyNodeA?.locked).toBeUndefined();
    expect(afterPaste.copyEdge).toMatchObject({ sourceNodeId: 'a-copy', targetNodeId: 'b-copy' });

    // Select a single unlocked copy and confirm Control+c inside inspector input is NOT intercepted by canvas copy
    await page.locator('.pf-node[data-node-id="b-copy"]').click();
    const labelIn = page.locator('[data-pfe-inspector] input[data-pfe-prop="label"]');
    await labelIn.focus();
    await page.keyboard.press('Control+c');
    await page.keyboard.press('Control+d');
    const countAfterInputShortcut = await page.evaluate(() => {
      const ed = (window as unknown as {
        __clipEditor: { getState: () => { nodes: Array<{ id: string }> }; undo: () => boolean };
      }).__clipEditor;
      const beforeUndo = ed.getState().nodes.length;
      ed.undo();
      const afterUndo = ed.getState().nodes.length;
      return { beforeUndo, afterUndo };
    });
    expect(countAfterInputShortcut.beforeUndo).toBe(5);
    expect(countAfterInputShortcut.afterUndo).toBe(3);
    expect(consoleErrors).toEqual([]);
  });

  test('FL15.5: creates, renames, nests (rejecting cycles), collapses/expands preserving cross-group edges, moves nodes across lanes by keyboard, ungroups, and reloads JSON', async ({
    page,
  }) => {
    const consoleErrors: string[] = [];
    page.on('console', (msg) => {
      if (msg.type() === 'error') consoleErrors.push(msg.text());
    });

    await page.goto(DEV_URL);
    await page.evaluate(async () => {
      const { PallattuFlowEditor } = await import('/packages/flow/src/entries/editor.ts');
      document.body.innerHTML = '<div id="host" style="width:1020px;height:680px;"></div>';

      const editor = new PallattuFlowEditor(document.getElementById('host')!, {
        layoutMode: 'swimlane',
        nodes: [
          { id: 'n1', label: 'Intake', x: 64, y: 64, groupId: 'g1' },
          { id: 'n2', label: 'Verify', x: 256, y: 64, groupId: 'g1' },
          { id: 'n3', label: 'Approve', x: 64, y: 240, groupId: 'g2' },
          { id: 'n4', label: 'Float A', x: 288, y: 240 },
          { id: 'n5', label: 'Float B', x: 480, y: 240 },
        ],
        edges: [
          { id: 'e_intra', sourceNodeId: 'n1', targetNodeId: 'n2', label: 'step' },
          { id: 'e_cross', sourceNodeId: 'n2', targetNodeId: 'n3', label: 'handoff' },
        ],
        groups: [
          { id: 'g1', label: 'Intake Lane' },
          { id: 'g2', label: 'Review Lane' },
        ],
      });
      (window as unknown as { __grpEditor?: typeof editor }).__grpEditor = editor;
    });

    // 1. Create group from multi-selection via Inspector
    await page.evaluate(() => {
      (window as unknown as {
        __grpEditor: { getFlow: () => { selectNodes: (ids: string[]) => void } };
      }).__grpEditor
        .getFlow()
        .selectNodes(['n4', 'n5']);
    });
    await page.locator('[data-pfe-action="group-selection"]').click();

    // 2. Clear selection to manage groups: rename group, nest g2 -> g1, trigger cycle rejection on g1 -> g2
    await page.evaluate(() => {
      (window as unknown as {
        __grpEditor: { getFlow: () => { clearSelection: () => void } };
      }).__grpEditor
        .getFlow()
        .clearSelection();
    });
    const renameIn = page.locator('[data-pfe-inspector] input[data-pfe-prop="group:g2:label"]');
    await renameIn.fill('Approval Lane');
    await renameIn.dispatchEvent('change');
    await page.locator('[data-pfe-group-parent="g2"]').selectOption('g1');
    // Attempting g1.parentGroupId = g2 creates cycle g1 <-> g2
    await page.locator('[data-pfe-group-parent="g1"]').selectOption('g2');
    await expect(page.locator('[data-pfe-group-error]')).toContainText('cycle');

    // Unnest g2 before testing collapse + cross-group edge routing + keyboard lane move
    await page.locator('[data-pfe-group-parent="g2"]').selectOption('');
    await page.locator('.pf-group-collapse-btn[data-group-collapse="g1"]').click();

    await expect(page.locator('.pf-node[data-node-id="n1"]')).toHaveCount(0);
    await expect(page.locator('.pf-edge-group[data-edge-id="e_intra"]')).toHaveCount(0);
    await expect(page.locator('.pf-edge-group[data-edge-id="e_cross"]')).toHaveCount(1);

    // Expand g1 back
    await page.locator('.pf-group-collapse-btn[data-group-collapse="g1"]').click();
    await expect(page.locator('.pf-node[data-node-id="n1"]')).toHaveCount(1);

    // Keyboard lane move: select n1 and press Alt+Shift+ArrowDown to move from g1 -> g2
    await page.locator('.pf-node[data-node-id="n1"]').click();
    await page.keyboard.press('Alt+Shift+ArrowDown');

    const laneMovedAndReloaded = await page.evaluate(() => {
      const ed = (window as unknown as {
        __grpEditor: {
          getState: () => {
            nodes: Array<{ id: string; groupId?: string }>;
            groups: Array<{ id: string; label: string; collapsed?: boolean }>;
          };
          exportJson: () => string;
          importJson: (raw: string) => { ok: boolean };
          ungroup: (gid: string) => boolean;
          undo: () => boolean;
        };
      }).__grpEditor;
      const movedGroup = ed.getState().nodes.find((n) => n.id === 'n1')?.groupId;
      ed.ungroup('group-3');
      const afterUngroupCount = ed.getState().groups.length;
      ed.undo();
      const restoredCount = ed.getState().groups.length;
      const json = ed.exportJson();
      const reimported = ed.importJson(json).ok;
      return {
        movedGroup,
        afterUngroupCount,
        restoredCount,
        reimported,
        finalGroupCount: ed.getState().groups.length,
      };
    });

    expect(laneMovedAndReloaded.movedGroup).toBe('g2');
    expect(laneMovedAndReloaded.afterUngroupCount).toBe(2);
    expect(laneMovedAndReloaded.restoredCount).toBe(3);
    expect(laneMovedAndReloaded.reimported).toBe(true);
    expect(laneMovedAndReloaded.finalGroupCount).toBe(3);
    expect(consoleErrors).toEqual([]);
  });

  test('FL15.8: previews and commits align, distribute, match size in 1 step skipping locked nodes, and resizes via handle with rerouted edges', async ({
    page,
  }) => {
    const consoleErrors: string[] = [];
    page.on('console', (msg) => {
      if (msg.type() === 'error') consoleErrors.push(msg.text());
    });

    await page.goto(DEV_URL);
    await page.evaluate(async () => {
      const { PallattuFlowEditor } = await import('/packages/flow/src/entries/editor.ts');
      document.body.innerHTML = '<div id="host" style="width:1020px;height:680px;"></div>';

      const editor = new PallattuFlowEditor(document.getElementById('host')!, {
        gridSize: 16,
        snapToGrid: true,
        nodes: [
          { id: 'n1', label: 'Circle', shape: 'circle', x: 64, y: 64, width: 96, height: 64 },
          { id: 'n2', label: 'Diamond', shape: 'diamond', x: 240, y: 128, width: 144, height: 80 },
          { id: 'n3', label: 'Rect', shape: 'rect', x: 544, y: 208, width: 160, height: 64 },
          { id: 'n4', label: 'Locked', shape: 'rounded', x: 112, y: 320, width: 160, height: 64, locked: true },
        ],
        edges: [{ id: 'e1', sourceNodeId: 'n1', targetNodeId: 'n2', label: 'link' }],
      });
      editor.getFlow().selectNodes(['n1', 'n2', 'n3', 'n4']);
      (window as unknown as { __alignEditor?: typeof editor }).__alignEditor = editor;
    });

    // Hover/focus Align Top shows preview rects before clicking
    const alignTopBtn = page.locator('[data-pfe-align="top"]');
    await alignTopBtn.focus();
    await expect(page.locator('.pf-preview-box')).toHaveCount(3);
    await alignTopBtn.click();

    // Match width and distribute horizontally in 1 step each
    await page.locator('[data-pfe-match-size="width"]').click();
    await page.locator('[data-pfe-distribute="horizontal"]').click();

    const afterMulti = await page.evaluate(() => {
      const ed = (window as unknown as {
        __alignEditor: {
          getState: () => {
            nodes: Array<{ id: string; x: number; y: number; width?: number; height?: number }>;
          };
          undo: () => boolean;
        };
      }).__alignEditor;
      const nodes = ed.getState().nodes;
      const n1 = nodes.find((n) => n.id === 'n1')!;
      const n2 = nodes.find((n) => n.id === 'n2')!;
      const n3 = nodes.find((n) => n.id === 'n3')!;
      const n4 = nodes.find((n) => n.id === 'n4')!;
      ed.undo(); // undoes distribute in 1 step
      const n2AfterUndo = ed.getState().nodes.find((n) => n.id === 'n2')!.x;
      return { n1, n2, n3, n4, n2AfterUndo };
    });

    expect(afterMulti.n1.y).toBe(64);
    expect(afterMulti.n2.y).toBe(64);
    expect(afterMulti.n3.y).toBe(64);
    expect(afterMulti.n4.y).toBe(320); // locked node skipped!
    expect(afterMulti.n2.width).toBe(96);
    expect(afterMulti.n3.width).toBe(96);
    expect(afterMulti.n2AfterUndo).toBe(240);

    // Single-node resize via keyboard handle + edge rerouting
    await page.locator('.pf-node[data-node-id="n1"]').click();
    const resizeHandle = page.locator('.pf-resize-handle[data-node-id="n1"]');
    await expect(resizeHandle).toBeVisible();
    await resizeHandle.focus();
    await page.keyboard.press('ArrowRight');
    await page.keyboard.press('ArrowDown');

    const afterResize = await page.evaluate(() => {
      const ed = (window as unknown as {
        __alignEditor: { getState: () => { nodes: Array<{ id: string; width?: number; height?: number }> } };
      }).__alignEditor;
      return {
        n1: ed.getState().nodes.find((n) => n.id === 'n1'),
        edgePath: document.querySelector('.pf-edge-group[data-edge-id="e1"] .pf-edge-path')?.getAttribute('d') ?? '',
      };
    });

    expect(afterResize.n1?.width).toBe(112); // 96 + 16
    expect(afterResize.n1?.height).toBe(80); // 64 + 16
    expect(afterResize.edgePath.length).toBeGreaterThan(5);
    expect(consoleErrors).toEqual([]);
  });
});
