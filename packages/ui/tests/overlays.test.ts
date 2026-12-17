import { describe, expect, it } from 'vitest';
import {
  registerPallattuDialogElement,
  renderDialogHtml,
  validateDialogSpec,
} from '../src/dialog.js';
import {
  registerPallattuMenuElement,
  renderMenuHtml,
  validateMenuSpec,
} from '../src/menu.js';
import {
  registerPallattuToastElement,
  renderToastItemHtml,
  renderToastRegionHtml,
  validateToastSpec,
} from '../src/toast.js';

describe('@pallattu/ui dialog, menu, and toast (SSR + validation)', () => {
  it('validates and renders native <dialog> without redundant role="dialog" or aria-modal', () => {
    expect(
      validateDialogSpec({
        title: 'Confirm Archive',
        body: 'Archive this record?',
        variant: 'drawer-end',
        closedBy: 'any',
        primaryAction: { label: 'Archive', returnValue: 'archive' },
      }).valid,
    ).toBe(true);

    const bad = validateDialogSpec({
      title: '',
      body: 'x',
      primaryAction: { label: 'Go', href: 'javascript:alert(1)' },
    });
    expect(bad.valid).toBe(false);
    expect(bad.issues.map((i) => i.code)).toEqual(['REQUIRED_STRING', 'UNSAFE_URL']);

    const html = renderDialogHtml({
      id: 'confirm-modal',
      title: 'Archive <Item>',
      body: 'Are you sure?',
      variant: 'modal',
      closedBy: 'any',
      triggerLabel: 'Open Archive',
      secondaryAction: { label: 'Cancel', returnValue: 'cancel', autofocus: true },
      primaryAction: { label: 'Confirm', returnValue: 'confirm', variant: 'danger' },
    });

    expect(html).toContain('command="show-modal" commandfor="confirm-modal"');
    expect(html).toContain('<dialog id="confirm-modal"');
    expect(html).toContain('aria-labelledby="confirm-modal-title"');
    expect(html).toContain('closedby="any"');
    expect(html).toContain('<h1 id="confirm-modal-title" class="pui-dialog-title">Archive &lt;Item&gt;</h1>');
    expect(html).toContain('<form method="dialog" class="pui-dialog-footer">');
    expect(html).toContain('autofocus');
    expect(html).not.toContain('role="dialog"');
    expect(html).not.toContain('aria-modal');
  });

  it('validates and renders popover action menus with commandfor and focusgroup', () => {
    expect(
      validateMenuSpec({
        triggerLabel: 'Actions',
        items: [
          { id: 'dup', label: 'Duplicate' },
          { id: 'sep1', kind: 'separator' },
          { id: 'docs', kind: 'link', label: 'Open Docs', href: '/docs' },
          { id: 'pin', kind: 'checkbox', label: 'Pinned', checked: true },
        ],
      }).valid,
    ).toBe(true);

    const bad = validateMenuSpec({
      triggerLabel: 'Actions',
      items: [
        { id: 'x', kind: 'link', label: 'Bad', href: 'javascript:alert(1)' },
        { id: 'x', label: 'Dup' },
      ],
    });
    expect(bad.valid).toBe(false);
    expect(bad.issues.map((i) => i.code)).toContain('DUPLICATE_ID');
    expect(bad.issues.map((i) => i.code)).toContain('UNSAFE_URL');

    const html = renderMenuHtml({
      id: 'row-menu',
      triggerLabel: 'Row Actions',
      items: [
        { id: 'edit', label: 'Edit <Row>', shortcut: 'E' },
        { id: 'sep', kind: 'separator' },
        { id: 'notify', kind: 'checkbox', label: 'Notify Team', checked: true },
        { id: 'sort-asc', kind: 'radio', label: 'Ascending', group: 'dir', checked: true },
        { id: 'open', kind: 'link', label: 'Details', href: '/rows/1' },
      ],
    });

    expect(html).toContain('commandfor="row-menu-popover" command="toggle-popover"');
    expect(html).not.toContain('popovertarget');
    expect(html).toContain('popover="auto"');
    expect(html).toContain('focusgroup="menu nomemory"');
    expect(html).toContain('<hr class="pui-menu-sep" aria-hidden="true">');
    expect(html).toContain('role="menuitemcheckbox" aria-checked="true"');
    expect(html).toContain('role="menuitemradio" aria-checked="true"');
    expect(html).toContain('Edit &lt;Row&gt;');
    expect(html).toContain('<a class="pui-menu-item" href="/rows/1"');
  });

  it('validates and renders manual-popover toast regions and escaped toast cards', () => {
    expect(validateToastSpec({ message: 'Saved record', tone: 'success' }).valid).toBe(true);
    expect(validateToastSpec({ message: '' }).valid).toBe(false);

    const regionHtml = renderToastRegionHtml({
      id: 'app-toasts',
      position: 'top-end',
      initialToasts: [
        {
          id: 't1',
          title: 'Saved <Draft>',
          message: 'Changes persisted.',
          tone: 'success',
          action: { label: 'Undo' },
        },
      ],
    });
    expect(regionHtml).toContain('role="region"');
    expect(regionHtml).toContain('aria-label="Notifications"');
    expect(regionHtml).toContain('popover="manual"');
    expect(regionHtml).toContain('pui-toast-region--top-end');
    expect(regionHtml).toContain('Saved &lt;Draft&gt;');
    expect(regionHtml).toContain('data-pui-toast-action="t1"');

    const itemHtml = renderToastItemHtml({
      id: 't2',
      message: 'Failed',
      tone: 'danger',
      action: { label: 'Help', href: 'https://deck.pallattu.dev' },
    });
    expect(itemHtml).toContain('pui-tone-danger');
    expect(itemHtml).toContain('href="https://deck.pallattu.dev"');
  });

  it('keeps UI3 Custom Element registrations SSR-safe in Node', () => {
    expect(() => registerPallattuDialogElement()).not.toThrow();
    expect(() => registerPallattuMenuElement()).not.toThrow();
    expect(() => registerPallattuToastElement()).not.toThrow();
  });
});
