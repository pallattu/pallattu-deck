import { describe, expect, it } from 'vitest';
import {
  PallattuAvatar,
  PallattuAvatarElement,
  PallattuAvatarGroup,
  PallattuAvatarGroupElement,
  PallattuBadge,
  PallattuBadgeElement,
  PallattuCallout,
  PallattuCalloutElement,
  PallattuCard,
  PallattuCardElement,
  PallattuCardGrid,
  PallattuCardGridElement,
  PallattuDescriptionList,
  PallattuDescriptionListElement,
  PallattuDivider,
  PallattuDividerElement,
  PallattuEmptyState,
  PallattuEmptyStateElement,
  PallattuKbd,
  PallattuKbdElement,
  PallattuProgress,
  PallattuProgressElement,
  PallattuSkeleton,
  PallattuSkeletonElement,
  PallattuStatStrip,
  PallattuStatStripElement,
  registerPallattuAvatarElement,
  registerPallattuAvatarGroupElement,
  registerPallattuBadgeElement,
  registerPallattuCalloutElement,
  registerPallattuCardElement,
  registerPallattuCardGridElement,
  registerPallattuDescriptionListElement,
  registerPallattuDividerElement,
  registerPallattuEmptyStateElement,
  registerPallattuKbdElement,
  registerPallattuProgressElement,
  registerPallattuSkeletonElement,
  registerPallattuStatStripElement,
  renderActionHtml,
  renderAvatarGroupHtml,
  renderAvatarHtml,
  renderBadgeHtml,
  renderBannerHtml,
  renderCalloutHtml,
  renderCardGridHtml,
  renderCardHtml,
  renderCodeSnippetHtml,
  renderDescriptionListHtml,
  renderDividerHtml,
  renderEmptyStateHtml,
  renderKbdHtml,
  renderProgressHtml,
  renderSkeletonHtml,
  renderStatStripHtml,
  renderSwitchHtml,
  validateActionSpec,
  validateAvatarGroupSpec,
  validateAvatarSpec,
  validateBadgeSpec,
  validateBannerSpec,
  validateCalloutSpec,
  validateCardGridSpec,
  validateCardSpec,
  validateCodeSnippetSpec,
  validateDescriptionListSpec,
  validateDividerSpec,
  validateEmptyStateSpec,
  validateKbdSpec,
  validateProgressSpec,
  validateSkeletonSpec,
  validateStatStripSpec,
  validateSwitchSpec,
} from '../src/primitives.js';

