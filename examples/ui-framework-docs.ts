export type UiFrameworkTarget =
  | 'typescript'
  | 'react'
  | 'vue'
  | 'angular'
  | 'svelte'
  | 'web-component';

export interface UiFrameworkTargetMeta {
  id: UiFrameworkTarget;
  label: string;
  installCmd: string;
  setupDocId: string | null;
}

export const UI_FRAMEWORK_TARGETS: ReadonlyArray<UiFrameworkTargetMeta> = [
  {
    id: 'typescript',
    label: 'TypeScript',
    installCmd: 'npm i @pallattu/ui',
    setupDocId: null,
  },
  {
    id: 'react',
    label: 'React',
    installCmd: 'npm i @pallattu/react @pallattu/ui',
    setupDocId: 'ui-react',
  },
  {
    id: 'vue',
    label: 'Vue',
    installCmd: 'npm i @pallattu/vue @pallattu/ui',
    setupDocId: 'ui-vue',
  },
  {
    id: 'angular',
    label: 'Angular',
    installCmd: 'npm i @pallattu/angular @pallattu/ui',
    setupDocId: 'ui-angular',
  },
  {
    id: 'svelte',
    label: 'Svelte',
    installCmd: 'npm i @pallattu/svelte @pallattu/ui',
    setupDocId: 'ui-svelte',
  },
  {
    id: 'web-component',
    label: 'Web Component',
    installCmd: 'npm i @pallattu/ui',
    setupDocId: 'ui-web-component',
  },
];

export interface UiControllerFrameworkMeta {
  kind: 'controller';
  subpath: string;
  controller: string;
  optionsType: string;
  reactView: string;
  vueView: string;
  angularComponent: string;
  angularSelector: string;
  svelteAction: string;
  wcTag: string;
  wcRegister: string;
  sampleOptions: string;
  companionNote?: string;
}

export interface UiSsrFrameworkMeta {
  kind: 'ssr';
  subpath: string;
  rendererFn: string;
  specType: string;
  sampleSpec: string;
  companionNote?: string;
}

export type UiComponentFrameworkMeta = UiControllerFrameworkMeta | UiSsrFrameworkMeta;

