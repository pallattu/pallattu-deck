import { expect, test } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';

let widget: string;
test.beforeAll(() => {
  widget = execFileSync(process.execPath, ['extensions/chatgpt-flow/build.mjs', '--stdout'], { encoding: 'utf8' });
});

for (const colorScheme of ['light', 'dark'] as const) {
  test('Pallattu Flow widget edits and exports in ' + colorScheme, async ({ page }) => {
    const errors: string[] = [];
    page.on('pageerror', error => errors.push(error.message));
    page.on('console', message => { if (message.type() === 'error') errors.push(message.text()); });
    await page.emulateMedia({ colorScheme });
    await page.setViewportSize({ width: colorScheme === 'dark' ? 360 : 800, height: 710 });
    await page.setContent('<iframe title="Preview" style="width:100%;height:670px;border:none"></iframe>');
    await page.evaluate(html => {
      const frame = document.querySelector('iframe')!;
      const send = (payload: object) => frame.contentWindow!.postMessage({ jsonrpc: '2.0', ...payload }, '*');
      window.addEventListener('message', ({ data }) => {
        if (data.method === 'ui/initialize') send({ id: data.id, result: { protocolVersion: '2026-01-26' } });
        if (data.method === 'ui/notifications/initialized') {
          send({ method: 'ui/notifications/tool-result', params: {
            structuredContent: { source: 'flow LR\nA[Client] --> B[Server]' },
          } });
        }
        if (data.method === 'ui/update-model-context') {
          frame.dataset.shared = data.params.structuredContent.source;
          send({ id: data.id, result: {} });
        }
      });
      frame.srcdoc = html;
    }, widget);
    const frame = page.frameLocator('iframe');
    await expect(frame.getByText('Drag nodes or edit the source.')).toBeVisible();
    const edit = frame.getByRole('button', { name: 'Edit source' });
    await edit.press('Enter');
    const draft = frame.getByLabel('Flow DSL or JSON');
    await expect(draft).toBeFocused();
    await draft.fill('{');
    const apply = frame.getByRole('button', { name: 'Apply changes' });
    await apply.press('Enter');
    await expect(draft).toBeFocused();
    await expect(frame.locator('#status')).toContainText('JSON');
    const next = 'flow LR\nA[API] --> B[Queue] --> C[(Data)]';
    await draft.fill(next);
    await apply.press('Enter');
    await expect(edit).toBeFocused();
    await frame.getByRole('button', { name: 'Use edits in chat' }).press('Enter');
    await expect(page.locator('iframe')).toHaveAttribute('data-shared', next);
    await expect(frame.locator('#canvas')).toContainText('Queue');
    expect(await frame.locator('body').evaluate(body => body.scrollWidth <= body.clientWidth)).toBe(true);
    for (const format of ['svg', 'png', 'pflow']) {
      await frame.getByRole('combobox').selectOption(format);
      const downloaded = page.waitForEvent('download', { timeout: 5000 });
      await frame.getByRole('button', { name: 'Download' }).press('Enter');
      const download = await downloaded;
      expect(download.suggestedFilename()).toBe('diagram.' + format);
      expect(readFileSync(await download.path()).length).toBeGreaterThan(100);
    }
    await page.evaluate(() => document.querySelector('iframe')!.contentWindow!.postMessage({
      jsonrpc: '2.0', method: 'ui/notifications/tool-result',
      params: { structuredContent: { source: 'sequence\nA ->> B: Request' } },
    }, '*'));
    await expect(frame.locator('#canvas')).toContainText('Queue');
    await frame.getByRole('button', { name: 'Replace with new version' }).click();
    await expect(frame.locator('#canvas')).toContainText('Request');
    expect(errors).toEqual([]);
  });
}
