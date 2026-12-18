import { expect, test, type Locator } from '@playwright/test';

const DEV_BASE = 'http://127.0.0.1:4173';

async function expectContrastAtLeast(locator: Locator, minRatio = 4.5): Promise<void> {
  await expect
    .poll(
      () =>
        locator.evaluate((el) => {
          const parseColor = (raw: string): [number, number, number, number] => {
            const m = raw.match(/rgba?\(([^)]+)\)/);
            if (!m) return [0, 0, 0, 0];
            const parts = m[1]!.split(',').map((p) => Number.parseFloat(p.trim()));
            return [parts[0] ?? 0, parts[1] ?? 0, parts[2] ?? 0, parts[3] ?? 1];
          };
          const compositeOver = (
            fg: [number, number, number, number],
            bg: [number, number, number],
          ): [number, number, number] => {
            const a = fg[3];
            return [
              fg[0] * a + bg[0] * (1 - a),
              fg[1] * a + bg[1] * (1 - a),
              fg[2] * a + bg[2] * (1 - a),
            ];
          };
          const luminance = ([r, g, b]: [number, number, number]): number => {
            const ch = [r, g, b].map((v) => {
              const s = v / 255;
              return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
            });
            return 0.2126 * ch[0]! + 0.7152 * ch[1]! + 0.0722 * ch[2]!;
          };

          const isDark =
            document.documentElement.getAttribute('data-theme') === 'dark' ||
            document.body.getAttribute('data-theme') === 'dark';
          let bg: [number, number, number] = isDark ? [15, 23, 42] : [255, 255, 255];
          const chain: Element[] = [];
          for (let cur: Element | null = el; cur; cur = cur.parentElement) {
            chain.push(cur);
          }
          chain.reverse();
          for (const node of chain) {
            const parsed = parseColor(getComputedStyle(node).backgroundColor);
            if (parsed[3] > 0) bg = compositeOver(parsed, bg);
          }

          const fgRaw = parseColor(getComputedStyle(el).color);
          const fg =
            fgRaw[3] < 1
              ? compositeOver(fgRaw, bg)
              : ([fgRaw[0], fgRaw[1], fgRaw[2]] as [number, number, number]);
          const l1 = luminance(fg);
          const l2 = luminance(bg);
          return (Math.max(l1, l2) + 0.05) / (Math.min(l1, l2) + 0.05);
        }),
      { timeout: 2000 },
    )
    .toBeGreaterThanOrEqual(minRatio);
}