export const UI_COMPONENT_FRAMEWORK_META: Record<string, UiComponentFrameworkMeta> = {
  'standalone-ui-tokens': {
    kind: 'ssr',
    subpath: '@pallattu/ui/tokens',
    rendererFn: 'createThemeCss',
    specType: 'UiHostPaletteInput',
    sampleSpec: `{
  accent: '#4338ca',
  accentSurface: '#eef2ff',
  accentText: '#3730a3',
  radius: 12,
}`,
  },
  'standalone-ui-stat-strip': {
    kind: 'controller',
    subpath: '@pallattu/ui/primitives',
    controller: 'PallattuStatStrip',
    optionsType: 'PallattuStatStripOptions',
    reactView: 'PallattuStatStripView',
    vueView: 'PallattuStatStripView',
    angularComponent: 'PallattuStatStripComponent',
    angularSelector: 'pallattu-stat-strip-view',
    svelteAction: 'pallattuStatStrip',
    wcTag: 'pallattu-stat-strip',
    wcRegister: 'registerPallattuStatStripElement',
    sampleOptions: `{
  items: [
    { label: 'Available Units', value: '48', delta: '+6', deltaDirection: 'up', tone: 'success' },
    { label: 'Maintenance Due', value: '3', tone: 'warning' },
  ],
}`,
  },
  'standalone-ui-badge': {
    kind: 'controller',
    subpath: '@pallattu/ui/primitives',
    controller: 'PallattuBadge',
    optionsType: 'PallattuBadgeOptions',
    reactView: 'PallattuBadgeView',
    vueView: 'PallattuBadgeView',
    angularComponent: 'PallattuBadgeComponent',
    angularSelector: 'pallattu-badge-view',
    svelteAction: 'pallattuBadge',
    wcTag: 'pallattu-badge',
    wcRegister: 'registerPallattuBadgeElement',
    sampleOptions: `{
  label: 'Approved',
  tone: 'success',
  icon: 'check',
}`,
  },
  'standalone-ui-callout': {
    kind: 'controller',
    subpath: '@pallattu/ui/primitives',
    controller: 'PallattuCallout',
    optionsType: 'PallattuCalloutOptions',
    reactView: 'PallattuCalloutView',
    vueView: 'PallattuCalloutView',
    angularComponent: 'PallattuCalloutComponent',
    angularSelector: 'pallattu-callout-view',
    svelteAction: 'pallattuCallout',
    wcTag: 'pallattu-callout',
    wcRegister: 'registerPallattuCalloutElement',
    sampleOptions: `{
  title: 'Synced',
  body: 'All field devices are online and reporting.',
  tone: 'info',
}`,
  },
  'standalone-ui-card-grid': {
    kind: 'controller',
    subpath: '@pallattu/ui/primitives',
    controller: 'PallattuCardGrid',
    optionsType: 'PallattuCardGridOptions',
    reactView: 'PallattuCardGridView',
    vueView: 'PallattuCardGridView',
    angularComponent: 'PallattuCardGridComponent',
    angularSelector: 'pallattu-card-grid-view',
    svelteAction: 'pallattuCardGrid',
    wcTag: 'pallattu-card-grid',
    wcRegister: 'registerPallattuCardGridElement',
    companionNote: 'Single cards also have standalone PallattuCard / PallattuCardView / <pallattu-card> wrappers in the same package.',
    sampleOptions: `{
  columns: 2,
  cards: [
    {
      id: 'asset-104',
      title: 'Thermal Camera #104',
      badge: { label: 'Ready', tone: 'success', icon: 'check' },
      actions: [{ label: 'Assign', variant: 'primary', dataAction: 'assign-104' }],
    },
  ],
}`,
  },
  'standalone-ui-empty-state': {
    kind: 'controller',
    subpath: '@pallattu/ui/primitives',
    controller: 'PallattuEmptyState',
    optionsType: 'PallattuEmptyStateOptions',
    reactView: 'PallattuEmptyStateView',
    vueView: 'PallattuEmptyStateView',
    angularComponent: 'PallattuEmptyStateComponent',
    angularSelector: 'pallattu-empty-state-view',
    svelteAction: 'pallattuEmptyState',
    wcTag: 'pallattu-empty-state',
    wcRegister: 'registerPallattuEmptyStateElement',
    sampleOptions: `{
  title: 'No archived alerts',
  description: 'Resolved alerts appear here once closed.',
  icon: 'inbox',
  primaryAction: { label: 'Create Checklist', variant: 'primary', dataAction: 'create' },
}`,
  },
  'standalone-ui-skeleton': {
    kind: 'controller',
    subpath: '@pallattu/ui/primitives',
    controller: 'PallattuSkeleton',
    optionsType: 'PallattuSkeletonOptions',
    reactView: 'PallattuSkeletonView',
    vueView: 'PallattuSkeletonView',
    angularComponent: 'PallattuSkeletonComponent',
    angularSelector: 'pallattu-skeleton-view',
    svelteAction: 'pallattuSkeleton',
    wcTag: 'pallattu-skeleton',
    wcRegister: 'registerPallattuSkeletonElement',
    sampleOptions: `{
  variant: 'card',
  ariaLabel: 'Loading asset card',
}`,
  },
  'standalone-ui-progress': {
    kind: 'controller',
    subpath: '@pallattu/ui/primitives',
    controller: 'PallattuProgress',
    optionsType: 'PallattuProgressOptions',
    reactView: 'PallattuProgressView',
    vueView: 'PallattuProgressView',
    angularComponent: 'PallattuProgressComponent',
    angularSelector: 'pallattu-progress-view',
    svelteAction: 'pallattuProgress',
    wcTag: 'pallattu-progress',
    wcRegister: 'registerPallattuProgressElement',
    sampleOptions: `{
  label: 'Asset calibration',
  value: 74,
  max: 100,
  tone: 'success',
  showValue: true,
}`,
  },
  'standalone-ui-avatar': {
    kind: 'controller',
    subpath: '@pallattu/ui/primitives',
    controller: 'PallattuAvatar',
    optionsType: 'PallattuAvatarOptions',
    reactView: 'PallattuAvatarView',
    vueView: 'PallattuAvatarView',
    angularComponent: 'PallattuAvatarComponent',
    angularSelector: 'pallattu-avatar-view',
    svelteAction: 'pallattuAvatar',
    wcTag: 'pallattu-avatar',
    wcRegister: 'registerPallattuAvatarElement',
    companionNote: 'Stacked teams are exposed via PallattuAvatarGroup / PallattuAvatarGroupView / <pallattu-avatar-group>.',
    sampleOptions: `{
  name: 'Nadia Patel',
  size: 'md',
  status: 'online',
  tone: 'accent',
}`,
  },
  'standalone-ui-switch': {
    kind: 'controller',
    subpath: '@pallattu/ui/primitives',
    controller: 'PallattuSwitch',
    optionsType: 'PallattuSwitchOptions',
    reactView: 'PallattuSwitchView',
    vueView: 'PallattuSwitchView',
    angularComponent: 'PallattuSwitchComponent',
    angularSelector: 'pallattu-switch-view',
    svelteAction: 'pallattuSwitch',
    wcTag: 'pallattu-switch',
    wcRegister: 'registerPallattuSwitchElement',
    sampleOptions: `{
  label: 'Auto-assign calibrated sensors',
  description: 'Include idle units during nightly dispatch.',
  checked: true,
  onChange: ({ checked }) => console.log('Switch:', checked),
}`,
  },
  'standalone-ui-description-list': {
    kind: 'controller',
    subpath: '@pallattu/ui/primitives',
    controller: 'PallattuDescriptionList',
    optionsType: 'PallattuDescriptionListOptions',
    reactView: 'PallattuDescriptionListView',
    vueView: 'PallattuDescriptionListView',
    angularComponent: 'PallattuDescriptionListComponent',
    angularSelector: 'pallattu-description-list-view',
    svelteAction: 'pallattuDescriptionList',
    wcTag: 'pallattu-description-list',
    wcRegister: 'registerPallattuDescriptionListElement',
    sampleOptions: `{
  columns: 2,
  striped: true,
  items: [
    { term: 'Region', description: 'us-central-1' },
    { term: 'Health Status', description: 'Operational', tone: 'success' },
  ],
}`,
  },
  'standalone-ui-code-snippet': {
    kind: 'controller',
    subpath: '@pallattu/ui/primitives',
    controller: 'PallattuCodeSnippet',
    optionsType: 'PallattuCodeSnippetOptions',
    reactView: 'PallattuCodeSnippetView',
    vueView: 'PallattuCodeSnippetView',
    angularComponent: 'PallattuCodeSnippetComponent',
    angularSelector: 'pallattu-code-snippet-view',
    svelteAction: 'pallattuCodeSnippet',
    wcTag: 'pallattu-code-snippet',
    wcRegister: 'registerPallattuCodeSnippetElement',
    sampleOptions: `{
  label: 'Install standalone subpath',
  language: 'bash',
  code: 'npm i @pallattu/ui',
  onCopy: () => console.log('Copied snippet'),
}`,
  },
  'standalone-ui-banner': {
    kind: 'controller',
    subpath: '@pallattu/ui/primitives',
    controller: 'PallattuBanner',
    optionsType: 'PallattuBannerOptions',
    reactView: 'PallattuBannerView',
    vueView: 'PallattuBannerView',
    angularComponent: 'PallattuBannerComponent',
    angularSelector: 'pallattu-banner-view',
    svelteAction: 'pallattuBanner',
    wcTag: 'pallattu-banner',
    wcRegister: 'registerPallattuBannerElement',
    sampleOptions: `{
  title: 'Firmware 2.4 available',
  message: 'Review release notes before scheduling hub restarts.',
  tone: 'info',
  dismissible: true,
  action: { label: 'View Notes', href: '#changelog' },
}`,
  },
  'standalone-ui-kbd': {
    kind: 'controller',
    subpath: '@pallattu/ui/primitives',
    controller: 'PallattuKbd',
    optionsType: 'PallattuKbdOptions',
    reactView: 'PallattuKbdView',
    vueView: 'PallattuKbdView',
    angularComponent: 'PallattuKbdComponent',
    angularSelector: 'pallattu-kbd-view',
    svelteAction: 'pallattuKbd',
    wcTag: 'pallattu-kbd',
    wcRegister: 'registerPallattuKbdElement',
    sampleOptions: `{
  keys: ['Cmd', 'K'],
}`,
  },
  'standalone-ui-divider': {
    kind: 'controller',
    subpath: '@pallattu/ui/primitives',
    controller: 'PallattuDivider',
    optionsType: 'PallattuDividerOptions',
    reactView: 'PallattuDividerView',
    vueView: 'PallattuDividerView',
    angularComponent: 'PallattuDividerComponent',
    angularSelector: 'pallattu-divider-view',
    svelteAction: 'pallattuDivider',
    wcTag: 'pallattu-divider',
    wcRegister: 'registerPallattuDividerElement',
    sampleOptions: `{
  label: 'Section Break',
  align: 'center',
}`,
  },
  'standalone-ui-tabs': {
    kind: 'controller',
    subpath: '@pallattu/ui/tabs',
    controller: 'PallattuTabs',
    optionsType: 'PallattuTabsOptions',
    reactView: 'PallattuTabsView',
    vueView: 'PallattuTabsView',
    angularComponent: 'PallattuTabsComponent',
    angularSelector: 'pallattu-tabs-view',
    svelteAction: 'pallattuTabs',
    wcTag: 'pallattu-tabs',
    wcRegister: 'registerPallattuTabsElement',
    sampleOptions: `{
  ariaLabel: 'Device workspace views',
  items: [
    { id: 'overview', label: 'Overview', panelHtml: '<p>Active cluster telemetry.</p>' },
    { id: 'alerts', label: 'Alerts', panelHtml: '<p>Zero critical alerts.</p>' },
  ],
  onChange: (id) => console.log('Tab:', id),
}`,
  },
  'standalone-ui-accordion': {
    kind: 'controller',
    subpath: '@pallattu/ui/accordion',
    controller: 'PallattuAccordion',
    optionsType: 'PallattuAccordionOptions',
    reactView: 'PallattuAccordionView',
    vueView: 'PallattuAccordionView',
    angularComponent: 'PallattuAccordionComponent',
    angularSelector: 'pallattu-accordion-view',
    svelteAction: 'pallattuAccordion',
    wcTag: 'pallattu-accordion',
    wcRegister: 'registerPallattuAccordionElement',
    sampleOptions: `{
  exclusive: false,
  items: [
    { id: 'shipping', summary: 'Shipping schedule', contentHtml: '<p>Dispatched daily at 16:00 UTC.</p>', open: true },
    { id: 'warranty', summary: 'Calibration warranty', contentHtml: '<p>Covered for 24 months.</p>' },
  ],
}`,
  },
  'standalone-ui-stepper': {
    kind: 'controller',
    subpath: '@pallattu/ui/stepper',
    controller: 'PallattuStepper',
    optionsType: 'PallattuStepperOptions',
    reactView: 'PallattuStepperView',
    vueView: 'PallattuStepperView',
    angularComponent: 'PallattuStepperComponent',
    angularSelector: 'pallattu-stepper-view',
    svelteAction: 'pallattuStepper',
    wcTag: 'pallattu-stepper',
    wcRegister: 'registerPallattuStepperElement',
    sampleOptions: `{
  activeId: 'review',
  steps: [
    { id: 'upload', label: 'Upload CSV', status: 'completed', clickable: true },
    { id: 'review', label: 'Review Mapping', status: 'current', clickable: true },
    { id: 'publish', label: 'Publish', status: 'upcoming' },
  ],
  onStepClick: (id) => console.log('Step:', id),
}`,
  },
  'standalone-ui-breadcrumbs': {
    kind: 'controller',
    subpath: '@pallattu/ui/navigation',
    controller: 'PallattuBreadcrumbs',
    optionsType: 'PallattuBreadcrumbsOptions',
    reactView: 'PallattuBreadcrumbsView',
    vueView: 'PallattuBreadcrumbsView',
    angularComponent: 'PallattuBreadcrumbsComponent',
    angularSelector: 'pallattu-breadcrumbs-view',
    svelteAction: 'pallattuBreadcrumbs',
    wcTag: 'pallattu-breadcrumbs',
    wcRegister: 'registerPallattuBreadcrumbsElement',
    sampleOptions: `{
  ariaLabel: 'Inventory path',
  maxItems: 3,
  items: [
    { id: 'org', label: 'Pallattu Ops', href: '#org' },
    { id: 'region', label: 'North Hub', href: '#north' },
    { id: 'cam', label: 'Thermal Camera #104', current: true },
  ],
}`,
  },
  'standalone-ui-pagination': {
    kind: 'controller',
    subpath: '@pallattu/ui/navigation',
    controller: 'PallattuPagination',
    optionsType: 'PallattuPaginationOptions',
    reactView: 'PallattuPaginationView',
    vueView: 'PallattuPaginationView',
    angularComponent: 'PallattuPaginationComponent',
    angularSelector: 'pallattu-pagination-view',
    svelteAction: 'pallattuPagination',
    wcTag: 'pallattu-pagination',
    wcRegister: 'registerPallattuPaginationElement',
    sampleOptions: `{
  page: 2,
  totalPages: 12,
  pageSize: 25,
  pageSizeOptions: [25, 50, 100],
  onChange: ({ page }) => console.log('Page:', page),
}`,
  },
  'standalone-ui-app-shell': {
    kind: 'controller',
    subpath: '@pallattu/ui/app-shell',
    controller: 'PallattuAppShell',
    optionsType: 'PallattuAppShellOptions',
    reactView: 'PallattuAppShellView',
    vueView: 'PallattuAppShellView',
    angularComponent: 'PallattuAppShellComponent',
    angularSelector: 'pallattu-app-shell-view',
    svelteAction: 'pallattuAppShell',
    wcTag: 'pallattu-app-shell',
    wcRegister: 'registerPallattuAppShellElement',
    sampleOptions: `{
  brandTitle: 'Operations Hub',
  activeItemId: 'inventory',
  navGroups: [
    { id: 'core', label: 'Workspace', items: [{ id: 'inventory', label: 'Inventory' }, { id: 'alerts', label: 'Alerts', badge: '2' }] },
  ],
  onNavigate: (id) => console.log('Navigate:', id),
}`,
  },
  'standalone-ui-split-pane': {
    kind: 'controller',
    subpath: '@pallattu/ui/split-pane',
    controller: 'PallattuSplitPane',
    optionsType: 'PallattuSplitPaneOptions',
    reactView: 'PallattuSplitPaneView',
    vueView: 'PallattuSplitPaneView',
    angularComponent: 'PallattuSplitPaneComponent',
    angularSelector: 'pallattu-split-pane-view',
    svelteAction: 'pallattuSplitPane',
    wcTag: 'pallattu-split-pane',
    wcRegister: 'registerPallattuSplitPaneElement',
    sampleOptions: `{
  orientation: 'horizontal',
  initialRatio: 0.35,
  minRatio: 0.2,
  maxRatio: 0.75,
  primaryHtml: '<div style="padding:12px">Explorer Pane</div>',
  secondaryHtml: '<div style="padding:12px">Inspector Pane</div>',
  onResize: (ratio) => console.log('Split ratio:', ratio),
}`,
  },
  'standalone-ui-carousel': {
    kind: 'controller',
    subpath: '@pallattu/ui/carousel',
    controller: 'PallattuCarousel',
    optionsType: 'PallattuCarouselOptions',
    reactView: 'PallattuCarouselView',
    vueView: 'PallattuCarouselView',
    angularComponent: 'PallattuCarouselComponent',
    angularSelector: 'pallattu-carousel-view',
    svelteAction: 'pallattuCarousel',
    wcTag: 'pallattu-carousel',
    wcRegister: 'registerPallattuCarouselElement',
    sampleOptions: `{
  ariaLabel: 'Featured hardware',
  slides: [
    { id: 'cam', title: 'Thermal Camera #104', subtitle: 'North Hub', body: 'Calibrated and field ready.' },
    { id: 'gw', title: 'Gateway Sensor #209', subtitle: 'West Hub', body: 'Scheduled check next week.' },
  ],
  onSlideChange: ({ index, slide }) => console.log('Slide:', index, slide.id),
}`,
  },
  'standalone-ui-dialog': {
    kind: 'controller',
    subpath: '@pallattu/ui/dialog',
    controller: 'PallattuDialog',
    optionsType: 'PallattuDialogOptions',
    reactView: 'PallattuDialogView',
    vueView: 'PallattuDialogView',
    angularComponent: 'PallattuDialogComponent',
    angularSelector: 'pallattu-dialog-view',
    svelteAction: 'pallattuDialog',
    wcTag: 'pallattu-dialog',
    wcRegister: 'registerPallattuDialogElement',
    sampleOptions: `{
  triggerLabel: 'Open Confirmation',
  title: 'Archive dataset?',
  variant: 'modal',
  bodyHtml: '<p>Archived snapshots remain readable in history.</p>',
  confirmLabel: 'Archive',
  cancelLabel: 'Cancel',
  onConfirm: () => console.log('Confirmed'),
}`,
  },
  'standalone-ui-menu': {
    kind: 'controller',
    subpath: '@pallattu/ui/menu',
    controller: 'PallattuMenu',
    optionsType: 'PallattuMenuOptions',
    reactView: 'PallattuMenuView',
    vueView: 'PallattuMenuView',
    angularComponent: 'PallattuMenuComponent',
    angularSelector: 'pallattu-menu-view',
    svelteAction: 'pallattuMenu',
    wcTag: 'pallattu-menu',
    wcRegister: 'registerPallattuMenuElement',
    sampleOptions: `{
  triggerLabel: 'Row Actions',
  items: [
    { id: 'edit', label: 'Edit Item' },
    { id: 'pin', label: 'Pin to Top', kind: 'checkbox', checked: true },
    { id: 'sep', kind: 'separator' },
    { id: 'delete', label: 'Remove', danger: true },
  ],
  onSelect: (id) => console.log('Selected:', id),
}`,
  },
  'standalone-ui-context-menu': {
    kind: 'controller',
    subpath: '@pallattu/ui/context-menu',
    controller: 'PallattuContextMenu',
    optionsType: 'PallattuContextMenuOptions',
    reactView: 'PallattuContextMenuView',
    vueView: 'PallattuContextMenuView',
    angularComponent: 'PallattuContextMenuComponent',
    angularSelector: 'pallattu-context-menu-view',
    svelteAction: 'pallattuContextMenu',
    wcTag: 'pallattu-context-menu',
    wcRegister: 'registerPallattuContextMenuElement',
    sampleOptions: `{
  targetTitle: 'Sensor Report.csv',
  items: [
    { id: 'inspect', label: 'Inspect Schema' },
    { id: 'pin', label: 'Pin Widget', kind: 'checkbox', checked: true },
    { id: 'remove', label: 'Remove', danger: true },
  ],
  onSelect: (id) => console.log('Context action:', id),
}`,
  },
  'standalone-ui-popover': {
    kind: 'controller',
    subpath: '@pallattu/ui/popover',
    controller: 'PallattuPopover',
    optionsType: 'PallattuPopoverOptions',
    reactView: 'PallattuPopoverView',
    vueView: 'PallattuPopoverView',
    angularComponent: 'PallattuPopoverComponent',
    angularSelector: 'pallattu-popover-view',
    svelteAction: 'pallattuPopover',
    wcTag: 'pallattu-popover',
    wcRegister: 'registerPallattuPopoverElement',
    sampleOptions: `{
  triggerLabel: 'Share Options',
  title: 'Export Link',
  body: 'Anyone in the workspace can view this snapshot.',
  placement: 'bottom-start',
}`,
  },
  'standalone-ui-tooltip': {
    kind: 'controller',
    subpath: '@pallattu/ui/popover',
    controller: 'PallattuTooltip',
    optionsType: 'PallattuTooltipOptions',
    reactView: 'PallattuTooltipView',
    vueView: 'PallattuTooltipView',
    angularComponent: 'PallattuTooltipComponent',
    angularSelector: 'pallattu-tooltip-view',
    svelteAction: 'pallattuTooltip',
    wcTag: 'pallattu-tooltip',
    wcRegister: 'registerPallattuTooltipElement',
    sampleOptions: `{
  triggerLabel: 'Threshold Info',
  content: 'Uses top-layer popover="hint" with keyboard focus trigger.',
  placement: 'top',
  toggletip: false,
}`,
  },
  'standalone-ui-toast': {
    kind: 'controller',
    subpath: '@pallattu/ui/toast',
    controller: 'PallattuToastRegion',
    optionsType: 'PallattuToastRegionOptions',
    reactView: 'PallattuToastView',
    vueView: 'PallattuToastView',
    angularComponent: 'PallattuToastComponent',
    angularSelector: 'pallattu-toast-view',
    svelteAction: 'pallattuToast',
    wcTag: 'pallattu-toast',
    wcRegister: 'registerPallattuToastElement',
    sampleOptions: `{
  position: 'bottom-right',
  ariaLabel: 'Notifications',
}`,
  },
  'standalone-ui-command': {
    kind: 'controller',
    subpath: '@pallattu/ui/command',
    controller: 'PallattuCommand',
    optionsType: 'PallattuCommandOptions',
    reactView: 'PallattuCommandView',
    vueView: 'PallattuCommandView',
    angularComponent: 'PallattuCommandComponent',
    angularSelector: 'pallattu-command-view',
    svelteAction: 'pallattuCommand',
    wcTag: 'pallattu-command',
    wcRegister: 'registerPallattuCommandElement',
    sampleOptions: `{
  triggerLabel: 'Search Commands...',
  placeholder: 'Type a command or jump to...',
  items: [
    { id: 'new-report', label: 'Create New Report', group: 'Actions', shortcut: 'N' },
    { id: 'export-pdf', label: 'Export PDF Snapshot', group: 'Export', shortcut: 'E' },
  ],
  onSelect: (item) => console.log('Executed:', item.id),
}`,
  },
  'standalone-ui-date-picker': {
    kind: 'controller',
    subpath: '@pallattu/ui/date-picker',
    controller: 'PallattuDatePicker',
    optionsType: 'PallattuDatePickerOptions',
    reactView: 'PallattuDatePickerView',
    vueView: 'PallattuDatePickerView',
    angularComponent: 'PallattuDatePickerComponent',
    angularSelector: 'pallattu-date-picker-view',
    svelteAction: 'pallattuDatePicker',
    wcTag: 'pallattu-date-picker',
    wcRegister: 'registerPallattuDatePickerElement',
    sampleOptions: `{
  mode: 'range',
  label: 'Reporting Period',
  startDate: '2026-04-01',
  endDate: '2026-04-14',
  onChange: ({ startDate, endDate }) => console.log('Range:', startDate, endDate),
}`,
  },
  'standalone-ui-combobox': {
    kind: 'controller',
    subpath: '@pallattu/ui/combobox',
    controller: 'PallattuCombobox',
    optionsType: 'PallattuComboboxOptions',
    reactView: 'PallattuComboboxView',
    vueView: 'PallattuComboboxView',
    angularComponent: 'PallattuComboboxComponent',
    angularSelector: 'pallattu-combobox-view',
    svelteAction: 'pallattuCombobox',
    wcTag: 'pallattu-combobox',
    wcRegister: 'registerPallattuComboboxElement',
    sampleOptions: `{
  label: 'Assign Regions',
  multiple: true,
  placeholder: 'Filter regions...',
  options: [
    { value: 'na-east', label: 'North America East' },
    { value: 'eu-west', label: 'Europe West' },
    { value: 'ap-south', label: 'Asia Pacific South' },
  ],
  onChange: (selected) => console.log('Selected:', selected),
}`,
  },
  'standalone-ui-segmented': {
    kind: 'controller',
    subpath: '@pallattu/ui/segmented',
    controller: 'PallattuSegmented',
    optionsType: 'PallattuSegmentedOptions',
    reactView: 'PallattuSegmentedView',
    vueView: 'PallattuSegmentedView',
    angularComponent: 'PallattuSegmentedComponent',
    angularSelector: 'pallattu-segmented-view',
    svelteAction: 'pallattuSegmented',
    wcTag: 'pallattu-segmented',
    wcRegister: 'registerPallattuSegmentedElement',
    sampleOptions: `{
  ariaLabel: 'Timeframe',
  value: '30d',
  options: [
    { id: '7d', label: '7 Days' },
    { id: '30d', label: '30 Days' },
    { id: '90d', label: '90 Days' },
  ],
  onChange: ({ value }) => console.log('Segment:', value),
}`,
  },
  'standalone-ui-chips': {
    kind: 'controller',
    subpath: '@pallattu/ui/segmented',
    controller: 'PallattuChipGroup',
    optionsType: 'PallattuChipGroupOptions',
    reactView: 'PallattuChipGroupView',
    vueView: 'PallattuChipGroupView',
    angularComponent: 'PallattuChipGroupComponent',
    angularSelector: 'pallattu-chip-group-view',
    svelteAction: 'pallattuChipGroup',
    wcTag: 'pallattu-chip-group',
    wcRegister: 'registerPallattuChipGroupElement',
    sampleOptions: `{
  ariaLabel: 'Fleet filters',
  selectable: true,
  showClearAll: true,
  items: [
    { id: 'north', label: 'North Hub', selected: true, removable: true },
    { id: 'online', label: 'Online', selected: false, removable: true },
  ],
  onChange: ({ selectedIds }) => console.log('Chips:', selectedIds),
}`,
  },
  'standalone-ui-slider': {
    kind: 'controller',
    subpath: '@pallattu/ui/slider',
    controller: 'PallattuSlider',
    optionsType: 'PallattuSliderOptions',
    reactView: 'PallattuSliderView',
    vueView: 'PallattuSliderView',
    angularComponent: 'PallattuSliderComponent',
    angularSelector: 'pallattu-slider-view',
    svelteAction: 'pallattuSlider',
    wcTag: 'pallattu-slider',
    wcRegister: 'registerPallattuSliderElement',
    sampleOptions: `{
  label: 'Budget Range ($K)',
  mode: 'range',
  min: 0,
  max: 100,
  valueStart: 20,
  valueEnd: 75,
  onChange: ({ valueStart, valueEnd }) => console.log('Range:', valueStart, valueEnd),
}`,
  },
  'standalone-ui-file-upload': {
    kind: 'controller',
    subpath: '@pallattu/ui/file-upload',
    controller: 'PallattuFileUpload',
    optionsType: 'PallattuFileUploadOptions',
    reactView: 'PallattuFileUploadView',
    vueView: 'PallattuFileUploadView',
    angularComponent: 'PallattuFileUploadComponent',
    angularSelector: 'pallattu-file-upload-view',
    svelteAction: 'pallattuFileUpload',
    wcTag: 'pallattu-file-upload',
    wcRegister: 'registerPallattuFileUploadElement',
    sampleOptions: `{
  label: 'Upload Sensor CSV',
  accept: ['.csv', '.tsv'],
  maxSizeBytes: 5 * 1024 * 1024,
  multiple: true,
  onFilesSelected: (files) => console.log('Queued:', files.length),
}`,
  },
  'standalone-ui-toolbar': {
    kind: 'controller',
    subpath: '@pallattu/ui/toolbar',
    controller: 'PallattuToolbar',
    optionsType: 'PallattuToolbarOptions',
    reactView: 'PallattuToolbarView',
    vueView: 'PallattuToolbarView',
    angularComponent: 'PallattuToolbarComponent',
    angularSelector: 'pallattu-toolbar-view',
    svelteAction: 'pallattuToolbar',
    wcTag: 'pallattu-toolbar',
    wcRegister: 'registerPallattuToolbarElement',
    sampleOptions: `{
  ariaLabel: 'Formatting tools',
  groups: [
    { id: 'style', ariaLabel: 'Text style', items: [{ id: 'bold', label: 'Bold', kind: 'toggle', pressed: true }] },
    { id: 'actions', ariaLabel: 'Actions', items: [{ id: 'save', label: 'Save', kind: 'action' }] },
  ],
  onAction: (id) => console.log('Toolbar item:', id),
}`,
  },
  'standalone-ui-rating': {
    kind: 'controller',
    subpath: '@pallattu/ui/rating',
    controller: 'PallattuRating',
    optionsType: 'PallattuRatingOptions',
    reactView: 'PallattuRatingView',
    vueView: 'PallattuRatingView',
    angularComponent: 'PallattuRatingComponent',
    angularSelector: 'pallattu-rating-view',
    svelteAction: 'pallattuRating',
    wcTag: 'pallattu-rating',
    wcRegister: 'registerPallattuRatingElement',
    sampleOptions: `{
  label: 'Satisfaction Score',
  value: 4.5,
  max: 5,
  step: 0.5,
  onChange: ({ value }) => console.log('Rated:', value),
}`,
  },
  'standalone-ui-otp': {
    kind: 'controller',
    subpath: '@pallattu/ui/otp',
    controller: 'PallattuOtpInput',
    optionsType: 'PallattuOtpInputOptions',
    reactView: 'PallattuOtpInputView',
    vueView: 'PallattuOtpInputView',
    angularComponent: 'PallattuOtpInputComponent',
    angularSelector: 'pallattu-otp-input-view',
    svelteAction: 'pallattuOtpInput',
    wcTag: 'pallattu-otp-input',
    wcRegister: 'registerPallattuOtpInputElement',
    sampleOptions: `{
  label: 'Verification Code',
  length: 6,
  submitLabel: 'Verify',
  onSubmit: (code) => console.log('Submitted OTP:', code),
}`,
  },
  'standalone-ui-color-picker': {
    kind: 'controller',
    subpath: '@pallattu/ui/color-picker',
    controller: 'PallattuColorPicker',
    optionsType: 'PallattuColorPickerOptions',
    reactView: 'PallattuColorPickerView',
    vueView: 'PallattuColorPickerView',
    angularComponent: 'PallattuColorPickerComponent',
    angularSelector: 'pallattu-color-picker-view',
    svelteAction: 'pallattuColorPicker',
    wcTag: 'pallattu-color-picker',
    wcRegister: 'registerPallattuColorPickerElement',
    sampleOptions: `{
  label: 'Brand Accent',
  value: '#2563eb',
  swatches: [
    { value: '#2563eb', label: 'Royal Blue' },
    { value: '#059669', label: 'Emerald 600' },
  ],
  onChange: ({ value }) => console.log('Color:', value),
}`,
  },
  'standalone-ui-transfer': {
    kind: 'controller',
    subpath: '@pallattu/ui/transfer',
    controller: 'PallattuTransfer',
    optionsType: 'PallattuTransferOptions',
    reactView: 'PallattuTransferView',
    vueView: 'PallattuTransferView',
    angularComponent: 'PallattuTransferComponent',
    angularSelector: 'pallattu-transfer-view',
    svelteAction: 'pallattuTransfer',
    wcTag: 'pallattu-transfer',
    wcRegister: 'registerPallattuTransferElement',
    sampleOptions: `{
  sourceTitle: 'Available Permissions',
  targetTitle: 'Assigned Permissions',
  items: [
    { id: 'read', label: 'Read Reports' },
    { id: 'export', label: 'Export PDF/PPTX' },
    { id: 'admin', label: 'Workspace Admin', disabled: true },
  ],
  selectedIds: ['read'],
  onChange: ({ selectedIds }) => console.log('Assigned:', selectedIds),
}`,
  },
  'standalone-ui-kanban': {
    kind: 'controller',
    subpath: '@pallattu/ui/kanban',
    controller: 'PallattuKanban',
    optionsType: 'PallattuKanbanOptions',
    reactView: 'PallattuKanbanView',
    vueView: 'PallattuKanbanView',
    angularComponent: 'PallattuKanbanComponent',
    angularSelector: 'pallattu-kanban-view',
    svelteAction: 'pallattuKanban',
    wcTag: 'pallattu-kanban',
    wcRegister: 'registerPallattuKanbanElement',
    sampleOptions: `{
  ariaLabel: 'Release pipeline',
  columns: [
    { id: 'todo', title: 'To Do', wipLimit: 4 },
    { id: 'done', title: 'Done' },
  ],
  cards: [
    { id: 'c1', columnId: 'todo', title: 'Audit dark-mode contrast' },
  ],
  onMove: (ev) => console.log('Moved:', ev.cardId, ev.toColumnId),
}`,
  },
  'standalone-ui-calendar': {
    kind: 'controller',
    subpath: '@pallattu/ui/calendar',
    controller: 'PallattuCalendar',
    optionsType: 'PallattuCalendarOptions',
    reactView: 'PallattuCalendarView',
    vueView: 'PallattuCalendarView',
    angularComponent: 'PallattuCalendarComponent',
    angularSelector: 'pallattu-calendar-view',
    svelteAction: 'pallattuCalendar',
    wcTag: 'pallattu-calendar',
    wcRegister: 'registerPallattuCalendarElement',
    sampleOptions: `{
  view: 'month',
  date: '2026-04-01',
  events: [
    { id: 'e1', title: 'Q2 Calibration Sync', start: '2026-04-08', end: '2026-04-10', tone: 'info' },
  ],
  onEventClick: (ev) => console.log('Event:', ev.title),
}`,
  },
  'standalone-ui-timeline': {
    kind: 'controller',
    subpath: '@pallattu/ui/timeline',
    controller: 'PallattuTimeline',
    optionsType: 'PallattuTimelineOptions',
    reactView: 'PallattuTimelineView',
    vueView: 'PallattuTimelineView',
    angularComponent: 'PallattuTimelineComponent',
    angularSelector: 'pallattu-timeline-view',
    svelteAction: 'pallattuTimeline',
    wcTag: 'pallattu-timeline',
    wcRegister: 'registerPallattuTimelineElement',
    sampleOptions: `{
  filterable: true,
  items: [
    { id: 't1', title: 'Schema validated', category: 'Ingest', timestamp: '2026-04-08T10:15:00Z', tone: 'success' },
    { id: 't2', title: 'PDF export delivered', category: 'Export', timestamp: '2026-04-08T11:30:00Z', tone: 'info' },
  ],
}`,
  },
  'standalone-ui-tree': {
    kind: 'controller',
    subpath: '@pallattu/ui/tree',
    controller: 'PallattuTree',
    optionsType: 'PallattuTreeOptions',
    reactView: 'PallattuTreeView',
    vueView: 'PallattuTreeView',
    angularComponent: 'PallattuTreeComponent',
    angularSelector: 'pallattu-tree-view',
    svelteAction: 'pallattuTree',
    wcTag: 'pallattu-tree',
    wcRegister: 'registerPallattuTreeElement',
    sampleOptions: `{
  ariaLabel: 'Asset Hierarchy',
  nodes: [
    { id: 'root', label: 'North Hub', children: [{ id: 'cam-104', label: 'Thermal Camera #104' }] },
  ],
  expandedIds: ['root'],
  onSelect: (node) => console.log('Selected node:', node.id),
}`,
  },
};