describe('@pallattu/ui SSR primitives and validators', () => {
  it('validates primitive specs and reports actionable issues', () => {
    expect(validateActionSpec({ label: 'Open', href: '/items/1' }).valid).toBe(true);
    const badAction = validateActionSpec({ label: '', href: 'javascript:alert(1)' });
    expect(badAction.valid).toBe(false);
    expect(badAction.issues.map((i) => i.code)).toEqual(['REQUIRED_STRING', 'UNSAFE_URL']);

    expect(validateBadgeSpec({ label: 'Approved', tone: 'success', icon: 'check' }).valid).toBe(true);
    expect(validateBadgeSpec({ label: '  ', tone: 'unknown' as never }).valid).toBe(false);

    expect(validateCalloutSpec({ body: 'Saved changes.', tone: 'success' }).valid).toBe(true);
    expect(validateCalloutSpec({ body: '' }).valid).toBe(false);

    expect(
      validateStatStripSpec({
        items: [{ label: 'Open Requests', value: '18', delta: '+4', deltaDirection: 'up', tone: 'accent' }],
        columns: 3,
      }).valid,
    ).toBe(true);
    expect(validateStatStripSpec({ items: [], columns: 0 }).valid).toBe(false);

    expect(validateEmptyStateSpec({ title: 'No records', icon: 'inbox' }).valid).toBe(true);
    expect(validateEmptyStateSpec({ title: '' }).valid).toBe(false);

    expect(validateCardSpec({ title: 'Asset #42', href: '/assets/42' }).valid).toBe(true);
    expect(validateCardGridSpec({ cards: [{ title: 'Asset #42' }], minColumnWidth: 240 }).valid).toBe(true);
    expect(validateCardGridSpec({ cards: [{ title: 'A' }], minColumnWidth: 40 }).valid).toBe(false);
  });

  it('renders progressive-enhancement actions cleanly for link, formAction, and button', () => {
    const linkHtml = renderActionHtml({ label: 'Details', href: '/records/9', variant: 'primary' });
    expect(linkHtml).toContain('<a class="pui-btn pui-btn--primary" href="/records/9">Details</a>');

    const formHtml = renderActionHtml({
      label: 'Approve',
      formAction: '/records/9/approve',
      formMethod: 'post',
      variant: 'primary',
    });
    expect(formHtml).toContain('<form class="pui-inline-form" method="post" action="/records/9/approve">');
    expect(formHtml).toContain('<button type="submit" class="pui-btn pui-btn--primary">Approve</button>');

    // Unsafe href is stripped and falls back to inert button
    const unsafeHtml = renderActionHtml({ label: '<Click>', href: 'javascript:alert(1)', disabled: true });
    expect(unsafeHtml).toContain('<button');
    expect(unsafeHtml).not.toContain('javascript:');
    expect(unsafeHtml).toContain('&lt;Click&gt;');
    expect(unsafeHtml).toContain('aria-disabled="true"');
  });

  it('renders semantic badges and accessible callouts with non-color icons and ARIA roles', () => {
    const badge = renderBadgeHtml({
      label: 'Escalated',
      tone: 'warning',
      variant: 'outline',
      dot: true,
      icon: 'warning',
      size: 'sm',
    });
    expect(badge).toContain('pui-badge pui-badge--outline pui-tone-warning pui-badge--sm');
    expect(badge).toContain('pui-badge-dot');
    expect(badge).toContain('<svg class="pui-icon"');
    expect(badge).toContain('aria-hidden="true"');

    const dangerCallout = renderCalloutHtml({
      title: 'Sync failed',
      body: 'Check network settings and <retry>.',
      tone: 'danger',
      theme: 'dark',
      dir: 'rtl',
      action: { label: 'Retry', formAction: '/sync/retry' },
    });
    expect(dangerCallout).toContain('role="alert"');
    expect(dangerCallout).toContain('data-theme="dark"');
    expect(dangerCallout).toContain('dir="rtl"');
    expect(dangerCallout).toContain('&lt;retry&gt;');
    expect(dangerCallout).toContain('action="/sync/retry"');

    const statusCallout = renderCalloutHtml({ body: 'Updated.', tone: 'success' });
    expect(statusCallout).toContain('role="status"');
  });

  it('renders stat strips with screen-reader trend cues and escapes XSS payloads', () => {
    const html = renderStatStripHtml({
      ariaLabel: 'Operations metrics',
      columns: 3,
      items: [
        {
          label: 'Active Orders',
          value: '142',
          delta: '+12%',
          deltaDirection: 'up',
          tone: 'success',
          href: '/orders?status=active',
        },
        {
          label: '<script>x</script>',
          value: '0',
          href: 'javascript:alert(1)',
        },
      ],
    });

    expect(html).toContain('aria-label="Operations metrics"');
    expect(html).toContain('--pui-cols: 3;');
    expect(html).toContain('<a class="pui-stat-card pui-stat-card--link" href="/orders?status=active">');
    expect(html).toContain('<span class="pui-sr-only">Up: </span>');
    expect(html).toContain('&lt;script&gt;x&lt;/script&gt;');
    expect(html).not.toContain('javascript:alert(1)');
  });

  it('renders cards, card grids, and empty-state fallbacks', () => {
    const singleCard = renderCardHtml({
      id: 'card-1',
      title: 'Laptop #104',
      subtitle: 'Field Engineering',
      href: '/inventory/104',
      tone: 'accent',
      badge: { label: 'Checked Out', tone: 'info', icon: 'clock' },
      meta: [
        { label: 'Assignee', value: 'Ada Lovelace' },
        { label: 'Condition', value: 'Good', tone: 'success' },
      ],
      actions: [{ label: 'Return', formAction: '/inventory/104/return' }],
    });
    expect(singleCard).toContain('id="card-1"');
    expect(singleCard).toContain('<a class="pui-card-link" href="/inventory/104">Laptop #104</a>');
    expect(singleCard).toContain('<dl class="pui-card-meta">');
    expect(singleCard).toContain('action="/inventory/104/return"');

    const emptyGrid = renderCardGridHtml({
      cards: [],
      theme: 'dark',
      emptyState: {
        title: 'No equipment found',
        description: 'Clear active filters or add a new item.',
        icon: 'search',
        primaryAction: { label: 'Reset filters', href: '/inventory' },
      },
    });
    expect(emptyGrid).toContain('pui-empty-state');
    expect(emptyGrid).toContain('data-theme="dark"');
    expect(emptyGrid).toContain('No equipment found');
    expect(emptyGrid).toContain('href="/inventory"');

    const populatedGrid = renderCardGridHtml({
      cards: [{ title: 'Item A' }, { title: 'Item B' }],
      minColumnWidth: 280,
      columns: 2,
    });
    expect(populatedGrid).toContain('pui-card-grid');
    expect(populatedGrid).toContain('--pui-cols: 2; --pui-min-col: 280px;');

    const standaloneEmpty = renderEmptyStateHtml({
      title: 'Nothing here yet',
      secondaryAction: { label: 'Docs', href: 'https://deck.pallattu.dev' },
    });
    expect(standaloneEmpty).toContain('Nothing here yet');
    expect(standaloneEmpty).toContain('href="https://deck.pallattu.dev"');
  });

  it('validates and renders skeleton, progress, avatar, switch, description list, and code snippet primitives', () => {
    expect(validateSkeletonSpec({ variant: 'chart' }).valid).toBe(true);
    expect(validateSkeletonSpec({ variant: 'table-row', columns: 0 }).valid).toBe(false);
    expect(renderSkeletonHtml({ variant: 'table-row', rows: 2, columns: 3 })).toContain('--pui-skel-cols:3');
    expect(renderSkeletonHtml({ variant: 'card', lines: 2 })).toContain('aria-busy="true"');

    expect(validateProgressSpec({ value: 64, max: 100 }).valid).toBe(true);
    expect(validateProgressSpec({ value: -1 }).valid).toBe(false);
    const linear = renderProgressHtml({ label: 'Import', value: 42, max: 100, tone: 'accent' });
    expect(linear).toContain('role="progressbar"');
    expect(linear).toContain('aria-valuenow="42"');
    expect(linear).toContain('width:42%;');
    const ring = renderProgressHtml({ variant: 'circular', value: 75, max: 100, label: 'Quota' });
    expect(ring).toContain('pui-progress--circular');
    expect(ring).toContain('stroke-dasharray');

    expect(validateAvatarSpec({ name: 'Ada Lovelace', src: '/ada.png' }).valid).toBe(true);
    expect(validateAvatarSpec({ name: 'Ada', src: 'javascript:bad()' }).valid).toBe(false);
    expect(renderAvatarHtml({ name: 'Grace Hopper', status: 'online' })).toContain('>GH<');
    expect(validateAvatarGroupSpec({ avatars: [{ name: 'A B' }, { name: 'C D' }], max: 1 }).valid).toBe(true);
    const groupHtml = renderAvatarGroupHtml({
      avatars: [{ name: 'Alice' }, { name: 'Bob' }, { name: 'Carol' }],
      max: 2,
    });
    expect(groupHtml).toContain('+1');

    expect(validateSwitchSpec({ label: 'Auto sync', checked: true }).valid).toBe(true);
    expect(validateSwitchSpec({ label: '' }).valid).toBe(false);
    const swHtml = renderSwitchHtml({ label: 'Dark Canvas', description: 'Follow system', checked: true });
    expect(swHtml).toContain('type="checkbox"');
    expect(swHtml).toContain('role="switch"');
    expect(swHtml).toContain('switch');
    expect(swHtml).toContain('checked');

    expect(validateDescriptionListSpec({ items: [{ term: 'Owner', description: 'Platform' }], columns: 2 }).valid).toBe(true);
    const dlHtml = renderDescriptionListHtml({
      columns: 2,
      striped: true,
      items: [{ term: 'Dataset ID', description: 'ds_orders_2026', mono: true }],
    });
    expect(dlHtml).toContain('<dl');
    expect(dlHtml).toContain('pui-dl-desc--mono');

    expect(validateCodeSnippetSpec({ code: 'npm i @pallattu/ui' }).valid).toBe(true);
    const snippetHtml = renderCodeSnippetHtml({ code: 'npm i @pallattu/ui && <bad>', label: 'Install' });
    expect(snippetHtml).toContain('&lt;bad&gt;');
    expect(snippetHtml).toContain('data-pui-copy="true"');
  });

  it('validates and renders kbd, divider, and banner primitives', () => {
    expect(validateKbdSpec({ keys: ['Cmd', 'K'] }).valid).toBe(true);
    expect(validateKbdSpec({ keys: [] }).valid).toBe(false);
    const kbdHtml = renderKbdHtml({ keys: ['Cmd', 'Shift', '<P>'], size: 'sm' });
    expect(kbdHtml).toContain('<kbd class="pui-kbd">Cmd</kbd>');
    expect(kbdHtml).toContain('&lt;P&gt;');

    expect(validateDividerSpec({ label: 'OR', align: 'center' }).valid).toBe(true);
    expect(validateDividerSpec({ orientation: 'diagonal' as never }).valid).toBe(false);
    expect(renderDividerHtml({ label: 'Details' })).toContain('role="separator"');
    expect(renderDividerHtml({ orientation: 'vertical' })).toContain('aria-orientation="vertical"');

    expect(validateBannerSpec({ message: 'Scheduled maintenance at 02:00 UTC.', tone: 'warning' }).valid).toBe(true);
    expect(validateBannerSpec({ message: 'Notice', action: { label: 'Open', href: 'javascript:bad()' } }).valid).toBe(false);
    const bannerHtml = renderBannerHtml({
      title: 'Release v1.9',
      message: 'New components ready.',
      tone: 'info',
      dismissible: true,
      sticky: true,
    });
    expect(bannerHtml).toContain('role="status"');
    expect(bannerHtml).toContain('data-pui-banner-dismiss="true"');
    expect(bannerHtml).toContain('pui-banner--sticky');
  });

  it('exports controllers, SSR-safe custom element classes, and registration helpers for all 13 display primitives', () => {
    const mockHost = () =>
      ({
        innerHTML: '',
        getRootNode: () => ({}),
      }) as unknown as HTMLElement;

    const registrars = [
      registerPallattuBadgeElement,
      registerPallattuCalloutElement,
      registerPallattuStatStripElement,
      registerPallattuCardElement,
      registerPallattuCardGridElement,
      registerPallattuEmptyStateElement,
      registerPallattuSkeletonElement,
      registerPallattuProgressElement,
      registerPallattuAvatarElement,
      registerPallattuAvatarGroupElement,
      registerPallattuDescriptionListElement,
      registerPallattuKbdElement,
      registerPallattuDividerElement,
    ];
    for (const register of registrars) {
      expect(() => register()).not.toThrow();
    }

    expect(PallattuBadgeElement.observedAttributes).toContain('label');
    expect(PallattuCalloutElement.observedAttributes).toContain('body');
    expect(PallattuStatStripElement.observedAttributes).toContain('columns');
    expect(PallattuCardElement.observedAttributes).toContain('title');
    expect(PallattuCardGridElement.observedAttributes).toContain('columns');
    expect(PallattuEmptyStateElement.observedAttributes).toContain('title');
    expect(PallattuSkeletonElement.observedAttributes).toContain('variant');
    expect(PallattuProgressElement.observedAttributes).toContain('value');
    expect(PallattuAvatarElement.observedAttributes).toContain('name');
    expect(PallattuAvatarGroupElement.observedAttributes).toContain('max');
    expect(PallattuDescriptionListElement.observedAttributes).toContain('columns');
    expect(PallattuKbdElement.observedAttributes).toContain('keys');
    expect(PallattuDividerElement.observedAttributes).toContain('orientation');

    const badgeHost = mockHost();
    const badge = new PallattuBadge(badgeHost, { label: 'Live', tone: 'success' });
    expect(badgeHost.innerHTML).toContain('Live');
    badge.update({ label: 'Paused', tone: 'warning' });
    expect(badgeHost.innerHTML).toContain('Paused');
    badge.destroy();
    expect(badgeHost.innerHTML).toBe('');

    const hosts = [
      [new PallattuCallout(mockHost(), { title: 'Note', body: 'Saved' }), 'Saved'],
      [new PallattuStatStrip(mockHost(), { items: [{ label: 'Revenue', value: '$10' }] }), 'Revenue'],
      [new PallattuCard(mockHost(), { title: 'Card Title' }), 'Card Title'],
      [new PallattuCardGrid(mockHost(), { cards: [{ title: 'Grid Card' }] }), 'Grid Card'],
      [new PallattuEmptyState(mockHost(), { title: 'No data' }), 'No data'],
      [new PallattuSkeleton(mockHost(), { variant: 'text', lines: 2 }), 'pui-skeleton'],
      [new PallattuProgress(mockHost(), { label: 'Sync', value: 45, max: 100 }), 'Sync'],
      [new PallattuAvatar(mockHost(), { name: 'Ada Lovelace' }), '>AL<'],
      [new PallattuAvatarGroup(mockHost(), { avatars: [{ name: 'A' }, { name: 'B' }], max: 1 }), '+1'],
      [new PallattuDescriptionList(mockHost(), { items: [{ term: 'Env', description: 'prod' }] }), 'prod'],
      [new PallattuKbd(mockHost(), { keys: ['Cmd', 'K'] }), '<kbd'],
      [new PallattuDivider(mockHost(), { label: 'OR' }), 'role="separator"'],
    ] as const;

    for (const [ctrl, expected] of hosts) {
      expect((ctrl as unknown as { container: { innerHTML: string } }).container.innerHTML).toContain(expected);
      ctrl.destroy();
    }
  });
});
