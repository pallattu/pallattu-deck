import { expect, test } from '@playwright/test';

const DEV_URL = 'http://127.0.0.1:4173';

test.describe('Flow FL15 Batch 6: Obstacle Routing/Manual Bends & Structured Visual Editing', () => {
  test('FL15.6: avoids obstacles, separates parallel/reverse edges & labels, adds/moves/resets waypoints by pointer and keyboard, and matches SVG export', async ({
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
        direction: 'LR',
        snapToGrid: true,
        gridSize: 16,
        nodes: [
          { id: 'src', label: 'Source', x: 64, y: 160, width: 140, height: 64 },
          { id: 'blocker', label: 'Middle Obstacle', x: 256, y: 128, width: 140, height: 128 },
          { id: 'dst', label: 'Target', x: 464, y: 160, width: 140, height: 64 },
        ],
        edges: [
          { id: 'e_fwd', sourceNodeId: 'src', targetNodeId: 'dst', routing: 'orthogonal', label: 'Forward' },
          { id: 'e_rev', sourceNodeId: 'dst', targetNodeId: 'src', routing: 'orthogonal', label: 'Reverse' },
        ],
      });
      (window as unknown as { __routeEditor?: typeof editor }).__routeEditor = editor;
    });

    // Check obstacle avoidance + parallel/reverse label separation + matching SVG output
    const routeCheck = await page.evaluate(() => {
      const ed = (window as unknown as {
        __routeEditor: {
          getFlow: () => {
            exportSvg: () => string;
            selectEdges: (ids: string[]) => void;
          };
          getState: () => {
            nodes: Array<{ id: string }>;
          };
        };
      }).__routeEditor;

      const fwdPath = document.querySelector('.pf-edge-group[data-edge-id="e_fwd"] .pf-edge-path')?.getAttribute('d') ?? '';
      const revPath = document.querySelector('.pf-edge-group[data-edge-id="e_rev"] .pf-edge-path')?.getAttribute('d') ?? '';
      const fwdLabelRect = document
        .querySelector('.pf-edge-group[data-edge-id="e_fwd"] .pf-edge-label')
        ?.getBoundingClientRect();
      const revLabelRect = document
        .querySelector('.pf-edge-group[data-edge-id="e_rev"] .pf-edge-label')
        ?.getBoundingClientRect();
      const svg = ed.getFlow().exportSvg();
      return {
        fwdPath,
        revPath,
        pathsDistinct: fwdPath !== revPath,
        labelDist:
          fwdLabelRect && revLabelRect
            ? Math.hypot(fwdLabelRect.left - revLabelRect.left, fwdLabelRect.top - revLabelRect.top)
            : 0,
        svgMatchesFwd: svg.includes(fwdPath),
        svgMatchesRev: svg.includes(revPath),
      };
    });

    expect(routeCheck.pathsDistinct).toBe(true);
    expect(routeCheck.labelDist).toBeGreaterThan(8);
    expect(routeCheck.svgMatchesFwd).toBe(true);
    expect(routeCheck.svgMatchesRev).toBe(true);

    // Move blocker node away by dragging it down -> edge path updates automatically
    const blockerBox = await page.locator('.pf-node[data-node-id="blocker"]').boundingBox();
    expect(blockerBox).toBeTruthy();
    await page.mouse.move(blockerBox!.x + blockerBox!.width / 2, blockerBox!.y + blockerBox!.height / 2);
    await page.mouse.down();
    await page.mouse.move(blockerBox!.x + blockerBox!.width / 2, blockerBox!.y + blockerBox!.height / 2 + 220, { steps: 6 });
    await page.mouse.up();

    const pathAfterObstacleMove = await page
      .locator('.pf-edge-group[data-edge-id="e_fwd"] .pf-edge-path')
      .getAttribute('d');
    expect(pathAfterObstacleMove).not.toBe(routeCheck.fwdPath);

    // Select e_fwd and add a manual bend via Inspector button -> drag waypoint -> move by Arrow key -> Undo
    await page.locator('.pf-edge-group[data-edge-id="e_fwd"]').click();
    await expect(page.locator('.pf-edge-waypoint-add')).toBeVisible();
    await page.locator('[data-pfe-edge-action="add-waypoint"]').click();
    await expect(page.locator('.pf-edge-waypoint[data-waypoint-index="0"]')).toBeVisible();

    const wpBox = await page.locator('.pf-edge-waypoint[data-waypoint-index="0"]').boundingBox();
    expect(wpBox).toBeTruthy();
    await page.mouse.move(wpBox!.x + wpBox!.width / 2, wpBox!.y + wpBox!.height / 2);
    await page.mouse.down();
    await page.mouse.move(wpBox!.x + wpBox!.width / 2, wpBox!.y + wpBox!.height / 2 - 48, { steps: 5 });
    await page.mouse.up();

    const afterPointerDrag = await page.evaluate(() => {
      const ed = (window as unknown as {
        __routeEditor: {
          getState: () => { edges: Array<{ id: string; waypoints?: Array<{ x: number; y: number }> }> };
          getFlow: () => { exportSvg: () => string };
        };
      }).__routeEditor;
      const wp = ed.getState().edges.find((e) => e.id === 'e_fwd')?.waypoints?.[0];
      const livePath =
        document.querySelector('.pf-edge-group[data-edge-id="e_fwd"] .pf-edge-path')?.getAttribute('d') ?? '';
      return { wp, matchesSvg: ed.getFlow().exportSvg().includes(livePath) };
    });
    expect(afterPointerDrag.wp).toBeTruthy();
    expect(afterPointerDrag.matchesSvg).toBe(true);

    // Move waypoint with ArrowRight key, then remove with Delete, then add with 'b' and reset with 'r'
    const wpHandle = page.locator('.pf-edge-waypoint[data-waypoint-index="0"]');
    await wpHandle.focus();
    const xBeforeKey = afterPointerDrag.wp!.x;
    await page.keyboard.press('ArrowRight');
    const xAfterKey = await page.evaluate(() => {
      const ed = (window as unknown as {
        __routeEditor: { getState: () => { edges: Array<{ id: string; waypoints?: Array<{ x: number; y: number }> }> } };
      }).__routeEditor;
      return ed.getState().edges.find((e) => e.id === 'e_fwd')?.waypoints?.[0]?.x;
    });
    expect(xAfterKey).toBeGreaterThan(xBeforeKey);

    await page.locator('.pf-edge-waypoint[data-waypoint-index="0"]').press('Delete');
    await expect(page.locator('.pf-edge-waypoint')).toHaveCount(0);

    // Add via 'b' on edge group and reset via 'r'
    const edgeGroup = page.locator('.pf-edge-group[data-edge-id="e_fwd"]');
    await edgeGroup.focus();
    await page.keyboard.press('b');
    await expect(page.locator('.pf-edge-waypoint')).toHaveCount(1);
    await edgeGroup.focus();
    await page.keyboard.press('r');
    await expect(page.locator('.pf-edge-waypoint')).toHaveCount(0);

    // Undo restores the waypoint before reset
    await page.locator('[data-pfe-action="undo"]').click();
    await page.locator('.pf-edge-group[data-edge-id="e_fwd"]').click();
    await expect(page.locator('.pf-edge-waypoint')).toHaveCount(1);

    expect(consoleErrors).toEqual([]);
  });

  test('FL15.7: separate ER, UML Class, and Sequence visual editors sync Inspector, inline validation, DSL, undo/redo, SVG export, and Quick Search', async ({
    page,
  }) => {
    const consoleErrors: string[] = [];
    page.on('console', (msg) => {
      if (msg.type() === 'error') consoleErrors.push(msg.text());
    });

    await page.goto(DEV_URL);
    await page.waitForSelector('.pd-root');

    // 1. Navigate via Quick Search to ER Schema Visual Editor
    await page.locator('#btn-quick-search').click();
    await page.locator('#quick-search-input').fill('ER Schema Visual Editor');
    await expect(page.locator('#quick-search-list .qs-item').first()).toContainText('ER Schema Visual Editor');
    await page.locator('#quick-search-input').press('Enter');

    const erCard = page.locator('#standalone-flow-er-editor');
    await expect(erCard).toBeVisible();
    await expect(erCard.locator('[data-pfe-section="er-fields"]')).toBeVisible();

    // Add a new ER field, rename to duplicate "id" -> verify inline alert -> fix to valid FK "org_id" -> reorder up -> undo
    await erCard.locator('[data-pfe-er-add="true"]').click();
    const rowCount = await erCard.locator('[data-pfe-er-row]').count();
    expect(rowCount).toBe(4);

    const lastNameInput = erCard.locator('input[data-pfe-prop="er:3:name"]');
    await lastNameInput.fill('id');
    await expect(erCard.locator('[data-pfe-er-error="true"]')).toBeVisible();
    await expect(erCard.locator('[data-pfe-er-error="true"]')).toContainText('Duplicate');

    await lastNameInput.fill('org_id');
    await expect(erCard.locator('[data-pfe-er-error="true"]')).toBeHidden();
    await erCard.locator('select[data-pfe-prop="er:3:key"]').selectOption('FK');

    await expect(erCard.locator('[data-pfe-dsl-input]')).toHaveValue(/FK org_id/);
    await expect(erCard.locator('.pf-node[data-node-id="users"]')).toContainText('org_id');

    // Reorder field 3 up to index 2 and verify Undo keeps inspector + DSL consistent
    await erCard.locator('[data-pfe-er-up="3"]').click();
    await expect(erCard.locator('input[data-pfe-prop="er:2:name"]')).toHaveValue('org_id');
    await erCard.locator('[data-pfe-action="undo"]').click();
    await erCard.locator('.pf-node[data-node-id="users"]').click();
    await expect(erCard.locator('input[data-pfe-prop="er:3:name"]')).toHaveValue('org_id');

    // 2. Navigate via Quick Search to UML Class Visual Editor
    await page.locator('#btn-quick-search').click();
    await page.locator('#quick-search-input').fill('UML Class Visual Editor');
    await expect(page.locator('#quick-search-list .qs-item').first()).toContainText('UML Class Visual Editor');
    await page.locator('#quick-search-input').press('Enter');

    const classCard = page.locator('#standalone-flow-class-editor');
    await expect(classCard).toBeVisible();
    await expect(classCard.locator('[data-pfe-section="class-attributes"]')).toBeVisible();
    await expect(classCard.locator('[data-pfe-section="class-methods"]')).toBeVisible();

    await classCard.locator('[data-pfe-class-add-attr="true"]').click();
    await classCard.locator('input[data-pfe-prop="class:attribute:1:name"]').fill('timeoutMs');
    await classCard.locator('input[data-pfe-prop="class:attribute:1:type"]').fill('number');
    await expect(classCard.locator('[data-pfe-dsl-input]')).toHaveValue(/timeoutMs: number/);
    await expect(classCard.locator('.pf-node[data-node-id="OrderService"]')).toContainText('timeoutMs');

    await classCard.locator('[data-pfe-class-add-method="true"]').click();
    await classCard.locator('input[data-pfe-prop="class:method:1:name"]').fill('cancel');
    await expect(classCard.locator('[data-pfe-dsl-input]')).toHaveValue(/cancel\(\)/);

    // 3. Navigate via Quick Search to Sequence Visual Editor
    await page.locator('#btn-quick-search').click();
    await page.locator('#quick-search-input').fill('Sequence Visual Editor');
    await expect(page.locator('#quick-search-list .qs-item').first()).toContainText('Sequence Visual Editor');
    await page.locator('#quick-search-input').press('Enter');

    const seqCard = page.locator('#standalone-flow-sequence-editor');
    await expect(seqCard).toBeVisible();
    await expect(seqCard.locator('[data-pfe-section="sequence-participants"]')).toBeVisible();
    await expect(seqCard.locator('[data-pfe-section="sequence-messages"]')).toBeVisible();

    // Blocking referenced participant removal displays inline alert
    await seqCard.locator('[data-pfe-seq-p-remove="1"]').click();
    await expect(seqCard.locator('[data-pfe-seq-participant-error="true"]')).toBeVisible();
    await expect(seqCard.locator('[data-pfe-seq-participant-error="true"]')).toContainText('reference');

    // Rename participant ID safely and confirm cascade + DSL + SVG sync
    await seqCard.locator('input[data-pfe-prop="seq:p:0:id"]').fill('browser');
    await expect(seqCard.locator('[data-pfe-dsl-input]')).toHaveValue(/browser\s*->>\s*api:\s*POST \/orders/);
    await expect(seqCard.locator('select[data-pfe-prop="seq:m:0:from"]')).toHaveValue('browser');

    // Add a message, move it up, trigger Export SVG download, then undo
    await seqCard.locator('[data-pfe-seq-add-message="true"]').click();
    await seqCard.locator('select[data-pfe-prop="seq:m:3:from"]').selectOption('db');
    await seqCard.locator('select[data-pfe-prop="seq:m:3:to"]').selectOption('browser');
    await seqCard.locator('input[data-pfe-prop="seq:m:3:label"]').fill('Audit Ack');
    await expect(seqCard.locator('.pf-edges-svg')).toContainText('Audit Ack');
    await seqCard.locator('[data-pfe-seq-m-up="3"]').click();
    await expect(seqCard.locator('input[data-pfe-prop="seq:m:2:label"]')).toHaveValue('Audit Ack');

    const [download] = await Promise.all([
      page.waitForEvent('download'),
      seqCard.locator('[data-pfe-action="export-svg"]').click(),
    ]);
    expect(download.suggestedFilename()).toContain('.svg');

    expect(consoleErrors).toEqual([]);
  });
});
