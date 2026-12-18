import { expect, test } from '@playwright/test';

const DEV_URL = 'http://127.0.0.1:4173';
const PACKED_FLOW_URL = 'http://127.0.0.1:4179/flow-only.html';
const PACKED_ISOLATED_URL = 'http://127.0.0.1:4179/flow-isolated.html';

test.describe('Flow FL14 P3 Localization, Packed Consumers, and Framework Lifecycle', () => {
  test('FL14.7: localizes palette, inspector, locks, announcements, and DSL error locations with live updates preserving focus/edits and RTL', async ({
    page,
  }) => {
    const consoleErrors: string[] = [];
    page.on('console', (msg) => {
      if (msg.type() === 'error') consoleErrors.push(msg.text());
    });

    await page.goto(DEV_URL);
    await page.evaluate(async () => {
      const { PallattuFlowEditor } = await import('/packages/flow/src/entries/editor.ts');
      document.body.innerHTML =
        '<div id="editor-host" style="width:980px;height:680px;"></div>';

      const announcements: string[] = [];
      const editor = new PallattuFlowEditor(document.getElementById('editor-host')!, {
        dir: 'rtl',
        theme: 'light',
        showPalette: true,
        showInspector: true,
        showDsl: true,
        nodes: [
          {
            id: 'n1',
            label: 'Primary Gateway Service Node',
            locked: true,
            x: 80,
            y: 80,
            ports: [{ id: 'out1', label: 'Out', direction: 'out', dataType: 'json' }],
          },
          {
            id: 'n2',
            label: 'Secondary Target',
            x: 340,
            y: 80,
            ports: [{ id: 'in1', label: 'In', direction: 'in', dataType: 'json' }],
          },
        ],
        edges: [],
        editorMessages: {
          paletteCategoryShapes: 'Initial Shapes Category With Very Long Heading Text',
          paletteInsertItem: 'Add item: {label}',
          inspectorLabel: 'Initial Inspector Title',
          inspectorLabelField: 'Initial Label Field',
          inspectorMoveNode: 'Nudge',
          inspectorMoveLeft: 'Nudge Left',
          lockedNodeHint: 'Initial lock notice',
          dslErrorLocationWithColumn: 'Row {line} Col {column} -> ',
        },
        messages: {
          lockedBadge: 'Locked Initial',
          connectionStarted: 'Link started from {port}',
          connectionCancelled: 'Link cancelled',
        },
      });
      (window as unknown as {
        __fl14Editor?: typeof editor;
        __fl14Announcements?: string[];
      }).__fl14Editor = editor;
      (window as unknown as { __fl14Announcements?: string[] }).__fl14Announcements = announcements;

      // Capture announcements from the canvas live region
      const liveRegion = document.querySelector('.pf-sr-only');
      if (liveRegion) {
        const obs = new MutationObserver(() => {
          if (liveRegion.textContent) announcements.push(liveRegion.textContent);
        });
        obs.observe(liveRegion, { childList: true, characterData: true, subtree: true });
      }
    });

    // Check initial RTL + locked badge + long palette category label + palette focus retention
    const initialCheck = await page.evaluate(() => {
      const root = document.querySelector<HTMLElement>('.pfe-root')!;
      const canvasRoot = document.querySelector<HTMLElement>('.pf-root')!;
      const lockBadge = document.querySelector('.pf-node-lock')?.textContent ?? '';
      const firstPaletteCat = document.querySelector('.pfe-palette-group-title')?.textContent ?? '';
      const firstInsertBtn = document.querySelector<HTMLButtonElement>('[data-pfe-palette-id]');
      firstInsertBtn?.focus();
      const editor = (window as unknown as {
        __fl14Editor: {
          update: (o: Record<string, unknown>) => void;
          selectNodes?: (ids: string[]) => void;
        };
      }).__fl14Editor;
      editor.update({
        editorMessages: {
          paletteCategoryShapes: 'Updated Shapes Category Long Translation Label',
          paletteInsertItem: 'Einfugen: {label}',
        },
      });
      const activeAfterPaletteUpdate =
        document.activeElement?.getAttribute('data-pfe-palette-id') ?? '';
      return {
        editorDir: root.getAttribute('dir'),
        canvasDir: canvasRoot.getAttribute('dir'),
        lockBadge,
        firstPaletteCat,
        activeAfterPaletteUpdate,
        updatedPaletteCat: document.querySelector('.pfe-palette-group-title')?.textContent ?? '',
        updatedInsertAria:
          document.querySelector('[data-pfe-palette-id]')?.getAttribute('aria-label') ?? '',
      };
    });

    expect(initialCheck.editorDir).toBe('rtl');
    expect(initialCheck.canvasDir).toBe('rtl');
    expect(initialCheck.lockBadge).toBe('Locked Initial');
    expect(initialCheck.firstPaletteCat).toContain('Initial Shapes Category');
    expect(initialCheck.activeAfterPaletteUpdate).toBeTruthy();
    expect(initialCheck.updatedPaletteCat).toContain('Updated Shapes Category Long Translation');
    expect(initialCheck.updatedInsertAria).toMatch(/^Einfugen: /);

    // Select unlocked node n2 via real pointer click, focus inspector label input, type pending edit, then update editorMessages live
    await page.locator('.pf-node[data-node-id="n2"]').click();

    const labelInput = page.locator('[data-pfe-inspector] input[data-pfe-prop="label"]');
    await expect(labelInput).toBeVisible();
    await labelInput.focus();
    await labelInput.fill('Pending Localized');

    const liveUpdateResult = await page.evaluate(() => {
      const editor = (window as unknown as {
        __fl14Editor: {
          update: (o: Record<string, unknown>) => void;
          undo: () => boolean;
        };
      }).__fl14Editor;
      editor.update({
        editorMessages: {
          undo: 'Zurucknehmen Sehr Lang',
          inspectorLabel: 'Inspektor Live',
          inspectorLabelField: 'Beschriftung Live',
          inspectorMoveNode: 'Verschieben',
          inspectorMoveLeft: 'Nach Links Lang',
          dslErrorLocationWithColumn: 'Zeile {line} Spalte {column}: ',
        },
        messages: {
          lockedBadge: 'Gesperrt Live',
          connectionStarted: 'Verbindung begonnen: {port}',
          connectionCancelled: 'Verbindung abgebrochen',
        },
      });

      const focusedProp = document.activeElement?.getAttribute('data-pfe-prop');
      const inputVal = (
        document.querySelector('[data-pfe-inspector] input[data-pfe-prop="label"]') as HTMLInputElement
      ).value;
      const moveLeftBtn = document.querySelector('[data-pfe-inspector] button[data-pfe-move="left"]');
      const labelElText =
        document
          .querySelector('[data-pfe-inspector] input[data-pfe-prop="label"]')
          ?.closest('.pfe-field')
          ?.querySelector('.pfe-field-label')?.textContent ?? '';
      const undoBtnText = document.querySelector('[data-pfe-action="undo"]')?.textContent ?? '';
      const lockBadge = document.querySelector('.pf-node-lock')?.textContent ?? '';

      // Trigger invalid DSL parse error banner to check localized location prefix
      const dslTextarea = document.querySelector<HTMLTextAreaElement>('.pfe-dsl-textarea')!;
      dslTextarea.value = 'flow LR\n  a -->';
      document.querySelector<HTMLButtonElement>('[data-pfe-dsl-apply]')?.click();
      const dslErrorText = document.querySelector('[data-pfe-dsl-error]')?.textContent ?? '';

      // Trigger connection start + Escape cancel on unlocked port and capture live region text
      const liveRegion = document.querySelector('.pf-sr-only');
      const portEl = document.querySelector<HTMLElement>('.pf-port[data-node-id="n2"][data-port-id="in1"]');
      portEl?.focus();
      portEl?.dispatchEvent(
        new KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true })
      );
      const startAnnouncement = liveRegion?.textContent ?? '';
      const activePortOrViewport =
        document.querySelector<HTMLElement>('.pf-port[data-node-id="n2"][data-port-id="in1"]') ??
        document.querySelector<HTMLElement>('.pf-viewport');
      activePortOrViewport?.dispatchEvent(
        new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true })
      );
      const cancelAnnouncement = liveRegion?.textContent ?? '';

      return {
        focusedProp,
        inputVal,
        inspectorHeading:
          document.querySelector('[data-pfe-inspector] .pfe-panel-title')?.textContent ?? '',
        labelElText,
        moveLeftText: moveLeftBtn?.textContent ?? '',
        moveLeftAria: moveLeftBtn?.getAttribute('aria-label') ?? '',
        undoBtnText,
        lockBadge,
        dslErrorText,
        startAnnouncement,
        cancelAnnouncement,
        editorOverflow:
          document.querySelector<HTMLElement>('.pfe-root')!.scrollWidth >
          document.querySelector<HTMLElement>('.pfe-root')!.clientWidth + 4,
      };
    });

    expect(liveUpdateResult.focusedProp).toBe('label');
    expect(liveUpdateResult.inputVal).toBe('Pending Localized');
    expect(liveUpdateResult.inspectorHeading).toBe('Inspektor Live');
    expect(liveUpdateResult.labelElText).toBe('Beschriftung Live');
    expect(liveUpdateResult.moveLeftText).toBe('Nach Links Lang');
    expect(liveUpdateResult.moveLeftAria).toBe('Verschieben: Nach Links Lang');
    expect(liveUpdateResult.undoBtnText).toBe('Zurucknehmen Sehr Lang');
    expect(liveUpdateResult.lockBadge).toBe('Gesperrt Live');
    expect(liveUpdateResult.dslErrorText).toMatch(/^Zeile \d+ Spalte \d+: /);
    expect(liveUpdateResult.startAnnouncement).toContain('Verbindung begonnen:');
    expect(liveUpdateResult.cancelAnnouncement).toBe('Verbindung abgebrochen');
    expect(liveUpdateResult.editorOverflow).toBe(false);
    expect(consoleErrors).toEqual([]);
  });

  test('FL14.8: packed @pallattu/flow, /core, /editor, and all 7 isolated family subpaths enforce 0.25 minZoom, SVG titles, and zero global registry leakage', async ({
    page,
  }) => {
    const consoleErrors: string[] = [];
    page.on('console', (msg) => {
      if (msg.type() === 'error') consoleErrors.push(msg.text());
    });

    // 1. Isolated packed page importing ONLY @pallattu/flow/core + each of the 7 family subpaths (never root @pallattu/flow)
    await page.route(PACKED_ISOLATED_URL, async (route) => {
      await route.fulfill({
        status: 200,
        contentType: 'text/html',
        body: `<!doctype html>
<html>
<head>
  <meta charset="utf-8" />
  <script type="importmap">
    {
      "imports": {
        "@pallattu/flow/core": "/flow-only/node_modules/@pallattu/flow/dist/core.es.js",
        "@pallattu/flow/sequence": "/flow-only/node_modules/@pallattu/flow/dist/sequence.es.js",
        "@pallattu/flow/gitgraph": "/flow-only/node_modules/@pallattu/flow/dist/gitgraph.es.js",
        "@pallattu/flow/timeline": "/flow-only/node_modules/@pallattu/flow/dist/timeline.es.js",
        "@pallattu/flow/journey": "/flow-only/node_modules/@pallattu/flow/dist/journey.es.js",
        "@pallattu/flow/packet": "/flow-only/node_modules/@pallattu/flow/dist/packet.es.js",
        "@pallattu/flow/quadrant": "/flow-only/node_modules/@pallattu/flow/dist/quadrant.es.js",
        "@pallattu/flow/timing": "/flow-only/node_modules/@pallattu/flow/dist/timing.es.js"
      }
    }
  </script>
</head>
<body><div id="hosts"></div></body>
</html>`,
      });
    });

    await page.goto(PACKED_ISOLATED_URL);
    const isolatedSummary = await page.evaluate(async () => {
      const core = await import('@pallattu/flow/core');
      const seqMod = await import('@pallattu/flow/sequence');
      const gitMod = await import('@pallattu/flow/gitgraph');
      const tlMod = await import('@pallattu/flow/timeline');
      const jrMod = await import('@pallattu/flow/journey');
      const pkMod = await import('@pallattu/flow/packet');
      const qdMod = await import('@pallattu/flow/quadrant');
      const tmMod = await import('@pallattu/flow/timing');

      const regBefore = core.getRegisteredFlowDiagrams();
      const hosts = document.getElementById('hosts')!;

      const makeHost = () => {
        const el = document.createElement('div');
        el.style.width = '680px';
        el.style.height = '280px';
        hosts.appendChild(el);
        return el;
      };

      // Core quick-start + minZoom 0.25 default
      const coreHost = makeHost();
      const coreFlow = core.createFlow(coreHost, {
        nodes: [
          { id: 'c1', label: 'Core A', x: 40, y: 40 },
          { id: 'c2', label: 'Core B', x: 240, y: 40 },
        ],
        edges: [{ id: 'ce1', sourceNodeId: 'c1', targetNodeId: 'c2' }],
      });
      coreFlow.setViewport({ zoom: 0.1 });
      const clampedMinZoom = coreFlow.getState().viewport.zoom;
      coreFlow.destroy();

      const verifyFamily = (
        name: string,
        factory: (el: HTMLElement, opts: Record<string, unknown>) => {
          exportSvg: () => string;
          update: (next: Record<string, unknown>) => void;
          destroy: () => void;
        },
        initialOpts: Record<string, unknown>,
        updatedOpts: Record<string, unknown>
      ) => {
        const host = makeHost();
        const instance = factory(host, initialOpts);
        const svgBefore = instance.exportSvg();
        const hasTitle = svgBefore.includes('<title') && svgBefore.includes('<desc');
        const domHasPath = host.querySelectorAll('svg *').length > 3;
        instance.update(updatedOpts);
        const svgAfter = instance.exportSvg();
        instance.destroy();
        const cleaned = host.children.length === 0;
        return {
          name,
          hasTitle,
          domHasPath,
          updatedChangedSvg: svgBefore !== svgAfter,
          cleaned,
        };
      };

      const families = [
        verifyFamily(
          'sequence',
          seqMod.createSequenceFlow as never,
          { sequence: { participants: [{ id: 'a', label: 'API' }, { id: 'b', label: 'DB' }], messages: [{ id: 'm1', from: 'a', to: 'b', label: 'Query' }] } },
          { sequence: { participants: [{ id: 'a', label: 'API' }, { id: 'b', label: 'Cache' }], messages: [{ id: 'm1', from: 'a', to: 'b', label: 'Fetch' }] } }
        ),
        verifyFamily(
          'gitgraph',
          gitMod.createGitGraphFlow as never,
          { gitGraph: { branches: [{ name: 'main' }], commits: [{ id: 'c1', branch: 'main', label: 'Init' }] } },
          { gitGraph: { branches: [{ name: 'main' }], commits: [{ id: 'c1', branch: 'main', label: 'Init' }, { id: 'c2', branch: 'main', label: 'Second' }] } }
        ),
        verifyFamily(
          'timeline',
          tlMod.createTimelineFlow as never,
          { timeline: { title: 'Road', sections: [{ id: 's1', title: 'P1', periods: [{ id: 'p1', label: 'Q1', events: ['Alpha'] }] }] } },
          { timeline: { title: 'Road Updated', sections: [{ id: 's1', title: 'P1', periods: [{ id: 'p2', label: 'Q2', events: ['Beta'] }] }] } }
        ),
        verifyFamily(
          'journey',
          jrMod.createJourneyFlow as never,
          { journey: { title: 'Eval', sections: [{ id: 's1', title: 'Trial', tasks: [{ id: 't1', label: 'Try', score: 4, actors: ['User'] }] }] } },
          { journey: { title: 'Eval 2', sections: [{ id: 's1', title: 'Trial', tasks: [{ id: 't2', label: 'Adopt', score: 5, actors: ['Team'] }] }] } }
        ),
        verifyFamily(
          'packet',
          pkMod.createPacketFlow as never,
          { packet: { title: 'Header', bitsPerRow: 16, fields: [{ id: 'f1', startBit: 0, endBit: 7, label: 'Ver' }] } },
          { packet: { title: 'Header v2', bitsPerRow: 16, fields: [{ id: 'f1', startBit: 0, endBit: 15, label: 'Payload' }] } }
        ),
        verifyFamily(
          'quadrant',
          qdMod.createQuadrantFlow as never,
          { quadrant: { title: 'Matrix', quadrants: ['Do', 'Plan', 'Delegate', 'Drop'], points: [{ id: 'p1', label: 'Item A', x: 0.7, y: 0.8 }] } },
          { quadrant: { title: 'Matrix v2', quadrants: ['Do', 'Plan', 'Delegate', 'Drop'], points: [{ id: 'p1', label: 'Item B', x: 0.3, y: 0.4 }] } }
        ),
        verifyFamily(
          'timing',
          tmMod.createTimingFlow as never,
          { timing: { title: 'Bus', minTime: 0, maxTime: 4, lifelines: [{ id: 'clk', label: 'Clock', states: ['Low', 'High'], changes: [{ time: 0, state: 'Low' }, { time: 2, state: 'High' }] }] } },
          { timing: { title: 'Bus v2', minTime: 0, maxTime: 4, lifelines: [{ id: 'clk', label: 'Signal', states: ['Low', 'High'], changes: [{ time: 0, state: 'High' }, { time: 2, state: 'Low' }] }] } }
        ),
      ];

      const regAfter = core.getRegisteredFlowDiagrams();
      return {
        regBefore,
        regAfter,
        clampedMinZoom,
        families,
      };
    });

    expect(isolatedSummary.regBefore).toEqual([]);
    expect(isolatedSummary.regAfter).toEqual([]);
    expect(isolatedSummary.clampedMinZoom).toBe(0.25);
    expect(isolatedSummary.families.length).toBe(7);
    for (const fam of isolatedSummary.families) {
      expect(fam.hasTitle).toBe(true);
      expect(fam.domHasPath).toBe(true);
      expect(fam.updatedChangedSvg).toBe(true);
      expect(fam.cleaned).toBe(true);
    }

    // 2. Loaded packed flow-only.html comparing root @pallattu/flow vs @pallattu/flow/editor
    await page.goto(PACKED_FLOW_URL);
    const entryComparison = await page.evaluate(async () => {
      const rootMod = await import('@pallattu/flow');
      const editorMod = await import('@pallattu/flow/editor');

      const hostRootEd = document.createElement('div');
      hostRootEd.style.width = '700px';
      hostRootEd.style.height = '400px';
      const hostSubEd = document.createElement('div');
      hostSubEd.style.width = '700px';
      hostSubEd.style.height = '400px';
      document.body.append(hostRootEd, hostSubEd);

      // Root PallattuFlowEditor omits built-in DSL adapter (DSL pane disabled unless supplied)
      const rootEd = new rootMod.PallattuFlowEditor(hostRootEd, {
        nodes: [{ id: 'a', label: 'A', x: 20, y: 20 }],
        edges: [],
      });
      // @pallattu/flow/editor pre-wires DEFAULT_FLOW_DSL_ADAPTER
      const subEd = editorMod.createFlowEditor(hostSubEd, {
        initialDsl: 'flow LR\nsrc(Source) --> dst(Sink)',
      });
      subEd.getFlow().setViewport({ zoom: 0.1 });
      const editorClampedMinZoom = subEd.getState().viewport.zoom;
      const rootDslPresent = hostRootEd.querySelector('.pfe-dsl-textarea') !== null;
      const subDslPresent = hostSubEd.querySelector('.pfe-dsl-textarea') !== null;
      const subParsedCount = subEd.getState().nodes.length;

      // Root PallattuFlow supports specialized diagrams via instance renderers without polluting global registry
      const seqHostRoot = document.createElement('div');
      seqHostRoot.style.width = '500px';
      seqHostRoot.style.height = '240px';
      const seqHostCore = document.createElement('div');
      seqHostCore.style.width = '500px';
      seqHostCore.style.height = '240px';
      document.body.append(seqHostRoot, seqHostCore);
      const seqSpec = {
        participants: [
          { id: 'a', label: 'A' },
          { id: 'b', label: 'B' },
        ],
        messages: [{ id: 'm1', from: 'a', to: 'b', label: 'Call' }],
      };
      const rootSeqFlow = new rootMod.PallattuFlow(seqHostRoot, {
        nodes: [],
        edges: [],
        sequence: seqSpec,
      });
      let coreMissingErr = '';
      const coreMod = await import('@pallattu/flow/core');
      const coreSeqFlow = coreMod.createFlow(seqHostCore, {
        nodes: [],
        edges: [],
        sequence: seqSpec,
        onError: (err: Error) => {
          coreMissingErr = err.message;
        },
      });
      const rootSeqRendered = seqHostRoot.querySelectorAll('.pf-seq-lifeline, .pf-seq-actor').length > 0;
      rootSeqFlow.destroy();
      coreSeqFlow.destroy();
      seqHostRoot.remove();
      seqHostCore.remove();

      rootEd.destroy();
      subEd.destroy();
      hostRootEd.remove();
      hostSubEd.remove();

      return {
        editorClampedMinZoom,
        rootDslPresent,
        subDslPresent,
        subParsedCount,
        rootSeqRendered,
        coreMissingErr,
        registeredRootCount: rootMod.getRegisteredFlowDiagrams().length,
      };
    });

    expect(entryComparison.editorClampedMinZoom).toBe(0.25);
    expect(entryComparison.rootDslPresent).toBe(false);
    expect(entryComparison.subDslPresent).toBe(true);
    expect(entryComparison.subParsedCount).toBe(2);
    expect(entryComparison.rootSeqRendered).toBe(true);
    expect(entryComparison.coreMissingErr).toContain('@pallattu/flow/sequence');
    expect(entryComparison.registeredRootCount).toBe(0);
    expect(consoleErrors).toEqual([]);
  });

  test('FL14.9: preserves edits/history on theme and callback updates across React, Vue, Angular, Svelte, and Web Components and clears stale renderers on special->ordinary switch', async ({
    page,
  }) => {
    const consoleErrors: string[] = [];
    page.on('console', (msg) => {
      if (msg.type() === 'error') consoleErrors.push(msg.text());
    });

    await page.goto(DEV_URL);
    const result = await page.evaluate(async () => {
      const { runFlowFrameworkLifecycleCheck } = await import('/tests/e2e/fixtures/flow-frameworks.ts');
      return await runFlowFrameworkLifecycleCheck();
    });

    // React assertions
    expect(result.react.reactEditedX).toBe(112);
    expect(result.react.reactAfterTheme).toEqual({
      x: 112,
      sel: ['n1'],
      canUndo: true,
      theme: 'dark',
    });
    expect(result.react.reactCbCounts).toEqual({ cb1: 1, cb2: 1 });
    expect(result.react.reactHasSeq).toBe(true);
    expect(result.react.reactAfterSwitch).toEqual({ seqGone: true, ordinaryCards: 2 });
    expect(result.react.reactCleaned).toBe(true);

    // Vue assertions
    expect(result.vue.vueAfterTheme).toEqual({
      x: 128,
      sel: ['n2'],
      canUndo: true,
      theme: 'dark',
    });
    expect(result.vue.vueCb2).toBe(1);
    expect(result.vue.vueHasSeq).toBe(true);
    expect(result.vue.vueAfterSwitch).toEqual({ seqGone: true, ordinaryCards: 2 });
    expect(result.vue.vueCleaned).toBe(true);

    // Angular assertions
    expect(result.angular.ngAfterTheme).toEqual({
      x: 96,
      sel: ['n1'],
      canUndo: true,
      theme: 'dark',
    });
    expect(result.angular.ngCb2).toBe(1);
    expect(result.angular.ngHasSeq).toBe(true);
    expect(result.angular.ngAfterSwitch).toEqual({ seqGone: true, ordinaryCards: 2 });
    expect(result.angular.ngCleaned).toBe(true);

    // Svelte assertions
    expect(result.svelte.svAfterTheme).toEqual({
      x: 112,
      sel: ['n2'],
      canUndo: true,
      theme: 'dark',
    });
    expect(result.svelte.svCb2).toBe(1);
    expect(result.svelte.svHasSeq).toBe(true);
    expect(result.svelte.svAfterSwitch).toEqual({ seqGone: true, ordinaryCards: 2 });
    expect(result.svelte.svCleaned).toBe(true);

    // Custom elements assertions
    expect(result.wc.wcPreservedX).toBe(192);
    expect(result.wc.wcPreservedSel).toEqual(['n1']);
    expect(result.wc.wcReconnectedSeq).toBe(true);
    expect(result.wc.wcEdPreservedX).toBe(176);

    expect(consoleErrors).toEqual([]);
  });
});