test.describe('@pallattu/ui Primitives, Tabs, Accordion, Stepper & WCAG 2.2 AA', () => {
  test('renders primitives, token overrides, keyboard tabs, native accordions, steppers, and passes contrast in light/dark themes', async ({
    page,
  }) => {
    const consoleErrors: string[] = [];
    const pageErrors: string[] = [];
    page.on('console', (msg) => {
      if (msg.type() === 'error') consoleErrors.push(msg.text());
    });
    page.on('pageerror', (err) => pageErrors.push(err.message));

    await page.goto(`${DEV_BASE}/#ui`);
    await expect(page.locator('#standalone-ui-stat-strip .pui-stat-strip')).toBeVisible();
    await expect(page.locator('#ui-tabs-mount .pui-tabs')).toBeVisible();
    await expect(page.locator('#ui-tabs-wc .pui-tabs')).toBeVisible();
    await expect(page.locator('#ui-accordion-mount .pui-accordion')).toBeVisible();
    await expect(page.locator('#ui-accordion-wc .pui-accordion')).toBeVisible();
    await expect(page.locator('#ui-stepper-mount .pui-stepper')).toBeVisible();
    await expect(page.locator('#ui-stepper-wc .pui-stepper')).toBeVisible();

    // 1. Primitives & token bridge override
    await page.locator('[data-ui-palette="indigo"]').click();
    await expect(page.locator('#ui-primitives-status')).toContainText('Indigo Brand');
    await page.locator('#ui-primitives-cards [data-pui-action="assign-104"]').click();
    await expect(page.locator('#ui-card-grid-status')).toContainText('assign-104');

    // 2. Tabs keyboard navigation (ArrowRight, End, Home) + skipped disabled tab
    const firstTab = page.locator('#ui-tabs-mount [data-pui-tab-id="overview"]');
    const secondTab = page.locator('#ui-tabs-mount [data-pui-tab-id="checks"]');
    const thirdTab = page.locator('#ui-tabs-mount [data-pui-tab-id="audit"]');
    await firstTab.focus();
    await page.keyboard.press('ArrowRight');
    await expect(secondTab).toHaveAttribute('aria-selected', 'true');
    await expect(page.locator('#ui-tabs-mount [data-pui-panel-id="checks"]')).toBeVisible();
    await page.keyboard.press('End');
    // Skips disabled "locked" tab and lands on "audit"
    await expect(thirdTab).toHaveAttribute('aria-selected', 'true');
    await page.keyboard.press('Home');
    await expect(firstTab).toHaveAttribute('aria-selected', 'true');

    // Manual activation mode on <pallattu-tabs>
    const wcStaging = page.locator('#ui-tabs-wc [data-pui-tab-id="staging"]');
    const wcProd = page.locator('#ui-tabs-wc [data-pui-tab-id="prod"]');
    await wcStaging.focus();
    await page.keyboard.press('ArrowRight');
    await expect(wcProd).toBeFocused();
    await expect(wcStaging).toHaveAttribute('aria-selected', 'true');
    await page.keyboard.press('Enter');
    await expect(wcProd).toHaveAttribute('aria-selected', 'true');

    // 3. Accordion Expand/Collapse All sync + exclusive mode
    const toggleAllBtn = page.locator('#ui-accordion-mount [data-pui-toggle-all]');
    await expect(toggleAllBtn).toHaveAttribute('aria-expanded', 'false');
    await toggleAllBtn.click();
    await expect(toggleAllBtn).toHaveAttribute('aria-expanded', 'true');
    await expect(page.locator('#ui-accordion-mount details[open]')).toHaveCount(3);
    await toggleAllBtn.click();
    await expect(toggleAllBtn).toHaveAttribute('aria-expanded', 'false');
    await expect(page.locator('#ui-accordion-mount details[open]')).toHaveCount(0);

    // Exclusive <pallattu-accordion>
    await page.locator('#ui-accordion-wc [data-pui-accordion-id="plan-b"] summary').click();
    await expect(page.locator('#ui-accordion-wc details[open]')).toHaveCount(1);
    await expect(page.locator('#ui-accordion-wc [data-pui-accordion-id="plan-b"]')).toHaveAttribute('open', '');

    // 4. Stepper click & keyboard Next
    const approveStep = page.locator('#ui-stepper-mount [data-pui-step-id="approve"]');
    await approveStep.click();
    await expect(approveStep).toHaveAttribute('aria-current', 'step');
    await expect(page.locator('#ui-stepper-status')).toContainText('approve');
    await page.locator('#ui-step-next').click();
    await expect(page.locator('#ui-stepper-mount [data-pui-step-id="complete"]')).toHaveAttribute('aria-current', 'step');

    // 5. WCAG 2.2 AA contrast in light mode
    await expectContrastAtLeast(page.locator('#ui-primitives-badges .pui-badge').first());
    await expectContrastAtLeast(page.locator('#ui-primitives-callouts .pui-callout-body').first());
    await expectContrastAtLeast(page.locator('#ui-primitives-cards .pui-card-title').first());
    await expectContrastAtLeast(page.locator('#ui-tabs-mount .pui-tab[aria-selected="true"]'));
    await expectContrastAtLeast(page.locator('#ui-accordion-mount .pui-accordion-summary').first());
    await expectContrastAtLeast(page.locator('#ui-stepper-mount .pui-step[data-step-status="current"] .pui-step-label'));

    // 6. Toggle Dark Mode & re-verify WCAG 2.2 AA contrast
    await page.locator('#btn-toggle-theme').click();
    await expectContrastAtLeast(page.locator('#ui-primitives-badges .pui-badge').first());
    await expectContrastAtLeast(page.locator('#ui-primitives-callouts .pui-callout-body').first());
    await expectContrastAtLeast(page.locator('#ui-primitives-cards .pui-card-title').first());
    await expectContrastAtLeast(page.locator('#ui-tabs-mount .pui-tab[aria-selected="true"]'));
    await expectContrastAtLeast(page.locator('#ui-accordion-mount .pui-accordion-summary').first());
    await expectContrastAtLeast(page.locator('#ui-stepper-mount .pui-step[data-step-status="current"] .pui-step-label'));

    expect(consoleErrors).toEqual([]);
    expect(pageErrors).toEqual([]);
  });

  test('operates native modal dialog, slide-over drawer, popover action menu, and toast region with WCAG 2.2 AA contrast', async ({
    page,
  }) => {
    const consoleErrors: string[] = [];
    const pageErrors: string[] = [];
    page.on('console', (msg) => {
      if (msg.type() === 'error') consoleErrors.push(msg.text());
    });
    page.on('pageerror', (err) => pageErrors.push(err.message));

    await page.goto(`${DEV_BASE}/#ui`);
    await expect(page.locator('#standalone-ui-dialog')).toBeVisible();
    await expect(page.locator('#standalone-ui-menu')).toBeVisible();
    await expect(page.locator('#standalone-ui-toast')).toBeVisible();

    // 1. Modal dialog open, contrast check, confirm submit & Escape dismissal
    await page.locator('[data-pui-dialog-trigger="ui-demo-confirm-modal"]').click();
    const modal = page.locator('#ui-demo-confirm-modal');
    await expect(modal).toBeVisible();
    await expectContrastAtLeast(modal.locator('.pui-dialog-title'));
    await expectContrastAtLeast(modal.locator('.pui-dialog-body'));
    await modal.locator('button[value="archive"]').click();
    await expect(modal).toBeHidden();
    await expect(page.locator('#ui-dialog-status')).toContainText('returnValue: "archive"');

    // Reopen and close via Escape
    await page.locator('[data-pui-dialog-trigger="ui-demo-confirm-modal"]').click();
    await expect(modal).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(modal).toBeHidden();

    // Slide-over drawer
    await page.locator('[data-pui-dialog-trigger="ui-demo-detail-drawer"]').click();
    const drawer = page.locator('#ui-demo-detail-drawer');
    await expect(drawer).toBeVisible();
    await drawer.locator('[data-pui-dialog-close]').click();
    await expect(drawer).toBeHidden();

    // 2. Action menu keyboard open, Space checkbox keep-open, Enter close + focus return
    const menuTrigger = page.locator('#ui-menu-mount [data-pui-menu-trigger]');
    await menuTrigger.focus();
    await page.keyboard.press('ArrowDown');
    const menuPopover = page.locator('#ui-demo-actions-menu-popover');
    await expect(menuPopover).toBeVisible();
    await expectContrastAtLeast(menuPopover.locator('.pui-menu-item').first());

    const checkboxItem = menuPopover.locator('[data-pui-menu-id="pin"]');
    await checkboxItem.focus();
    await page.keyboard.press('Space');
    await expect(checkboxItem).toHaveAttribute('aria-checked', 'false');
    await expect(menuPopover).toBeVisible();

    const dupItem = menuPopover.locator('[data-pui-menu-id="duplicate"]');
    await dupItem.focus();
    await page.keyboard.press('Enter');
    await expect(menuPopover).toBeHidden();
    await expect(menuTrigger).toBeFocused();
    await expect(page.locator('#ui-menu-status')).toContainText('duplicate');

    // 3. Toast region show, contrast check, action click & dismiss all
    await page.locator('#ui-toast-success').click();
    const toastRegion = page.locator('#ui-demo-toasts');
    await expect(toastRegion).toBeVisible();
    await expect(toastRegion.locator('.pui-toast')).toHaveCount(1);
    await expectContrastAtLeast(toastRegion.locator('.pui-toast-title').first());
    await expectContrastAtLeast(toastRegion.locator('.pui-toast-msg').first());

    await toastRegion.locator('[data-pui-toast-action]').first().click();
    await expect(page.locator('#ui-toast-status')).toContainText('action clicked');
    await expect(toastRegion.locator('.pui-toast')).toHaveCount(0);

    // 4. Dark mode contrast for open Dialog, Menu, and Toast
    await page.locator('#btn-toggle-theme').click();
    await page.locator('#ui-toast-danger').click();
    await expectContrastAtLeast(toastRegion.locator('.pui-toast-title').first());
    await expectContrastAtLeast(toastRegion.locator('.pui-toast-msg').first());
    await page.locator('#ui-toast-clear').click();

    await menuTrigger.click();
    await expect(menuPopover).toBeVisible();
    await expectContrastAtLeast(menuPopover.locator('.pui-menu-item').first());
    await page.keyboard.press('Escape');

    await page.locator('[data-pui-dialog-trigger="ui-demo-confirm-modal"]').click();
    await expect(modal).toBeVisible();
    await expectContrastAtLeast(modal.locator('.pui-dialog-title'));
    await expectContrastAtLeast(modal.locator('.pui-dialog-body'));
    await page.keyboard.press('Escape');

    expect(consoleErrors).toEqual([]);
    expect(pageErrors).toEqual([]);
  });

  test('UI4 Kanban board: WIP limit blocks move, single-pointer & keyboard moves work, undo/redo and light/dark contrast pass', async ({
    page,
  }) => {
    const consoleErrors: string[] = [];
    const pageErrors: string[] = [];
    page.on('console', (msg) => {
      if (msg.type() === 'error') consoleErrors.push(msg.text());
    });
    page.on('pageerror', (err) => pageErrors.push(String(err)));

    await page.goto(`${DEV_BASE}/#ui`);
    const mount = page.locator('#ui-kanban-mount');
    await mount.scrollIntoViewIfNeeded();
    await expect(mount.locator('.pui-kanban')).toBeVisible();
    await expect(mount.locator('.pui-kanban-col')).toHaveCount(3);
    await expect(page.locator('#ui-kanban-wc .pui-kanban-col')).toHaveCount(2);

    const status = page.locator('#ui-kanban-status');

    // Light theme WCAG 2.2 AA contrast on kanban elements
    await expectContrastAtLeast(mount.locator('.pui-kanban-col-title').first());
    await expectContrastAtLeast(mount.locator('.pui-kanban-col-count').first());
    await expectContrastAtLeast(mount.locator('.pui-kanban-card-title').first());

    // Attempting to move kb-1 from backlog -> doing is blocked because doing is at WIP limit 2/2
    await mount
      .locator('[data-pui-kanban-card="kb-1"] [data-pui-move-btn="next"]')
      .click();
    await expect(status).toContainText('Blocked move of kb-1 to doing (WIP_LIMIT_REACHED)');
    await expect(mount.locator('[data-pui-kanban-col="backlog"] [data-pui-kanban-card="kb-1"]')).toBeVisible();

    // Move kb-2 from doing -> done (doing drops to 1/2)
    await mount
      .locator('[data-pui-kanban-card="kb-2"] [data-pui-move-btn="next"]')
      .click();
    await expect(status).toContainText('Moved kb-2: doing -> done');
    await expect(mount.locator('[data-pui-kanban-col="done"] [data-pui-kanban-card="kb-2"]')).toBeVisible();

    // Now move kb-1 from backlog -> doing succeeds via keyboard Grab-Move-Drop
    const kb1Handle = mount.locator('[data-pui-kanban-handle="kb-1"]');
    await kb1Handle.focus();
    await page.keyboard.press('Space');
    await expect(mount.locator('[data-pui-kanban-handle="kb-1"]')).toHaveAttribute('aria-pressed', 'true');
    await page.keyboard.press('ArrowRight');
    await page.keyboard.press('Space');
    await expect(status).toContainText('Moved kb-1: backlog -> doing');
    await expect(mount.locator('[data-pui-kanban-col="doing"] [data-pui-kanban-card="kb-1"]')).toBeVisible();
    await expect(mount.locator('[data-pui-kanban-handle="kb-1"]')).toBeFocused();

    // Undo and Redo buttons
    await expect(page.locator('#ui-kanban-undo')).toBeEnabled();
    await page.locator('#ui-kanban-undo').click();
    await expect(mount.locator('[data-pui-kanban-col="backlog"] [data-pui-kanban-card="kb-1"]')).toBeVisible();
    await expect(page.locator('#ui-kanban-redo')).toBeEnabled();
    await page.locator('#ui-kanban-redo').click();
    await expect(mount.locator('[data-pui-kanban-col="doing"] [data-pui-kanban-card="kb-1"]')).toBeVisible();

    // Column collapse toggle updates aria-expanded
    const toggleBacklog = mount.locator('[data-pui-col-toggle="backlog"]');
    await expect(toggleBacklog).toHaveAttribute('aria-expanded', 'true');
    await toggleBacklog.click();
    await expect(toggleBacklog).toHaveAttribute('aria-expanded', 'false');
    await toggleBacklog.click();
    await expect(toggleBacklog).toHaveAttribute('aria-expanded', 'true');

    // Dark theme contrast
    await page.locator('#btn-toggle-theme').click();
    await expectContrastAtLeast(mount.locator('.pui-kanban-col-title').first());
    await expectContrastAtLeast(mount.locator('.pui-kanban-col-count').first());
    await expectContrastAtLeast(mount.locator('.pui-kanban-card-title').first());

    expect(consoleErrors).toEqual([]);
    expect(pageErrors).toEqual([]);
  });

  test('UI5 Calendar & Agenda: month/week/day/agenda views, keyboard grid nav, reschedule, and light/dark WCAG 2.2 AA contrast', async ({
    page,
  }) => {
    const consoleErrors: string[] = [];
    const pageErrors: string[] = [];
    page.on('console', (msg) => {
      if (msg.type() === 'error') consoleErrors.push(msg.text());
    });
    page.on('pageerror', (err) => pageErrors.push(err.message));

    await page.goto(`${DEV_BASE}/#ui`);
    const mount = page.locator('#ui-calendar-mount');
    await mount.scrollIntoViewIfNeeded();
    await expect(mount.locator('.pui-calendar')).toBeVisible();
    await expect(mount.locator('[role="gridcell"]')).toHaveCount(42);
    await expect(page.locator('#ui-calendar-wc .pui-cal-agenda-card')).toHaveCount(6);

    const status = page.locator('#ui-calendar-status');

    // Light theme WCAG 2.2 AA contrast
    await expectContrastAtLeast(mount.locator('.pui-cal-title'));
    await expectContrastAtLeast(mount.locator('.pui-cal-weekday').first());
    await expectContrastAtLeast(mount.locator('.pui-cal-day-btn').first());
    await expectContrastAtLeast(mount.locator('.pui-cal-event').first());

    // Keyboard navigation in Month grid (2026-05-06 -> ArrowRight -> 2026-05-07 -> ArrowDown -> 2026-05-14 -> Enter)
    const focusedBtn = mount.locator('[data-pui-cal-date="2026-05-06"]');
    await focusedBtn.focus();
    await page.keyboard.press('ArrowRight');
    await expect(mount.locator('[data-pui-cal-date="2026-05-07"]')).toBeFocused();
    await page.keyboard.press('ArrowDown');
    await expect(mount.locator('[data-pui-cal-date="2026-05-14"]')).toBeFocused();
    await page.keyboard.press('Enter');
    await expect(status).toContainText('Selected 2026-05-14');

    // Event click
    await mount.locator('[data-pui-cal-event="cal-2"]').first().click();
    await expect(status).toContainText('Clicked "Gateway Calibration Sync"');

    // Switch to Agenda view and reschedule cal-2 (+1d -> 2026-05-07)
    await mount.locator('[data-pui-cal-view="agenda"]').click();
    await expect(status).toContainText('View changed to agenda');
    await mount.locator('[data-pui-cal-event-id="cal-2"][data-pui-cal-shift="1"]').click();
    await expect(status).toContainText('Rescheduled "Gateway Calibration Sync": 2026-05-06 -> 2026-05-07');

    // Switch through Week -> Day -> Month views
    await mount.locator('[data-pui-cal-view="week"]').click();
    await expect(mount.locator('.pui-cal-week-col')).toHaveCount(7);
    await mount.locator('[data-pui-cal-view="day"]').click();
    await expect(mount.locator('.pui-cal-day-view')).toBeVisible();
    await mount.locator('[data-pui-cal-view="month"]').click();
    await expect(mount.locator('[role="gridcell"]')).toHaveCount(42);

    // Dark theme contrast
    await page.locator('#btn-toggle-theme').click();
    await expectContrastAtLeast(mount.locator('.pui-cal-title'));
    await expectContrastAtLeast(mount.locator('.pui-cal-weekday').first());
    await expectContrastAtLeast(mount.locator('.pui-cal-day-btn').first());
    await expectContrastAtLeast(mount.locator('.pui-cal-event').first());

    expect(consoleErrors).toEqual([]);
    expect(pageErrors).toEqual([]);
  });

  test('UI6 Timeline, Command Palette & Split-Pane: category filtering, fuzzy combobox dialog, keyboard splitter, and WCAG 2.2 AA contrast', async ({
    page,
  }) => {
    const consoleErrors: string[] = [];
    const pageErrors: string[] = [];
    page.on('console', (msg) => {
      if (msg.type() === 'error') consoleErrors.push(msg.text());
    });
    page.on('pageerror', (err) => pageErrors.push(err.message));

    await page.goto(`${DEV_BASE}/#ui`);

    // 1. Timeline
    const tlMount = page.locator('#ui-timeline-mount');
    await tlMount.scrollIntoViewIfNeeded();
    await expect(tlMount.locator('.pui-timeline-item')).toHaveCount(3);
    await expect(page.locator('#ui-timeline-wc .pui-timeline-item')).toHaveCount(2);
    await expectContrastAtLeast(tlMount.locator('.pui-timeline-title-btn').first());
    await expectContrastAtLeast(tlMount.locator('.pui-timeline-desc').first());

    await tlMount.locator('[data-pui-timeline-filter="Security"]').click();
    await expect(tlMount.locator('.pui-timeline-item')).toHaveCount(1);
    await expect(page.locator('#ui-timeline-status')).toContainText('Security (1 entries)');

    // 2. Command Palette
    const cmdMount = page.locator('#ui-command-mount');
    await cmdMount.scrollIntoViewIfNeeded();
    const cmdTrigger = cmdMount.locator('[data-pui-command-trigger]');
    const cmdDialog = page.locator('#ui-demo-command');
    await cmdTrigger.click();
    await expect(cmdDialog).toBeVisible();
    await expectContrastAtLeast(cmdDialog.locator('.pui-command-option').first());

    const cmdInput = cmdDialog.locator('[data-pui-command-input]');
    await cmdInput.fill('wcag');
    await expect(cmdDialog.locator('[role="option"]')).toHaveCount(1);
    await cmdInput.press('Enter');
    await expect(cmdDialog).toBeHidden();
    await expect(page.locator('#ui-command-status')).toContainText('Executed "Run WCAG AA Audit"');

    // Reopen and press Escape -> restores focus to trigger
    await cmdTrigger.click();
    await expect(cmdDialog).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(cmdDialog).toBeHidden();
    await expect(cmdTrigger).toBeFocused();

    // 3. Split-Pane
    const splitMount = page.locator('#ui-split-mount');
    await splitMount.scrollIntoViewIfNeeded();
    const separator = splitMount.locator('[role="separator"]');
    await expect(separator).toHaveAttribute('aria-valuenow', '40');
    await expect(page.locator('#ui-split-wc [role="separator"]')).toHaveAttribute('aria-valuenow', '45');
    await expectContrastAtLeast(splitMount.locator('.pui-split-pane-header').first());
    await expectContrastAtLeast(splitMount.locator('.pui-split-pane-body').first());

    await separator.focus();
    await page.keyboard.press('ArrowRight');
    await expect(separator).toHaveAttribute('aria-valuenow', '44');
    await page.keyboard.press('End');
    await expect(separator).toHaveAttribute('aria-valuenow', '80');
    await page.locator('#ui-split-reset').click();
    await expect(separator).toHaveAttribute('aria-valuenow', '40');

    // 4. Dark theme contrast across Timeline, Command, and Split-Pane
    await page.locator('#btn-toggle-theme').click();
    await expectContrastAtLeast(tlMount.locator('.pui-timeline-title-btn').first());
    await expectContrastAtLeast(splitMount.locator('.pui-split-pane-header').first());
    await cmdTrigger.click();
    await expect(cmdDialog).toBeVisible();
    await expectContrastAtLeast(cmdDialog.locator('.pui-command-option').first());
    await page.keyboard.press('Escape');

    expect(consoleErrors).toEqual([]);
    expect(pageErrors).toEqual([]);
  });

  test('UI7 Date Picker, Virtualized Combobox & Tree Explorer: presets, 500-item virtualization, TreeView keyboard nav, and WCAG 2.2 AA contrast', async ({
    page,
  }) => {
    const consoleErrors: string[] = [];
    const pageErrors: string[] = [];
    page.on('console', (msg) => {
      if (msg.type() === 'error') consoleErrors.push(msg.text());
    });
    page.on('pageerror', (err) => pageErrors.push(err.message));

    await page.goto(`${DEV_BASE}/#ui`);

    // 1. Date Picker range preset & clear
    const dpMount = page.locator('#ui-date-picker-mount');
    await dpMount.scrollIntoViewIfNeeded();
    await expectContrastAtLeast(dpMount.locator('.pui-dp-trigger'));
    await dpMount.locator('[data-pui-dp-trigger]').click();
    await expect(dpMount.locator('[data-pui-dp-popover]')).toBeVisible();
    await expectContrastAtLeast(dpMount.locator('.pui-dp-preset').first());
    await dpMount.locator('[data-pui-dp-preset="last7"]').click();
    await expect(dpMount.locator('[data-pui-dp-trigger]')).toContainText('2026-04-30 to 2026-05-06');
    await expect(page.locator('#ui-date-picker-status')).toContainText('2026-04-30 to 2026-05-06');
    await expect(page.locator('#ui-date-picker-wc [data-pui-dp-trigger]')).toContainText('2026-05-06');
    await dpMount.locator('[data-pui-dp-clear]').click();
    await expect(page.locator('#ui-date-picker-status')).toContainText('Range cleared');

    // 2. Virtualized Combobox over 500 options
    const cbMount = page.locator('#ui-combobox-mount');
    await cbMount.scrollIntoViewIfNeeded();
    const cbInput = cbMount.locator('[data-pui-cb-input]');
    await cbInput.click();
    await expect(cbMount.locator('[data-pui-cb-listbox]')).toBeVisible();
    const renderedOptionCount = await cbMount.locator('[data-pui-cb-option]').count();
    expect(renderedOptionCount).toBeLessThan(40);
    await expectContrastAtLeast(cbMount.locator('.pui-cb-option').first());
    await expectContrastAtLeast(cbMount.locator('.pui-cb-chip').first());

    await cbInput.fill('Station 240');
    await expect(cbMount.locator('[data-pui-cb-option]')).toHaveCount(1);
    await cbInput.press('Enter');
    await expect(cbMount.locator('[data-pui-cb-chip="st-240"]')).toBeVisible();
    await expect(page.locator('#ui-combobox-status')).toContainText('st-240');
    await cbMount.locator('[data-pui-cb-remove="st-1"]').click();
    await expect(cbMount.locator('[data-pui-cb-chip="st-1"]')).toHaveCount(0);

    // 3. Accessible Virtualized Tree Explorer
    const treeMount = page.locator('#ui-tree-mount');
    await treeMount.scrollIntoViewIfNeeded();
    const firstRoot = treeMount.locator('[data-pui-tree-id="ws-telemetry"]');
    await expect(firstRoot).toHaveAttribute('aria-expanded', 'false');
    await expectContrastAtLeast(firstRoot);

    await firstRoot.focus();
    await page.keyboard.press('ArrowRight');
    await expect(treeMount.locator('[data-pui-tree-id="ws-telemetry"]')).toHaveAttribute('aria-expanded', 'true');
    await page.keyboard.press('ArrowDown');
    await expect(treeMount.locator('[data-pui-tree-id="tel-1"]')).toBeFocused();
    await page.keyboard.press('Enter');
    await expect(page.locator('#ui-tree-status')).toContainText('Selected: TEL Sensor #1');

    // Expand All (204 nodes) renders virtualized DOM slice cleanly
    await page.locator('#ui-tree-expand-all').click();
    const visibleTreeDomNodes = await treeMount.locator('[role="treeitem"]').count();
    expect(visibleTreeDomNodes).toBeLessThan(45);
    await expect(page.locator('#ui-tree-wc [role="treeitem"]')).toHaveCount(3);

    // 4. Dark theme contrast across Date Picker, Combobox, and Tree
    await page.locator('#btn-toggle-theme').click();
    await expectContrastAtLeast(dpMount.locator('.pui-dp-trigger'));
    await expectContrastAtLeast(cbMount.locator('.pui-cb-chip').first());
    await expectContrastAtLeast(treeMount.locator('[role="treeitem"]').first());

    expect(consoleErrors).toEqual([]);
    expect(pageErrors).toEqual([]);
  });

  test('UI8 Narrow-viewport reflow (390x844) and light/dark WCAG 2.2 AA contrast', async ({
    page,
  }) => {
    const consoleErrors: string[] = [];
    const pageErrors: string[] = [];
    page.on('console', (msg) => {
      if (msg.type() === 'error') consoleErrors.push(msg.text());
    });
    page.on('pageerror', (err) => pageErrors.push(err.message));

    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto(`${DEV_BASE}/#ui`);

    await expect(page.locator('#standalone-ui-stat-strip .pui-stat-strip')).toBeVisible();
    await expectContrastAtLeast(page.locator('#standalone-ui-stat-strip .pui-stat-value').first());
    await page.locator('#ui-split-mount').scrollIntoViewIfNeeded();
    await expectContrastAtLeast(page.locator('#ui-split-mount .pui-split-pane-header').first());
    await page.locator('#ui-date-picker-mount').scrollIntoViewIfNeeded();
    await expectContrastAtLeast(page.locator('#ui-date-picker-mount .pui-dp-trigger'));

    await page.locator('#btn-toggle-theme').click();
    await expectContrastAtLeast(page.locator('#ui-date-picker-mount .pui-dp-trigger'));

    expect(consoleErrors).toEqual([]);
    expect(pageErrors).toEqual([]);
  });

  test('UI9 Feedback, Switch, CodeSnippet, Popover, Tooltip, Segmented, Chips, Breadcrumbs, Pagination, Slider, FileUpload & AppShell', async ({
    page,
  }) => {
    const consoleErrors: string[] = [];
    const pageErrors: string[] = [];
    page.on('console', (msg) => {
      if (msg.type() === 'error') consoleErrors.push(msg.text());
    });
    page.on('pageerror', (err) => pageErrors.push(err.message));

    await page.setViewportSize({ width: 1280, height: 900 });
    await page.goto(`${DEV_BASE}/#ui`);

    // 1. Skeleton, Progress & Avatars
    const skeletonHost = page.locator('#standalone-ui-skeleton');
    await skeletonHost.scrollIntoViewIfNeeded();
    await expect(skeletonHost.locator('.pui-skeleton').first()).toBeVisible();
    const progressHost = page.locator('#standalone-ui-progress');
    await progressHost.scrollIntoViewIfNeeded();
    await expect(progressHost.locator('.pui-progress').first()).toBeVisible();
    await page.locator('#ui-progress-step').click();
    await expect(page.locator('#ui-feedback-status')).toHaveText('Linear progress: 76%');
    const avatarHost = page.locator('#standalone-ui-avatar');
    await avatarHost.scrollIntoViewIfNeeded();
    await expect(avatarHost.locator('.pui-avatar').first()).toBeVisible();
    await expect(avatarHost.locator('.pui-avatar-group')).toBeVisible();

    // 2. Switch, Description List & Code Snippet
    const switchHost = page.locator('#standalone-ui-switch');
    await switchHost.scrollIntoViewIfNeeded();
    await switchHost.locator('#ui-switch-mount input[type="checkbox"]').click();
    await expect(page.locator('#ui-switch-status')).toHaveText('Switch: disabled');
    const displayHost = page.locator('#standalone-ui-description-list');
    await displayHost.scrollIntoViewIfNeeded();
    await expect(displayHost.locator('.pui-dl')).toBeVisible();
    const snippetHost = page.locator('#standalone-ui-code-snippet');
    await snippetHost.scrollIntoViewIfNeeded();
    await snippetHost.locator('#ui-snippet-mount [data-pui-copy]').click();
    await expect(page.locator('#ui-snippet-status')).toContainText('Copied snippet');

    // 3. Popover, Tooltip & Toggletip
    const popoverHost = page.locator('#standalone-ui-popover');
    await popoverHost.scrollIntoViewIfNeeded();
    await popoverHost.locator('#ui-popover-mount [data-pui-popover-trigger]').click();
    await expect(page.locator('#ui-popover-status')).toHaveText('Popover opened');
    await page.keyboard.press('Escape');
    const tooltipHost = page.locator('#standalone-ui-tooltip');
    await tooltipHost.scrollIntoViewIfNeeded();
    await tooltipHost.locator('#ui-tooltip-toggle-mount [data-pui-tooltip-trigger]').click();
    await expect(page.locator('#ui-tooltip-status')).toHaveText('Toggletip opened');
    await page.keyboard.press('Escape');

    // 4. Segmented Control & Filter Chips
    const segHost = page.locator('#standalone-ui-segmented');
    await segHost.scrollIntoViewIfNeeded();
    await segHost.locator('#ui-segmented-mount [data-pui-seg-id="week"]').click();
    await expect(page.locator('#ui-segmented-status')).toContainText('Segment: week');
    const chipsHost = page.locator('#standalone-ui-chips');
    await chipsHost.scrollIntoViewIfNeeded();
    await chipsHost.locator('#ui-chips-mount [data-pui-chip-toggle="north"]').click();
    await chipsHost.locator('#ui-chips-mount [data-pui-chips-clear]').click();
    await page.locator('#ui-chips-reset').click();
    await expect(page.locator('#ui-chips-status')).toContainText('Chips reset');

    // 5. Breadcrumbs & Pagination
    const breadcrumbsHost = page.locator('#standalone-ui-breadcrumbs');
    await breadcrumbsHost.scrollIntoViewIfNeeded();
    await breadcrumbsHost.locator('#ui-breadcrumbs-mount [data-pui-crumb-expand]').first().click();
    await expect(page.locator('#ui-breadcrumbs-status')).toHaveText('Expanded collapsed breadcrumb trail');
    const navHost = page.locator('#standalone-ui-pagination');
    await navHost.scrollIntoViewIfNeeded();
    await navHost.locator('#ui-pagination-mount [data-pui-page="3"][aria-label="Page 3"]').click();
    await expect(page.locator('#ui-pagination-status')).toContainText('Page 3');
    await navHost.locator('#ui-pagination-mount [data-pui-page-size]').selectOption('50');
    await expect(page.locator('#ui-pagination-status')).toContainText('50 per page');

    // 6. Range Slider
    const sliderHost = page.locator('#standalone-ui-slider');
    await sliderHost.scrollIntoViewIfNeeded();
    await expect(sliderHost.locator('#ui-slider-single-mount input[type="range"]')).toHaveCount(1);
    await expect(sliderHost.locator('#ui-slider-range-mount input[type="range"]')).toHaveCount(2);
    await sliderHost.locator('#ui-slider-single-mount [data-pui-slider-thumb="single"]').evaluate((el) => {
      const input = el as HTMLInputElement;
      input.value = '55';
      input.dispatchEvent(new Event('input', { bubbles: true }));
    });
    await expect(page.locator('#ui-slider-status')).toContainText('Opacity: 55%');

    // 7. File Upload Dropzone
    const uploadHost = page.locator('#standalone-ui-file-upload');
    await uploadHost.scrollIntoViewIfNeeded();
    await uploadHost.locator('#ui-upload-mount [data-pui-file-input]').setInputFiles({
      name: 'batch.csv',
      mimeType: 'text/csv',
      buffer: Buffer.from('id,val\n1,42\n', 'utf8'),
    });
    await expect(page.locator('#ui-upload-status')).toContainText('batch.csv [done]');

    // 8. Responsive App Shell
    const shellHost = page.locator('#standalone-ui-app-shell');
    await shellHost.scrollIntoViewIfNeeded();
    await shellHost.locator('#ui-shell-mount [data-pui-nav-id="alerts"]').click();
    await expect(page.locator('#ui-shell-status')).toHaveText('Active route: alerts');
    await shellHost.locator('#ui-shell-mount [data-pui-collapse-toggle]').click();
    await expect(page.locator('#ui-shell-status')).toHaveText('Sidebar collapsed to rail');

    // 9. Light & Dark Theme WCAG 2.2 AA Contrast Checks
    const checkContrast = async (): Promise<void> => {
      await expectContrastAtLeast(displayHost.locator('.pui-dl-desc').first());
      await expectContrastAtLeast(segHost.locator('.pui-seg-btn[aria-checked="true"]').first());
      await expectContrastAtLeast(chipsHost.locator('.pui-chip-btn').first());
      await expectContrastAtLeast(navHost.locator('.pui-page-btn[aria-current="page"]').first());
      await expectContrastAtLeast(sliderHost.locator('.pui-slider-value').first());
      await expectContrastAtLeast(shellHost.locator('.pui-shell-nav-link[aria-current="page"]').first());
    };

    await checkContrast();
    await page.locator('#btn-toggle-theme').click();
    await checkContrast();

    expect(consoleErrors).toEqual([]);
    expect(pageErrors).toEqual([]);
  });

  test('UI10 Banner, Kbd, Divider, Carousel, Toolbar, ContextMenu, Rating, OTP, ColorPicker & Transfer', async ({
    page,
  }) => {
    const consoleErrors: string[] = [];
    const pageErrors: string[] = [];
    page.on('console', (msg) => {
      if (msg.type() === 'error') consoleErrors.push(msg.text());
    });
    page.on('pageerror', (err) => pageErrors.push(err.message));

    await page.setViewportSize({ width: 1280, height: 900 });
    await page.goto(`${DEV_BASE}/#ui`);

    // 1. Banner, Kbd & Dividers
    const bannerHost = page.locator('#standalone-ui-banner');
    await bannerHost.scrollIntoViewIfNeeded();
    await bannerHost.locator('#ui-banner-mount [data-pui-banner-dismiss]').click();
    await expect(page.locator('#ui-banner-status')).toHaveText('Banner dismissed');
    await page.locator('#ui-banner-restore').click();
    await expect(page.locator('#ui-banner-status')).toHaveText('Banner restored');
    const kbdHost = page.locator('#standalone-ui-kbd');
    await kbdHost.scrollIntoViewIfNeeded();
    await expect(kbdHost.locator('.pui-kbd').first()).toBeVisible();
    const dividerHost = page.locator('#standalone-ui-divider');
    await dividerHost.scrollIntoViewIfNeeded();
    await expect(dividerHost.locator('.pui-divider').first()).toBeVisible();

    // 2. Carousel
    const carouselHost = page.locator('#standalone-ui-carousel');
    await carouselHost.scrollIntoViewIfNeeded();
    await carouselHost.locator('#ui-carousel-mount [data-pui-carousel-next]').click();
    await expect(page.locator('#ui-carousel-status')).toHaveText('Slide 2 of 3 (gw)');
    await carouselHost.locator('#ui-carousel-mount [data-pui-carousel-marker="2"]').click();
    await expect(page.locator('#ui-carousel-status')).toHaveText('Slide 3 of 3 (sw)');

    // 3. Toolbar
    const toolbarHost = page.locator('#standalone-ui-toolbar');
    await toolbarHost.scrollIntoViewIfNeeded();
    const lockBtn = toolbarHost.locator('#ui-toolbar-mount [data-pui-tb-item="lock"]');
    await lockBtn.click();
    await expect(lockBtn).toHaveAttribute('aria-pressed', 'true');
    await expect(page.locator('#ui-toolbar-status')).toHaveText('Toolbar lock: pressed');
    await toolbarHost.locator('#ui-toolbar-mount [data-pui-tb-item="center"]').click();
    await expect(toolbarHost.locator('#ui-toolbar-mount [data-pui-tb-item="left"]')).toHaveAttribute('aria-pressed', 'false');
    await toolbarHost.locator('#ui-toolbar-mount [data-pui-tb-item="export"]').click();
    await expect(page.locator('#ui-toolbar-status')).toHaveText('Toolbar action: export');

    // 4. Context Menu
    const ctxHost = page.locator('#standalone-ui-context-menu');
    await ctxHost.scrollIntoViewIfNeeded();
    await ctxHost.locator('#ui-ctx-mount [data-pui-ctx-trigger]').click();
    await expect(ctxHost.locator('#ui-ctx-mount [data-pui-ctx-item="inspect"]')).toBeVisible();
    await ctxHost.locator('#ui-ctx-mount [data-pui-ctx-item="inspect"]').click();
    await expect(page.locator('#ui-ctx-status')).toContainText('Context action: inspect');

    // 5. Star Rating
    const ratingHost = page.locator('#standalone-ui-rating');
    await ratingHost.scrollIntoViewIfNeeded();
    await expect(ratingHost.locator('#ui-rating-readonly-mount meter.pui-rating')).toBeVisible();
    await ratingHost.locator('#ui-rating-interactive-mount [data-pui-rating-input]').evaluate((el) => {
      const input = el as HTMLInputElement;
      input.value = '4.5';
      input.dispatchEvent(new Event('input', { bubbles: true }));
    });
    await expect(page.locator('#ui-rating-status')).toHaveText('Your Rating: 4.5 / 5');

    // 6. SMS OTP Input
    const otpHost = page.locator('#standalone-ui-otp');
    await otpHost.scrollIntoViewIfNeeded();
    await otpHost.locator('#ui-otp-mount [data-pui-otp-input]').fill('482910');
    await expect(page.locator('#ui-otp-status')).toHaveText('Entered (6/6): 482910');
    await otpHost.locator('#ui-otp-mount button[type="submit"]').click();
    await expect(page.locator('#ui-otp-status')).toHaveText('Submitted OTP: 482910');

    // 7. Color Picker
    const colorHost = page.locator('#standalone-ui-color-picker');
    await colorHost.scrollIntoViewIfNeeded();
    await colorHost.locator('#ui-color-mount [data-pui-swatch="#047857"]').click();
    await expect(page.locator('#ui-color-status')).toContainText('Accent hex: #047857');
    await colorHost.locator('#ui-color-mount [data-pui-color-hex]').fill('#4338ca');
    await expect(page.locator('#ui-color-status')).toContainText('Accent hex: #4338ca');

    // 8. Dual-List Transfer
    const transferHost = page.locator('#standalone-ui-transfer');
    await transferHost.scrollIntoViewIfNeeded();
    await transferHost.locator('#ui-transfer-mount [data-pui-transfer-id="units"]').click();
    await transferHost.locator('#ui-transfer-mount [data-pui-transfer-move="to-selected"]').click();
    await expect(page.locator('#ui-transfer-status')).toContainText('revenue, units');

    // 9. Light & Dark Theme WCAG 2.2 AA Contrast Checks
    const checkContrast = async (): Promise<void> => {
      await expectContrastAtLeast(kbdHost.locator('.pui-kbd').first());
      await expectContrastAtLeast(bannerHost.locator('#ui-banner-mount .pui-banner-message').first());
      await expectContrastAtLeast(carouselHost.locator('.pui-carousel-slide-title').first());
      await expectContrastAtLeast(toolbarHost.locator('.pui-toolbar-btn[aria-pressed="true"]').first());
      await expectContrastAtLeast(ctxHost.locator('.pui-ctx-title').first());
      await expectContrastAtLeast(otpHost.locator('.pui-otp-input').first());
      await expectContrastAtLeast(colorHost.locator('.pui-color-hex').first());
      await expectContrastAtLeast(transferHost.locator('.pui-transfer-item-label').first());
    };

    await checkContrast();
    await page.locator('#btn-toggle-theme').click();
    await checkContrast();

    expect(consoleErrors).toEqual([]);
    expect(pageErrors).toEqual([]);
  });
});
