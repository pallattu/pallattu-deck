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
    await expect(page.locator('#standalone-ui-primitives .pui-stat-strip')).toBeVisible();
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
    await expect(page.locator('#ui-primitives-status')).toContainText('assign-104');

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
});