export function generateFrameworkQuickstart(
  mountId: string,
  framework: UiFrameworkTarget
): { label: string; code: string; installCmd: string } {
  const targetMeta =
    UI_FRAMEWORK_TARGETS.find((t) => t.id === framework) ?? UI_FRAMEWORK_TARGETS[0]!;
  const meta = UI_COMPONENT_FRAMEWORK_META[mountId];
  if (!meta) {
    return {
      label: targetMeta.label,
      code: '// Quick start unavailable for this component.',
      installCmd: targetMeta.installCmd,
    };
  }

  if (mountId === 'standalone-ui-tokens') {
    if (framework === 'typescript') {
      return {
        label: 'TypeScript',
        installCmd: targetMeta.installCmd,
        code: `import {
  createThemeCss,
  injectUiStyles,
  mapHostPaletteToTokens,
} from '@pallattu/ui/tokens';

const brandLight = mapHostPaletteToTokens({
  accent: '#4338ca',
  accentSurface: '#eef2ff',
  accentText: '#3730a3',
  radius: 10,
});

injectUiStyles();
const css = createThemeCss({
  selector: ':root',
  darkSelector: '[data-theme="dark"]',
  light: brandLight,
  includePrimitivesCss: true,
});`,
      };
    }
    if (framework === 'react') {
      return {
        label: 'React (TSX)',
        installCmd: targetMeta.installCmd,
        code: `import { useEffect } from 'react';
import { injectUiStyles, mapHostPaletteToTokens, createThemeCss } from '@pallattu/ui/tokens';

export function ThemeProviderBridge() {
  useEffect(() => {
    injectUiStyles();
    const tokens = mapHostPaletteToTokens({ accent: '#4338ca', radius: 10 });
    const css = createThemeCss({ light: tokens, includePrimitivesCss: true });
    document.documentElement.dataset.themeCss = String(css.length);
  }, []);

  return null;
}`,
      };
    }
    if (framework === 'vue') {
      return {
        label: 'Vue 3 (SFC)',
        installCmd: targetMeta.installCmd,
        code: `<script setup lang="ts">
import { onMounted } from 'vue';
import { injectUiStyles, mapHostPaletteToTokens, createThemeCss } from '@pallattu/ui/tokens';

onMounted(() => {
  injectUiStyles();
  const tokens = mapHostPaletteToTokens({ accent: '#4338ca', radius: 10 });
  createThemeCss({ light: tokens, includePrimitivesCss: true });
});
</script>`,
      };
    }
    if (framework === 'angular') {
      return {
        label: 'Angular',
        installCmd: targetMeta.installCmd,
        code: `import { Component, type OnInit } from '@angular/core';
import { injectUiStyles, mapHostPaletteToTokens, createThemeCss } from '@pallattu/ui/tokens';

@Component({
  selector: 'app-theme-bridge',
  standalone: true,
  template: '',
})
export class ThemeBridgeComponent implements OnInit {
  ngOnInit(): void {
    injectUiStyles();
    const tokens = mapHostPaletteToTokens({ accent: '#4338ca', radius: 10 });
    createThemeCss({ light: tokens, includePrimitivesCss: true });
  }
}`,
      };
    }
    if (framework === 'svelte') {
      return {
        label: 'Svelte',
        installCmd: targetMeta.installCmd,
        code: `<script lang="ts">
  import { onMount } from 'svelte';
  import { injectUiStyles, mapHostPaletteToTokens, createThemeCss } from '@pallattu/ui/tokens';

  onMount(() => {
    injectUiStyles();
    const tokens = mapHostPaletteToTokens({ accent: '#4338ca', radius: 10 });
    createThemeCss({ light: tokens, includePrimitivesCss: true });
  });
</script>`,
      };
    }
    return {
      label: 'Web Component / Shadow DOM',
      installCmd: targetMeta.installCmd,
      code: `import { injectUiStyles, createThemeCss } from '@pallattu/ui/tokens';

injectUiStyles(shadowRoot);
const css = createThemeCss({ selector: ':host', includePrimitivesCss: true });`,
    };
  }

  if (meta.kind === 'ssr') {
    const htmlExpr = `${meta.rendererFn}(spec)`;
    if (framework === 'typescript') {
      return {
        label: 'TypeScript',
        installCmd: targetMeta.installCmd,
        code: `import { ${meta.rendererFn}, type ${meta.specType} } from '${meta.subpath}';
import { injectUiStyles } from '@pallattu/ui/tokens';

injectUiStyles();

const spec: ${meta.specType} = ${meta.sampleSpec};

document.querySelector('#host')!.innerHTML = ${htmlExpr};`,
      };
    }
    if (framework === 'react') {
      return {
        label: 'React (TSX)',
        installCmd: targetMeta.installCmd,
        code: `import { useEffect } from 'react';
import { ${meta.rendererFn}, type ${meta.specType} } from '${meta.subpath}';
import { injectUiStyles } from '@pallattu/ui/tokens';

export function MetricsPanel({ spec }: { spec: ${meta.specType} }) {
  useEffect(() => {
    injectUiStyles();
  }, []);

  return <div dangerouslySetInnerHTML={{ __html: ${htmlExpr} }} />;
}`,
      };
    }
    if (framework === 'vue') {
      return {
        label: 'Vue 3 (SFC)',
        installCmd: targetMeta.installCmd,
        code: `<script setup lang="ts">
import { computed, onMounted } from 'vue';
import { ${meta.rendererFn}, type ${meta.specType} } from '${meta.subpath}';
import { injectUiStyles } from '@pallattu/ui/tokens';

const props = defineProps<{ spec: ${meta.specType} }>();
const html = computed(() => ${meta.rendererFn}(props.spec));

onMounted(() => injectUiStyles());
</script>

<template>
  <div v-html="html" />
</template>`,
      };
    }
    if (framework === 'angular') {
      return {
        label: 'Angular',
        installCmd: targetMeta.installCmd,
        code: `import { Component, Input, inject, type OnInit } from '@angular/core';
import { DomSanitizer, type SafeHtml } from '@angular/platform-browser';
import { ${meta.rendererFn}, type ${meta.specType} } from '${meta.subpath}';
import { injectUiStyles } from '@pallattu/ui/tokens';

@Component({
  selector: 'app-metrics-panel',
  standalone: true,
  template: '<div [innerHTML]="trustedHtml"></div>',
})
export class MetricsPanelComponent implements OnInit {
  private readonly sanitizer = inject(DomSanitizer);
  @Input({ required: true }) spec!: ${meta.specType};

  ngOnInit(): void {
    injectUiStyles();
  }

  get trustedHtml(): SafeHtml {
    return this.sanitizer.bypassSecurityTrustHtml(${meta.rendererFn}(this.spec));
  }
}`,
      };
    }
    if (framework === 'svelte') {
      return {
        label: 'Svelte',
        installCmd: targetMeta.installCmd,
        code: `<script lang="ts">
  import { onMount } from 'svelte';
  import { ${meta.rendererFn}, type ${meta.specType} } from '${meta.subpath}';
  import { injectUiStyles } from '@pallattu/ui/tokens';

  export let spec: ${meta.specType};
  $: html = ${htmlExpr};

  onMount(() => injectUiStyles());
</script>

{@html html}`,
      };
    }
    return {
      label: 'SSR HTML / Web Component',
      installCmd: targetMeta.installCmd,
      code: `import { createThemeCss } from '@pallattu/ui/tokens';
import { ${meta.rendererFn}, type ${meta.specType} } from '${meta.subpath}';

const spec: ${meta.specType} = ${meta.sampleSpec};

const styleTag = \`<style>\${createThemeCss({ includePrimitivesCss: true })}</style>\`;
const serverHtml = styleTag + ${htmlExpr};`,
    };
  }

  if (framework === 'typescript') {
    return {
      label: 'TypeScript',
      installCmd: targetMeta.installCmd,
      code: `import { ${meta.controller}, type ${meta.optionsType} } from '${meta.subpath}';

const options: ${meta.optionsType} = ${meta.sampleOptions};

const instance = new ${meta.controller}('#host', options);`,
    };
  }

  if (framework === 'react') {
    return {
      label: 'React (TSX)',
      installCmd: targetMeta.installCmd,
      code: `import { useRef } from 'react';
import { ${meta.reactView}, type ${meta.controller} } from '@pallattu/react/ui';
import type { ${meta.optionsType} } from '${meta.subpath}';

const options: ${meta.optionsType} = ${meta.sampleOptions};

export function Example() {
  const ref = useRef<${meta.controller} | null>(null);
  return <${meta.reactView} ref={ref} {...options} />;
}`,
    };
  }

  if (framework === 'vue') {
    return {
      label: 'Vue 3 (SFC)',
      installCmd: targetMeta.installCmd,
      code: `<script setup lang="ts">
import { ${meta.vueView} } from '@pallattu/vue/ui';
import type { ${meta.optionsType} } from '${meta.subpath}';

const options: ${meta.optionsType} = ${meta.sampleOptions};
</script>

<template>
  <${meta.vueView} :options="options" />
</template>`,
    };
  }

  if (framework === 'angular') {
    return {
      label: 'Angular',
      installCmd: targetMeta.installCmd,
      code: `import { Component } from '@angular/core';
import { ${meta.angularComponent} } from '@pallattu/angular/ui';
import type { ${meta.optionsType} } from '${meta.subpath}';

@Component({
  selector: 'app-example',
  standalone: true,
  imports: [${meta.angularComponent}],
  template: '<${meta.angularSelector} [options]="options"></${meta.angularSelector}>',
})
export class ExampleComponent {
  readonly options: ${meta.optionsType} = ${meta.sampleOptions};
}`,
    };
  }

  if (framework === 'svelte') {
    return {
      label: 'Svelte',
      installCmd: targetMeta.installCmd,
      code: `<script lang="ts">
  import { ${meta.svelteAction} } from '@pallattu/svelte/ui';
  import type { ${meta.optionsType} } from '${meta.subpath}';

  const options: ${meta.optionsType} = ${meta.sampleOptions};
</script>

<div use:${meta.svelteAction}={options} />`,
    };
  }

  return {
    label: 'Web Component',
    installCmd: targetMeta.installCmd,
    code: `import { ${meta.wcRegister}, type ${meta.optionsType} } from '${meta.subpath}';

${meta.wcRegister}();

const el = document.querySelector<HTMLElement & { options: ${meta.optionsType} }>('${meta.wcTag}')!;
el.options = ${meta.sampleOptions};`,
  };
}

