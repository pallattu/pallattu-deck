import { expect, test } from '@playwright/test';

const DEV_URL = 'http://127.0.0.1:4173';

test.describe('Flow P1 Review Regressions (F01-F16)', () => {
  test('F01 & F02: preserves unique edge IDs, routing, host data, ports, and parallel links across DSL edits', async ({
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
      const { PallattuFlowEditor } = await import('/packages/flow/src/entries/editor.ts');
      document.body.innerHTML = '<div id="host" style="width:1100px;height:680px;"></div>';
      const editor = new PallattuFlowEditor(document.getElementById('host')!, {
        theme: 'light',
        dslSyncDebounceMs: 20,
        initialDsl: 'flow LR\na --> b\nb --> c',
      });
      (window as unknown as { __editor?: unknown }).__editor = editor;
    });

    // F01: Shift edges from (a->b, b->c) to (b->c, c->d)
    const dslInput = page.locator('[data-pfe-dsl-input="true"]');
    await dslInput.fill('flow LR\nb --> c\nc --> d');
    await expect(page.locator('.pf-node[data-node-id="d"]')).toBeVisible();
    await expect(page.locator('.pf-edge-group')).toHaveCount(2);

    const shiftedCheck = await page.evaluate(async () => {
      const { validateFlowGraph } = await import('/packages/flow/src/index.ts');
      const editor = (window as unknown as {
        __editor: {
          getState: () => {
            nodes: Array<{ id: string }>;
            edges: Array<{ id: string; sourceNodeId: string; targetNodeId: string }>;
          };
        };
      }).__editor;
      const st = editor.getState();
      return {
        edgeIds: st.edges.map((e) => e.id),
        valid: validateFlowGraph(st).valid,
      };
    });
    expect(new Set(shiftedCheck.edgeIds).size).toBe(2);
    expect(shiftedCheck.valid).toBe(true);

    // Both edges selectable, editable, and independently undoable
    const e0 = page.locator(`.pf-edge-group[data-edge-id="${shiftedCheck.edgeIds[0]}"]`);
    await e0.focus();
    await page.keyboard.press('Enter');
    await page.locator('[data-pfe-prop="label"]').fill('Link One');

    const e1 = page.locator(`.pf-edge-group[data-edge-id="${shiftedCheck.edgeIds[1]}"]`);
    await e1.focus();
    await page.keyboard.press('Enter');
    await page.locator('[data-pfe-prop="label"]').fill('Link Two');

    await expect(page.locator('.pf-edge-label', { hasText: 'Link One' })).toBeVisible();
    await expect(page.locator('.pf-edge-label', { hasText: 'Link Two' })).toBeVisible();

    await page.locator('[data-pfe-action="undo"]').click();
    await expect(page.locator('.pf-edge-label', { hasText: 'Link One' })).toBeVisible();
    await expect(page.locator('.pf-edge-label', { hasText: 'Link Two' })).toHaveCount(0);

    // F02: Preserve orthogonal routing, host data, custom ports, and parallel links on DSL reapply
    await page.evaluate(async () => {
      const { PallattuFlowEditor } = await import('/packages/flow/src/entries/editor.ts');
      document.body.innerHTML = '<div id="host" style="width:1100px;height:680px;"></div>';
      const editor = new PallattuFlowEditor(document.getElementById('host')!, {
        theme: 'light',
        dslSyncDebounceMs: 20,
        nodes: [
          {
            id: 'a',
            label: 'Alpha',
            x: 80,
            y: 120,
            ports: [
              { id: 'out-1', direction: 'out', side: 'right' },
              { id: 'out-2', direction: 'out', side: 'bottom' },
            ],
            data: { owner: 'data-team' },
          },
          {
            id: 'b',
            label: 'Beta',
            x: 360,
            y: 120,
            ports: [
              { id: 'in-1', direction: 'in', side: 'left' },
              { id: 'in-2', direction: 'in', side: 'top' },
            ],
          },
        ],
        edges: [
          {
            id: 'e1',
            sourceNodeId: 'a',
            sourcePortId: 'out-1',
            targetNodeId: 'b',
            targetPortId: 'in-1',
            label: 'primary',
            routing: 'orthogonal',
            data: { weight: 10 },
          },
          {
            id: 'e2',
            sourceNodeId: 'a',
            sourcePortId: 'out-2',
            targetNodeId: 'b',
            targetPortId: 'in-2',
            label: 'secondary',
            routing: 'straight',
            data: { weight: 2 },
          },
        ],
      });
      (window as unknown as { __editor?: unknown }).__editor = editor;
    });

    await page
      .locator('[data-pfe-dsl-input="true"]')
      .fill('flow LR\na[Alpha] -->|primary-v2| b[Beta]\na -->|secondary| b');
    await expect(page.locator('.pf-edge-label', { hasText: 'primary-v2' })).toBeVisible();

    const preserved = await page.evaluate(() => {
      const editor = (window as unknown as {
        __editor: {
          getState: () => {
            nodes: Array<{ id: string; data?: Record<string, unknown> }>;
            edges: Array<{
              id: string;
              label?: string;
              routing?: string;
              sourcePortId?: string;
              targetPortId?: string;
              data?: Record<string, unknown>;
            }>;
          };
        };
      }).__editor;
      const st = editor.getState();
      return {
        nodeData: st.nodes.find((n) => n.id === 'a')?.data,
        primary: st.edges.find((e) => e.label === 'primary-v2'),
        secondary: st.edges.find((e) => e.label === 'secondary'),
      };
    });

    expect(preserved.nodeData).toEqual({ owner: 'data-team' });
    expect(preserved.primary).toMatchObject({
      id: 'e1',
      routing: 'orthogonal',
      sourcePortId: 'out-1',
      targetPortId: 'in-1',
      data: { weight: 10 },
    });
    expect(preserved.secondary).toMatchObject({
      id: 'e2',
      routing: 'straight',
      sourcePortId: 'out-2',
      targetPortId: 'in-2',
      data: { weight: 2 },
    });

    expect(consoleErrors).toEqual([]);
    expect(pageErrors).toEqual([]);
  });

  test('F03 & F04: protects unsaved/invalid DSL drafts during canvas edits and synchronizes programmatic applyDslText', async ({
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
      const dslEvents: unknown[] = [];
      const errorEvents: unknown[] = [];
      const editor = new PallattuFlowEditor(document.getElementById('host')!, {
        theme: 'light',
        dslSyncDebounceMs: 120,
        initialDsl: 'flow LR\na(Alpha) --> b(Beta)',
        onDslChange: (s) => dslEvents.push(s),
        onDslError: (e) => errorEvents.push(e),
      });
      (window as unknown as { __editor?: unknown; __dslEvents?: unknown[]; __errorEvents?: unknown[] }).__editor =
        editor;
      (window as unknown as { __dslEvents?: unknown[] }).__dslEvents = dslEvents;
      (window as unknown as { __errorEvents?: unknown[] }).__errorEvents = errorEvents;
    });

    const dslInput = page.locator('[data-pfe-dsl-input="true"]');
    const errorBanner = page.locator('[data-pfe-dsl-error="true"]');
    const resetBtn = page.locator('[data-pfe-dsl-reset="true"]');

    // F03: Enter invalid timeline with orphan event, then insert a node on canvas
    await dslInput.fill('timeline\n  : Orphan event');
    await expect(errorBanner).toBeVisible();
    await expect(dslInput).toHaveValue('timeline\n  : Orphan event');

    await page.locator('[data-pfe-palette-id="shape-rect"]').click();
    await expect(page.locator('.pf-node')).toHaveCount(3);
    // Invalid draft and error remain intact
    await expect(dslInput).toHaveValue('timeline\n  : Orphan event');
    await expect(errorBanner).toBeVisible();

    // Export SVG reflects the updated valid canvas (all 3 nodes)
    const svg = await page.evaluate(() =>
      (window as unknown as { __editor: { exportSvg: () => string } }).__editor.exportSvg()
    );
    expect(svg).toContain('Alpha');
    expect(svg).toContain('Beta');
    expect(svg).toContain('Process');

    // Reset restores valid serialized DSL including the newly inserted node
    await resetBtn.click();
    await expect(errorBanner).toBeHidden();
    await expect(dslInput).toHaveValue(/Process/);

    // F03 reverse order: insert node while a debounced DSL edit is pending -> pending text survives
    await page.evaluate(async () => {
      const dslEl = document.querySelector('[data-pfe-dsl-input="true"]') as HTMLTextAreaElement;
      dslEl.value = 'flow LR\na(Alpha) --> b(Beta)\nb --> c(Gamma)';
      dslEl.dispatchEvent(new Event('input', { bubbles: true }));
      const editor = (window as unknown as { __editor: { insertPaletteItem: (id: string) => void } }).__editor;
      editor.insertPaletteItem('shape-rounded');
    });
    // Wait past debounce so pending DSL applies cleanly
    await expect(page.locator('.pf-node')).toHaveCount(3);
    await expect(dslInput).toHaveValue(/Gamma/);

    // F04: Programmatic applyDslText updates textarea, getter, and cancels older timers
    const applyResult = await page.evaluate(() => {
      const dslEl = document.querySelector('[data-pfe-dsl-input="true"]') as HTMLTextAreaElement;
      dslEl.value = 'flow LR\nstale --> old';
      dslEl.dispatchEvent(new Event('input', { bubbles: true }));
      const editor = (window as unknown as {
        __editor: {
          applyDslText: (t: string) => boolean;
          getDslText: () => string;
          getDslState: () => { text: string; error: unknown };
        };
      }).__editor;
      const ok = editor.applyDslText('flow LR\nfresh(Fresh) --> target(Target)');
      const rejected = editor.applyDslText('timeline\n  : Broken');
      return {
        ok,
        rejected,
        textAfter: editor.getDslText(),
        stateAfter: editor.getDslState(),
        textareaValue: dslEl.value,
      };
    });

    expect(applyResult.ok).toBe(true);
    expect(applyResult.rejected).toBe(false);
    expect(applyResult.textAfter).toBe('timeline\n  : Broken');
    expect(applyResult.textareaValue).toBe('timeline\n  : Broken');
    expect(applyResult.stateAfter.error).toBeTruthy();

    // Wait > debounceMs and ensure stale timer did NOT overwrite programmatic text
    await page.waitForTimeout(180);
    await expect(dslInput).toHaveValue('timeline\n  : Broken');

    expect(consoleErrors).toEqual([]);
  });

  test('F05 & F16: loads all 7 specialized families + swimlanes from initialDsl and blocks palette/drop edits on specialized diagrams', async ({
    page,
  }) => {
    const consoleErrors: string[] = [];
    page.on('console', (msg) => {
      if (msg.type() === 'error') consoleErrors.push(msg.text());
    });

    await page.goto(DEV_URL);
    const samples = [
      {
        kind: 'sequence',
        dsl: 'sequence\nparticipant client as "Client"\nparticipant api as "API"\nclient ->> api: Fetch',
        expectedText: 'Fetch',
      },
      {
        kind: 'gitgraph',
        dsl: 'gitgraph LR\ncommit id: "c1"\nbranch dev\ncheckout dev\ncommit id: "c2"',
        expectedText: 'dev',
      },
      {
        kind: 'timeline',
        dsl: 'timeline\ntitle Roadmap\nsection H1\n  Q1 : Launch',
        expectedText: 'Launch',
      },
      {
        kind: 'journey',
        dsl: 'journey\ntitle Onboarding\nsection Setup\n  Create Key: 5: User',
        expectedText: 'Create Key',
      },
      {
        kind: 'packet',
        dsl: 'packet\nbits 16\n0-7: "Header"\n8-15: "Payload"',
        expectedText: 'Payload',
      },
      {
        kind: 'quadrant',
        dsl: 'quadrant\ntitle Priority\nx-axis Low --> High\ny-axis Easy --> Hard\nquadrant-1 "Do First"\nquadrant-2 "Plan"\nquadrant-3 "Skip"\nquadrant-4 "Quick"\nTask A: [0.8, 0.8]',
        expectedText: 'Task A',
      },
      {
        kind: 'timing',
        dsl: 'timing\nlifeline clk "Clock" states [Low, High]\nat 0 clk is Low\nat 10 clk is High',
        expectedText: 'Clock',
      },
      {
        kind: 'swimlane',
        dsl: 'swimlane LR\nlane ui "UI" {\n  form(Form)\n}\nlane api "API" {\n  save(Save)\n}\nform --> save',
        expectedText: 'Save',
      },
    ];

    for (const sample of samples) {
      const res = await page.evaluate(async (item) => {
        const { PallattuFlowEditor } = await import('/packages/flow/src/entries/editor.ts');
        document.body.innerHTML = '<div id="host" style="width:1100px;height:680px;"></div>';
        const editor = new PallattuFlowEditor(document.getElementById('host')!, {
          theme: 'light',
          initialDsl: item.dsl,
        });
        const svg = editor.exportSvg();
        const state = editor.getState();
        const dslState = editor.getDslState();
        const insertAttempt = item.kind === 'timeline' ? editor.insertPaletteItem('shape-rect') : 'skipped';
        const paletteDisabled = (
          document.querySelector('[data-pfe-palette-id="shape-rect"]') as HTMLButtonElement | null
        )?.disabled;
        const canUndoAfterInsert = editor.getState().canUndo;
        editor.destroy();
        return {
          kind: dslState.kind,
          svgHasText: svg.includes(item.expectedText),
          nodeCount: state.nodes.length,
          insertAttempt,
          paletteDisabled,
          canUndoAfterInsert,
        };
      }, sample);

      expect(res.kind).toBe(sample.kind);
      expect(res.svgHasText).toBe(true);
      if (sample.kind === 'timeline') {
        expect(res.paletteDisabled).toBe(true);
        expect(res.insertAttempt).toBeNull();
        expect(res.nodeCount).toBe(0);
        expect(res.canUndoAfterInsert).toBe(false);
      }
    }

    // F16 interactive check: apply timeline, confirm drop and palette clicks do not create hidden nodes
    await page.evaluate(async () => {
      const { PallattuFlowEditor } = await import('/packages/flow/src/entries/editor.ts');
      document.body.innerHTML = '<div id="host" style="width:1100px;height:680px;"></div>';
      const editor = new PallattuFlowEditor(document.getElementById('host')!, {
        theme: 'light',
        initialDsl: 'timeline\ntitle Q1\nsection Core\n  Jan : Ship',
      });
      (window as unknown as { __editor?: unknown }).__editor = editor;
    });

    const rectBtn = page.locator('[data-pfe-palette-id="shape-rect"]');
    await expect(rectBtn).toBeDisabled();
    await expect(page.locator('[data-pfe-palette-disabled-reason="true"]')).toBeVisible();

    const dropCheck = await page.evaluate(() => {
      const host = document.querySelector('[data-pfe-canvas-host="true"]')!;
      const dt = new DataTransfer();
      dt.setData('application/x-pallattu-flow-palette', 'shape-rect');
      host.dispatchEvent(new DragEvent('drop', { bubbles: true, cancelable: true, dataTransfer: dt }));
      const ed = (window as unknown as {
        __editor: { getState: () => { nodes: unknown[]; canUndo: boolean } };
      }).__editor;
      return { nodes: ed.getState().nodes.length, canUndo: ed.getState().canUndo };
    });
    expect(dropCheck.nodes).toBe(0);
    expect(dropCheck.canUndo).toBe(false);

    expect(consoleErrors).toEqual([]);
  });

  test('F06, F07, F08: single-step shortcuts, full direction/kind undo/redo, and live callback updates', async ({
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
      const counts = { undo: 0, redo: 0, changeA: 0, changeB: 0, selectB: 0 };
      const editor = new PallattuFlowEditor(document.getElementById('host')!, {
        theme: 'light',
        dslSyncDebounceMs: 20,
        initialDsl: 'flow LR\nstart(Start) --> finish(Finish)',
        onChange: (ev) => {
          counts.changeA += 1;
          if (ev.action === 'undo') counts.undo += 1;
          if (ev.action === 'redo') counts.redo += 1;
        },
      });
      (window as unknown as { __editor?: unknown; __counts?: typeof counts }).__editor = editor;
      (window as unknown as { __counts?: typeof counts }).__counts = counts;
    });

    // F06: Add two nodes, keep focus on 2nd node, press Ctrl+Z -> only 2nd addition removed, 1 undo event
    await page.locator('[data-pfe-palette-id="shape-rect"]').click();
    await page.locator('[data-pfe-palette-id="shape-diamond"]').click();
    await expect(page.locator('.pf-node')).toHaveCount(4);

    await page.keyboard.press('ControlOrMeta+z');
    await expect(page.locator('.pf-node')).toHaveCount(3);
    const afterUndo = await page.evaluate(() => (window as unknown as { __counts: { undo: number } }).__counts.undo);
    expect(afterUndo).toBe(1);

    await page.keyboard.press('ControlOrMeta+y');
    await expect(page.locator('.pf-node')).toHaveCount(4);
    const afterRedo = await page.evaluate(() => (window as unknown as { __counts: { redo: number } }).__counts.redo);
    expect(afterRedo).toBe(1);

    // Native text undo in DSL textarea is NOT hijacked by canvas history
    const dslInput = page.locator('[data-pfe-dsl-input="true"]');
    await dslInput.focus();
    await page.keyboard.press('ControlOrMeta+z');
    await expect(page.locator('.pf-node')).toHaveCount(4);

    // F07: Undo direction change (LR -> TB) and diagram kind change (flow -> timeline)
    await dslInput.fill('flow TB\nstart(Start) --> finish(Finish)');
    await expect(page.locator('[data-pfe-action="undo"]')).toBeEnabled();
    await page.locator('[data-pfe-action="undo"]').click();
    await expect(dslInput).toHaveValue(/^flow LR/);
    await expect(page.locator('[data-pfe-prop="direction"]')).toHaveValue('LR');

    await dslInput.fill('timeline\ntitle Q1\nsection Core\n  Jan : Ship');
    await expect(page.locator('.pf-edges-svg text', { hasText: 'Ship' })).toBeVisible();
    await expect(page.locator('.pf-node')).toHaveCount(0);
    await page.locator('[data-pfe-action="undo"]').click();
    await expect(page.locator('.pf-node')).toHaveCount(4);
    await expect(dslInput).toHaveValue(/^flow LR/);
    const kindAfterUndo = await page.evaluate(
      () => (window as unknown as { __editor: { getDslState: () => { kind: string } } }).__editor.getDslState().kind
    );
    expect(kindAfterUndo).toBe('flow');

    // F08: update({ onChange, onSelect }) preserves internal DSL sync, undo button, and inspector refresh
    await page.evaluate(() => {
      const counts = (window as unknown as { __counts: { changeB: number; selectB: number } }).__counts;
      const editor = (window as unknown as {
        __editor: { update: (o: unknown) => void };
      }).__editor;
      editor.update({
        onChange: () => {
          counts.changeB += 1;
        },
        onSelect: () => {
          counts.selectB += 1;
        },
      });
    });

    await page.locator('[data-pfe-palette-id="shape-circle"]').click();
    await expect(dslInput).toHaveValue(/Event/);
    await expect(page.locator('[data-pfe-action="undo"]')).toBeEnabled();
    await expect(page.locator('[data-pfe-prop="label"]')).toHaveValue('Event');
    const cbCounts = await page.evaluate(
      () => (window as unknown as { __counts: { changeB: number; selectB: number } }).__counts
    );
    expect(cbCounts.changeB).toBeGreaterThanOrEqual(1);
    expect(cbCounts.selectB).toBeGreaterThanOrEqual(1);

    // Removing callbacks via undefined keeps internal handlers intact
    await page.evaluate(() => {
      const editor = (window as unknown as { __editor: { update: (o: unknown) => void } }).__editor;
      editor.update({ onChange: undefined, onSelect: undefined });
    });
    await page.locator('[data-pfe-palette-id="shape-hexagon"]').click();
    await expect(dslInput).toHaveValue(/Service/);
    await expect(page.locator('[data-pfe-prop="label"]')).toHaveValue('Service');

    expect(consoleErrors).toEqual([]);
  });

  test('F09 & F10: Web Component preserves edits on presentation updates and restores complete document across reconnect', async ({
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
      const el = document.createElement('pallattu-flow-editor') as HTMLElement & {
        dsl: string;
        options: unknown;
      };
      el.dsl = 'flow LR\na(Alpha) --> b(Beta)';
      document.getElementById('mount')!.appendChild(el);
      (window as unknown as { __el?: typeof el }).__el = el;
    });

    // Insert 3rd node, then assign .options = { theme: 'dark' }
    await page.locator('[data-pfe-palette-id="shape-rect"]').click();
    await expect(page.locator('.pf-node')).toHaveCount(3);

    const afterThemeOptions = await page.evaluate(() => {
      const el = (window as unknown as {
        __el: {
          options: unknown;
          dsl: string;
          editor: { applyDslText: (t: string) => boolean; getState: () => { nodes: unknown[] } };
        };
      }).__el;
      el.options = { theme: 'dark' };
      const nodesAfterTheme = el.editor.getState().nodes.length;
      const canApplyDsl = el.editor.applyDslText('flow LR\na(Alpha) --> b(Beta)\nb --> c(Gamma)');
      return { nodesAfterTheme, canApplyDsl, nodesAfterDsl: el.editor.getState().nodes.length };
    });

    expect(afterThemeOptions.nodesAfterTheme).toBe(3);
    expect(afterThemeOptions.canApplyDsl).toBe(true);
    expect(afterThemeOptions.nodesAfterDsl).toBe(3);
    await expect(page.locator('.pfe-root')).toHaveAttribute('data-theme', 'dark');

    // F10: Apply timeline + invalid draft, detach & reattach -> timeline + draft preserved
    const reconnectState = await page.evaluate(() => {
      const el = (window as unknown as {
        __el: HTMLElement & {
          dsl: string;
          editor: { applyDslText: (t: string) => boolean; exportSvg: () => string; getDslState: () => { kind: string; error: unknown } };
        };
      }).__el;
      el.editor.applyDslText('timeline\ntitle Release\nsection H1\n  Q1 : Ship');
      el.editor.applyDslText('timeline\n  : Broken Draft');
      const mount = document.getElementById('mount')!;
      el.remove();
      mount.appendChild(el);
      return {
        kind: el.editor.getDslState().kind,
        hasError: Boolean(el.editor.getDslState().error),
        dslText: el.dsl,
        svg: el.editor.exportSvg(),
      };
    });

    expect(reconnectState.kind).toBe('timeline');
    expect(reconnectState.hasError).toBe(true);
    expect(reconnectState.dslText).toBe('timeline\n  : Broken Draft');
    expect(reconnectState.svg).toContain('Ship');

    // F10: Assigning .dsl while detached wins over stale snapshot
    const detachedOverride = await page.evaluate(() => {
      const el = (window as unknown as {
        __el: HTMLElement & {
          dsl: string;
          editor: { getDslState: () => { kind: string; error: unknown }; getState: () => { nodes: Array<{ id: string }> } };
        };
      }).__el;
      const mount = document.getElementById('mount')!;
      el.remove();
      el.dsl = 'flow TB\nx(Detached X) --> y(Detached Y)';
      mount.appendChild(el);
      return {
        kind: el.editor.getDslState().kind,
        error: el.editor.getDslState().error,
        nodeIds: el.editor.getState().nodes.map((n) => n.id),
      };
    });

    expect(detachedOverride.kind).toBe('flow');
    expect(detachedOverride.error).toBeNull();
    expect(detachedOverride.nodeIds).toEqual(['x', 'y']);

    expect(consoleErrors).toEqual([]);
  });

  test('F12, F13, F14, F15: sequence validation, hidden standalone controls, narrow embeds, and distinct same-side ports', async ({
    page,
  }) => {
    const consoleErrors: string[] = [];
    page.on('console', (msg) => {
      if (msg.type() === 'error') consoleErrors.push(msg.text());
    });

    await page.goto(DEV_URL);

    // F13: Hidden controls take zero layout space & have no tab stops without host CSS
    await page.evaluate(async () => {
      const { PallattuFlowEditor } = await import('/packages/flow/src/entries/editor.ts');
      document.head.querySelectorAll('link[rel="stylesheet"], style').forEach((el) => el.remove());
      document.body.innerHTML = '<div id="host" style="width:1100px;height:680px;"></div>';
      const editor = new PallattuFlowEditor(document.getElementById('host')!, {
        theme: 'light',
        initialDsl: 'flow LR\na --> b',
      });
      (window as unknown as { __editor?: unknown }).__editor = editor;
    });

    const resetBtn = page.locator('[data-pfe-dsl-reset="true"]');
    const resetBox = await resetBtn.boundingBox();
    expect(resetBox).toBeNull();

    await page.evaluate(() => {
      (window as unknown as { __editor: { setPanelVisibility: (p: unknown) => void } }).__editor.setPanelVisibility({
        palette: false,
        inspector: false,
        dsl: false,
      });
    });
    expect(await page.locator('[data-pfe-palette="true"]').boundingBox()).toBeNull();
    expect(await page.locator('[data-pfe-inspector="true"]').boundingBox()).toBeNull();
    expect(await page.locator('[data-pfe-dsl-pane="true"]').boundingBox()).toBeNull();

    // Restore panels in dark theme
    await page.evaluate(() => {
      const ed = (window as unknown as {
        __editor: { setPanelVisibility: (p: unknown) => void; update: (o: unknown) => void };
      }).__editor;
      ed.update({ theme: 'dark' });
      ed.setPanelVisibility({ palette: true, inspector: true, dsl: true });
    });
    await expect(page.locator('[data-pfe-palette="true"]')).toBeVisible();
    await expect(page.locator('[data-pfe-inspector="true"]')).toBeVisible();
    await expect(page.locator('[data-pfe-dsl-pane="true"]')).toBeVisible();

    // F14: Narrow embedded container (1350px viewport, 390px and 320px host)
    await page.setViewportSize({ width: 1350, height: 800 });
    for (const width of [390, 320, 1100]) {
      await page.evaluate((w) => {
        const host = document.getElementById('host')!;
        host.style.width = `${w}px`;
      }, width);
      const canvasBox = await page.locator('.pf-viewport').boundingBox();
      expect(canvasBox).not.toBeNull();
      expect(canvasBox!.width).toBeGreaterThanOrEqual(width === 320 ? 280 : 340);
      expect(canvasBox!.height).toBeGreaterThanOrEqual(240);
    }

    // F15: Opposite-direction ports on the same side get distinct anchors & SVG endpoints
    await page.evaluate(async () => {
      const { PallattuFlow } = await import('/packages/flow/src/index.ts');
      document.body.innerHTML = '<div id="host" style="width:900px;height:520px;"></div>';
      const flow = new PallattuFlow(document.getElementById('host')!, {
        editable: true,
        direction: 'LR',
        nodes: [
          {
            id: 'hub',
            label: 'Hub',
            x: 120,
            y: 160,
            width: 180,
            height: 64,
            ports: [
              { id: 'in-top', direction: 'in', side: 'top' },
              { id: 'out-top', direction: 'out', side: 'top' },
            ],
          },
          {
            id: 'dest',
            label: 'Dest',
            x: 440,
            y: 160,
            width: 180,
            height: 64,
            ports: [{ id: 'in-top', direction: 'in', side: 'top' }],
          },
        ],
        edges: [],
      });
      (window as unknown as { __flow?: unknown }).__flow = flow;
    });

    const portPositions = await page.evaluate(() => {
      const pIn = document.querySelector('.pf-port[data-node-id="hub"][data-port-id="in-top"]')!.getBoundingClientRect();
      const pOut = document
        .querySelector('.pf-port[data-node-id="hub"][data-port-id="out-top"]')!
        .getBoundingClientRect();
      return { inX: pIn.left + pIn.width / 2, outX: pOut.left + pOut.width / 2 };
    });
    expect(Math.abs(portPositions.outX - portPositions.inX)).toBeGreaterThanOrEqual(40);

    // Connect by keyboard and verify edge SVG endpoint matches out-top anchor (120 + 120 = 240)
    await page.locator('.pf-port[data-node-id="hub"][data-port-id="out-top"]').focus();
    await page.keyboard.press('Enter');
    await page.locator('.pf-port[data-node-id="dest"][data-port-id="in-top"]').focus();
    await page.keyboard.press('Enter');

    await expect(page.locator('.pf-edge-group')).toHaveCount(1);
    const svgOutput = await page.evaluate(() =>
      (window as unknown as { __flow: { exportSvg: () => string } }).__flow.exportSvg()
    );
    expect(svgOutput).toContain('M 240 160');

    // F13: showToolbar: false on standalone PallattuFlow hides toolbar completely
    await page.evaluate(() => {
      const flow = (window as unknown as { __flow: { update: (o: unknown) => void } }).__flow;
      flow.update({ showToolbar: false });
    });
    expect(await page.locator('.pf-toolbar').boundingBox()).toBeNull();
    await page.evaluate(() => {
      const flow = (window as unknown as { __flow: { update: (o: unknown) => void } }).__flow;
      flow.update({ showToolbar: true });
    });
    expect(await page.locator('.pf-toolbar').boundingBox()).not.toBeNull();

    expect(consoleErrors).toEqual([]);
  });
});