export function getFrameworkApiSection(
  mountId: string,
  framework: UiFrameworkTarget
): {
  heading: string;
  importStatement: string;
  companionNote?: string;
  rows: Array<{ name: string; type: string; description: string }>;
} {
  const meta = UI_COMPONENT_FRAMEWORK_META[mountId];
  if (!meta) {
    return {
      heading: 'Adapter API',
      importStatement: "import * from '@pallattu/ui';",
      rows: [],
    };
  }

  if (mountId === 'standalone-ui-tokens') {
    return {
      heading: `${UI_FRAMEWORK_TARGETS.find((t) => t.id === framework)?.label ?? 'TypeScript'} Theme Tokens API`,
      importStatement: `import { createThemeCss, mapHostPaletteToTokens, injectUiStyles } from '@pallattu/ui/tokens';`,
      rows: [
        {
          name: 'mapHostPaletteToTokens(palette, baseTheme?)',
          type: '(palette: UiHostPaletteInput, baseTheme?: UiTheme) => Partial<UiThemeTokens>',
          description: 'Converts a host palette object into sanitized --pd-* and --pui-* CSS tokens.',
        },
        {
          name: 'createThemeCss(options?)',
          type: '(options?: { selector?, darkSelector?, light?, dark?, includePrimitivesCss? }) => string',
          description: 'Emits scoped light/dark CSS variable stylesheets safe for SSR <style> tags.',
        },
        {
          name: 'injectUiStyles(target?)',
          type: '(target?: Document | ShadowRoot) => HTMLStyleElement | null',
          description: 'Injects the @pallattu/ui stylesheet once per Document or ShadowRoot.',
        },
      ],
    };
  }

  if (meta.kind === 'ssr') {
    return {
      heading: `${UI_FRAMEWORK_TARGETS.find((t) => t.id === framework)?.label ?? 'TypeScript'} SSR Usage`,
      importStatement: `import { ${meta.rendererFn}, type ${meta.specType} } from '${meta.subpath}';`,
      companionNote: meta.companionNote,
      rows: [
        {
          name: `${meta.rendererFn}(spec)`,
          type: `(spec: ${meta.specType}) => string`,
          description:
            'Pure XSS-escaped HTML renderer for Node SSR or client innerHTML/dangerouslySetInnerHTML/{@html}/v-html.',
        },
        {
          name: 'injectUiStyles(target?)',
          type: '(target?: Document | ShadowRoot) => HTMLStyleElement | null',
          description:
            'Injects the @pallattu/ui token and component CSS once on mount. Safe no-op during SSR.',
        },
        {
          name: 'createThemeCss(options?)',
          type: '(options?: { includePrimitivesCss?: boolean }) => string',
          description:
            'Generates a self-contained <style> CSS string for SSR HTML responses without browser DOM APIs.',
        },
      ],
    };
  }

  if (framework === 'typescript') {
    return {
      heading: 'TypeScript Controller API',
      importStatement: `import { ${meta.controller}, type ${meta.optionsType} } from '${meta.subpath}';`,
      companionNote: meta.companionNote,
      rows: [
        {
          name: `new ${meta.controller}(container, options)`,
          type: `(container: HTMLElement | string, options: ${meta.optionsType}) => ${meta.controller}`,
          description: 'Mounts the interactive controller into a DOM element or selector.',
        },
        {
          name: 'update(nextOptions)',
          type: `(nextOptions: Partial<${meta.optionsType}>) => void`,
          description: 'Updates options in place and reconciles DOM state cleanly.',
        },
        {
          name: 'destroy()',
          type: '() => void',
          description: 'Removes listeners, observers, and rendered nodes on teardown.',
        },
      ],
    };
  }

  if (framework === 'react') {
    return {
      heading: 'React Component API (@pallattu/react/ui)',
      importStatement: `import { ${meta.reactView}, type ${meta.controller} } from '@pallattu/react/ui';`,
      companionNote: meta.companionNote,
      rows: [
        {
          name: `<${meta.reactView} /> props`,
          type: `${meta.optionsType} & { className?: string; style?: CSSProperties }`,
          description: `All ${meta.optionsType} fields and callbacks are passed directly as JSX props and synced via update().`,
        },
        {
          name: 'ref',
          type: `Ref<${meta.controller} | null>`,
          description: `Forwards a ref to the underlying ${meta.controller} instance for imperative method calls.`,
        },
        {
          name: 'SSR & Cleanup',
          type: 'useEffect lifecycle',
          description: 'Safely skips mounting on the server and calls instance.destroy() on unmount.',
        },
      ],
    };
  }

  if (framework === 'vue') {
    return {
      heading: 'Vue 3 Component API (@pallattu/vue/ui)',
      importStatement: `import { ${meta.vueView} } from '@pallattu/vue/ui';`,
      companionNote: meta.companionNote,
      rows: [
        {
          name: ':options',
          type: `PropType<${meta.optionsType}> (required)`,
          description: `Reactive options object watched deeply and applied via ${meta.controller}.update().`,
        },
        {
          name: 'className / style',
          type: 'string | CSSProperties',
          description: 'Optional class name and inline style bindings applied to the wrapper container.',
        },
        {
          name: 'getInstance()',
          type: `() => ${meta.controller} | null`,
          description: `Exposed via template ref to access the underlying ${meta.controller} controller.`,
        },
      ],
    };
  }

  if (framework === 'angular') {
    return {
      heading: 'Angular Standalone Component (@pallattu/angular/ui)',
      importStatement: `import { ${meta.angularComponent} } from '@pallattu/angular/ui';`,
      companionNote: meta.companionNote,
      rows: [
        {
          name: `<${meta.angularSelector}>`,
          type: 'Standalone OnPush Component',
          description: `Renders inside NgZone.runOutsideAngular() to avoid unnecessary change-detection cycles.`,
        },
        {
          name: '[options]',
          type: `@Input() options?: ${meta.optionsType}`,
          description: `Bound via ngOnChanges() to construct and update the ${meta.controller} instance.`,
        },
        {
          name: 'getInstance()',
          type: `() => ${meta.controller} | null`,
          description: `Returns the mounted ${meta.controller} controller from a @ViewChild reference.`,
        },
      ],
    };
  }

  if (framework === 'svelte') {
    return {
      heading: 'Svelte Action API (@pallattu/svelte/ui)',
      importStatement: `import { ${meta.svelteAction} } from '@pallattu/svelte/ui';`,
      companionNote: meta.companionNote,
      rows: [
        {
          name: `use:${meta.svelteAction}`,
          type: `${meta.optionsType} & { onInstance?: (inst: ${meta.controller} | null) => void }`,
          description: `Svelte action managing ${meta.controller} mount, reactive update(), and destroy() cleanup.`,
        },
        {
          name: 'onInstance',
          type: `(instance: ${meta.controller} | null) => void`,
          description: 'Optional callback invoked with the live controller instance on mount and null on destroy.',
        },
      ],
    };
  }

  return {
    heading: `Custom Element (<${meta.wcTag}>)`,
    importStatement: `import { ${meta.wcRegister} } from '${meta.subpath}';`,
    companionNote: meta.companionNote,
    rows: [
      {
        name: `${meta.wcRegister}(tagName?)`,
        type: `(tagName?: string) => void`,
        description: `Idempotently defines the <${meta.wcTag}> Custom Element in the browser registry.`,
      },
      {
        name: 'el.options',
        type: meta.optionsType,
        description: `Property setter updating the live ${meta.controller} instance immediately (or on connectedCallback).`,
      },
      {
        name: 'config attribute',
        type: 'string (JSON)',
        description: `Optional JSON-serialized spec attribute safe for SSR HTML hydration.`,
      },
    ],
  };
}
