import type { DocPage } from './docs-types.js';

export const UI_API_PAGES: DocPage[] = [
  {
    id: 'ui-accessibility',
    title: 'UI Kit Accessibility (WCAG 2.2 AA)',
    category: 'UI Kit',
    parentTitle: 'Pallattu UI Kit',
    summary:
      'WCAG 2.2 Level AA engineering standards across @pallattu/ui covering semantic markup, keyboard navigation, focus restoration, live announcements, contrast tokens, reduced motion, RTL direction, and host responsibilities.',
    highlights: [
      'WCAG 2.2 Level AA target',
      'Keyboard & single-pointer parity',
      'Forced-colors & reduced motion',
      'RTL & ARIA live regions',
    ],
    keywords: [
      'ui',
      'accessibility',
      'a11y',
      'wcag',
      'keyboard',
      'aria',
      'screen reader',
      'contrast',
      'focus',
      'reduced motion',
      'rtl',
    ],
    sections: [
      {
        id: 'ui-a11y-standards',
        heading: 'Conformance Target & Architecture',
        paragraphs: [
          'Every component in @pallattu/ui targets WCAG 2.2 Level AA. Controls prefer native HTML elements (such as button, input, dialog, and dl) and apply ARIA widget roles, states, and live regions only where native semantics fall short.',
          'Popup overlays restore focus to their trigger on close, stateful controllers preserve focus during re-renders, and async or validation changes emit polite announcements. Each individual component page in the UI Kit also exposes a component-specific Accessibility tab alongside Overview, Demos, and API Docs.',
        ],
      },
      {
        id: 'ui-a11y-keyboard',
        heading: 'Keyboard & Pointer Interaction Patterns',
        table: {
          headers: ['Component Family', 'Primary Keys', 'Behavior & Focus Guarantees'],
          rows: [
            [
              'Primitives & Display (Badge, Callout, Stat Strip, Card Grid, Empty State, Skeleton, Progress, Avatar, Switch, Description List, Code Snippet, Banner, Kbd, Divider)',
              'Tab, Enter, Space',
              'Native links, buttons, and role="switch" controls keep visible focus rings; non-interactive visuals use semantic landmarks, progressbar attributes, or aria-hidden decorative icons.',
            ],
            [
              'Navigation & Layout (Tabs, Accordion, Stepper, Breadcrumbs, Pagination, App Shell, Split-Pane, Carousel)',
              'Arrow keys, Home, End, Enter, Space, Tab',
              'Roving tabindex and aria-selected/aria-expanded state sync; Split-Pane separator exposes role="separator" with keyboard resize steps and single-pointer buttons; Carousel supports pause/previous/next controls.',
            ],
            [
              'Overlays & Menus (Dialog, Action Menu, Context Menu, Popover, Tooltip, Toast, Command Palette)',
              'Esc, ArrowUp/Down, Home, End, Enter',
              'Top-layer / modal focus containment, Esc dismissal that restores trigger focus, aria-activedescendant command filtering, and non-stealing polite/assertive toast live regions.',
            ],
            [
              'Inputs & Selection (Date Picker, Combobox, Segmented Control, Filter Chips, Range Slider, File Upload, Toolbar, Star Rating, SMS OTP, Color Picker, Dual-List Transfer)',
              'Arrow keys, Home, End, PageUp/PageDown, Tab, Backspace',
              'Combobox listbox navigation with filterable announcement counts, native input[type="range"] slider parity, multi-slot OTP backspace/paste handling, and labelled list-transfer buttons.',
            ],
            [
              'Data & Workflows (Kanban Board, Calendar, Timeline, Tree Explorer)',
              'Arrow keys, Space, Enter, Esc',
              'Kanban exposes single-pointer and keyboard card move controls alongside drag-and-drop; Calendar supports month/week grid navigation; Tree handles expand/collapse and parent/child traversal.',
            ],
          ],
        },
      },
      {
        id: 'ui-a11y-contrast-motion',
        heading: 'Contrast, Forced Colors, Motion & RTL',
        paragraphs: [
          'The supplied light and dark themes in @pallattu/ui/tokens maintain at least 4.5:1 text contrast on surface tokens and at least 3:1 contrast for borders and focus indicators. High-contrast focus outlines remain visible in forced-colors mode.',
          'Transitions honor prefers-reduced-motion: reduce, and layout primitives read dir="ltr" or dir="rtl" (with logical CSS properties where spacing or chevrons mirror across reading directions).',
        ],
      },
      {
        id: 'ui-a11y-host',
        heading: 'Host Application Responsibilities',
        table: {
          headers: ['Responsibility', 'What the Host Supplies'],
          rows: [
            [
              'Accessible Names & Descriptions',
              'Provide clear label, ariaLabel, or visible heading text for regions, icon-only triggers, toolbars, and progress meters.',
            ],
            [
              'Custom Brand Contrast',
              'When overriding palette tokens via mapHostPaletteToTokens(), verify >= 4.5:1 contrast between foreground/surface pairs and accent/accentText.',
            ],
            [
              'Page Landmarks & Heading Hierarchy',
              'Place @pallattu/ui widgets inside logical page landmarks (main, nav, aside) with sequential h1-h6 levels.',
            ],
            [
              'Screen Reader & Keyboard QA',
              'Verify critical end-to-end tasks by keyboard alone and with a screen reader whenever custom slots, templates, or renderers are introduced.',
            ],
          ],
        },
      },
      {
        id: 'ui-a11y-usage',
        heading: 'Accessible Setup Example',
        paragraphs: [
          'Pair sanitized theme tokens with explicit accessible labels and direction attributes when mounting standalone @pallattu/ui components:',
        ],
        code: {
          label: 'TypeScript',
          language: 'ts',
          content: `import { createThemeCss, injectUiStyles, mapHostPaletteToTokens } from '@pallattu/ui/tokens';
import { PallattuBanner, PallattuProgress } from '@pallattu/ui/primitives';

const brand = mapHostPaletteToTokens({
  accent: '#1d4ed8',
  accentText: '#ffffff',
  radius: 10,
});

injectUiStyles();
createThemeCss({ light: brand, includePrimitivesCss: true });

new PallattuBanner('#alert-host', {
  title: 'Export ready',
  message: 'Quarterly report passed accessibility checks.',
  tone: 'success',
  dismissible: true,
  dir: 'ltr',
});

new PallattuProgress('#sync-host', {
  label: 'Dataset validation',
  value: 80,
  max: 100,
  showValue: true,
});`,
        },
      },
    ],
  },
  {
    id: 'ui-tokens-api',
    title: 'UI Tokens & Theme Bridge (@pallattu/ui/tokens)',
    category: 'API Reference',
    summary:
      'WCAG 2.2 AA light and dark --pd-* design tokens, CSS-injection-safe host palette mapping, scoped stylesheet generation, and SSR-safe style injection.',
    keywords: [
      'ui',
      'tokens',
      'theme',
      'dark mode',
      'UI_TOKENS_LIGHT',
      'UI_TOKENS_DARK',
      'createThemeCss',
      'mapHostPaletteToTokens',
      'injectUiStyles',
      'sanitizeCssValue',
    ],
    sections: [
      {
        id: 'ui-tokens-quickstart',
        heading: 'Generate Scoped Light & Dark Theme CSS',
        paragraphs: [
          'Import @pallattu/ui/tokens on its own (8.91 kB gzip ESM) without bundling any component renderers. Map host brand colors into --pd-* custom properties safely, or emit full component styles for Node SSR responses.',
        ],
        code: {
          label: 'TypeScript',
          language: 'ts',
          content: `import {
  UI_TOKENS_LIGHT,
  UI_TOKENS_DARK,
  createThemeCss,
  mapHostPaletteToTokens,
} from '@pallattu/ui/tokens';

const brandLight = mapHostPaletteToTokens({
  accent: '#4338ca',
  accentSurface: '#eef2ff',
  accentText: '#3730a3',
  radius: 12,
});

const css = createThemeCss({
  selector: ':root',
  darkSelector: '[data-theme="dark"]',
  light: brandLight,
  includePrimitivesCss: true,
});`,
        },
      },
      {
        id: 'ui-tokens-api-table',
        heading: 'Tokens API Reference',
        apiRows: [
          {
            name: 'UI_TOKENS_LIGHT / UI_TOKENS_DARK',
            type: 'Readonly<UiThemeTokens>',
            description: 'Default light and dark palettes where every foreground/surface pair clears >= 4.5:1 WCAG 2.2 AA contrast.',
          },
          {
            name: 'mapHostPaletteToTokens(palette, baseTheme?)',
            type: '(palette: UiHostPaletteInput, baseTheme?: UiTheme) => Partial<UiThemeTokens>',
            description: 'Converts a host palette object into sanitized token overrides and proportional sm/md/lg border radii.',
          },
          {
            name: 'createThemeCss(options?)',
            type: '(options?: { selector?, darkSelector?, light?, dark?, includePrimitivesCss? }) => string',
            description: 'Generates :root and [data-theme="dark"] CSS variables with selector and property-value sanitization.',
          },
          {
            name: 'injectUiStyles(target?)',
            type: '(target?: Document | ShadowRoot) => HTMLStyleElement | null',
            description: 'Injects the @pallattu/ui stylesheet once per document or ShadowRoot. Returns null safely during Node SSR.',
          },
          {
            name: 'sanitizeCssValue(value)',
            type: '(value: unknown) => string | null',
            description: 'Rejects semicolons, braces, angle brackets, url(), expression(), and @import in untrusted theme strings.',
          },
        ],
      },
    ],
  },
  {
    id: 'ui-primitives-api',
    title: 'UI SSR Primitives (@pallattu/ui/primitives)',
    category: 'API Reference',
    summary:
      'Pure JSON-driven, XSS-escaped SSR HTML renderers and validators for Badge, Callout, StatStrip, EmptyState, Card, CardGrid, Skeleton, Progress, Avatar, DescriptionList, Switch, CodeSnippet, and progressive Action buttons.',
    keywords: [
      'primitives',
      'ssr',
      'badge',
      'callout',
      'statStrip',
      'emptyState',
      'card',
      'cardGrid',
      'skeleton',
      'progress',
      'avatar',
      'avatarGroup',
      'descriptionList',
      'switch',
      'codeSnippet',
      'renderBadgeHtml',
      'renderCalloutHtml',
      'renderStatStripHtml',
      'renderEmptyStateHtml',
      'renderCardHtml',
      'renderCardGridHtml',
      'renderSkeletonHtml',
      'renderProgressHtml',
      'renderAvatarHtml',
      'renderAvatarGroupHtml',
      'renderDescriptionListHtml',
      'renderSwitchHtml',
      'PallattuSwitch',
      'renderCodeSnippetHtml',
      'PallattuCodeSnippet',
      'safeHref',
      'parseUiSpec',
    ],
    sections: [
      {
        id: 'ui-primitives-quickstart',
        heading: 'Render Validated Display Primitives on Server or Client',
        paragraphs: [
          'Every primitive takes a plain JSON specification, escapes text and attributes, restricts href and formAction via safeHref(), and pairs semantic color with non-color icons and screen-reader labels.',
        ],
        code: {
          label: 'TypeScript',
          language: 'ts',
          content: `import {
  renderCalloutHtml,
  renderCardGridHtml,
  renderStatStripHtml,
  validateCardGridSpec,
  type UiCardGridSpec,
} from '@pallattu/ui/primitives';

const gridSpec: UiCardGridSpec = {
  columns: 2,
  cards: [
    {
      title: 'Thermal Camera #104',
      href: '/assets/104',
      badge: { label: 'Ready', tone: 'success', icon: 'check' },
      actions: [{ label: 'Reserve', formAction: '/assets/104/reserve', formMethod: 'post', variant: 'primary' }],
    },
  ],
};

const check = validateCardGridSpec(gridSpec);
if (!check.valid) throw new Error(check.issues[0]?.message);

const html =
  renderStatStripHtml({ items: [{ label: 'Available', value: '48', delta: '+6', deltaDirection: 'up', tone: 'success' }] }) +
  renderCalloutHtml({ title: 'Synced', body: 'All devices online.', tone: 'info' }) +
  renderCardGridHtml(gridSpec);`,
        },
      },
      {
        id: 'ui-primitives-api-table',
        heading: 'Primitives & Safety Helpers',
        apiRows: [
          {
            name: 'renderBadgeHtml(spec) / renderCalloutHtml(spec)',
            type: '(spec: UiBadgeSpec | UiCalloutSpec) => string',
            description: 'Renders semantic badges (subtle/solid/outline + optional dot/icon) and ARIA role-aware callout banners.',
          },
          {
            name: 'renderStatStripHtml(spec)',
            type: '(spec: UiStatStripSpec) => string',
            description: 'Renders responsive KPI cards with non-color trend icons, screen-reader direction text, and optional links.',
          },
          {
            name: 'renderCardGridHtml(spec) / renderCardHtml(spec)',
            type: '(spec: UiCardGridSpec | UiCardSpec) => string',
            description: 'Renders structured cards with badges, <dl> metadata, and actions, falling back to EmptyState when empty.',
          },
          {
            name: 'renderEmptyStateHtml(spec) / renderActionHtml(action)',
            type: '(spec: UiEmptyStateSpec | UiActionSpec) => string',
            description: 'Renders accessible empty states and progressive actions (<a> link, <form> submit button, or <button>).',
          },
          {
            name: 'validate*Spec(spec) / parseUiSpec(json)',
            type: '(spec) => UiValidationResult',
            description: 'Validates required fields, safe URLs, and enum values, and parses JSON while rejecting prototype-pollution keys.',
          },
          {
            name: 'renderSkeletonHtml(spec) / renderProgressHtml(spec)',
            type: '(spec: UiSkeletonSpec | UiProgressSpec) => string',
            description: 'Renders reduced-motion loading skeletons (text/card/chart/table-row) and accessible linear/circular SVG progress bars.',
          },
          {
            name: 'renderAvatarHtml(spec) / renderAvatarGroupHtml(spec)',
            type: '(spec: UiAvatarSpec | UiAvatarGroupSpec) => string',
            description: 'Renders image or initials avatars with online/away/busy/offline indicators and overflow +N stacks.',
          },
          {
            name: 'renderDescriptionListHtml(spec)',
            type: '(spec: UiDescriptionListSpec) => string',
            description: 'Renders responsive 1-to-3 column semantic <dl> key-value grids with optional striped and monospace values.',
          },
          {
            name: 'renderSwitchHtml / enhanceSwitch / PallattuSwitch / <pallattu-switch>',
            type: '(spec: UiSwitchSpec) => string | PallattuSwitch',
            description: 'Native <input type="checkbox" switch> toggle with optional helper description and progressive enhancement.',
          },
          {
            name: 'renderCodeSnippetHtml / enhanceCodeSnippet / PallattuCodeSnippet / <pallattu-code-snippet>',
            type: '(spec: UiCodeSnippetSpec) => string | PallattuCodeSnippet',
            description: 'Accessible monospace inline or block code snippet with clipboard copy button and status announcement.',
          },
          {
            name: 'renderKbdHtml / renderDividerHtml',
            type: '(spec: UiKbdSpec | UiDividerSpec) => string',
            description: 'Renders native <kbd> shortcut key combinations and horizontal/vertical ARIA separators with optional labels.',
          },
          {
            name: 'renderBannerHtml / enhanceBanner / PallattuBanner / <pallattu-banner>',
            type: '(spec: UiBannerSpec) => string | PallattuBanner',
            description: 'Full-width status or alert banner with optional action, sticky positioning, and accessible dismiss control.',
          },
        ],
      },
    ],
  },
  {
    id: 'ui-navigation-api',
    title: 'UI Tabs, Accordion & Stepper (@pallattu/ui/tabs, /accordion, /stepper)',
    category: 'API Reference',
    summary:
      'SSR-first HTML renderers, progressive enhance*() hydrators, imperative controllers, and SSR-safe Custom Elements for Tabs, native <details> Accordions, and Steppers.',
    keywords: [
      'tabs',
      'accordion',
      'stepper',
      'PallattuTabs',
      'PallattuAccordion',
      'PallattuStepper',
      'pallattu-tabs',
      'pallattu-accordion',
      'pallattu-stepper',
      'renderTabsHtml',
      'enhanceTabs',
      'renderAccordionHtml',
      'enhanceAccordion',
      'renderStepperHtml',
      'enhanceStepper',
    ],
    sections: [
      {
        id: 'ui-navigation-quickstart',
        heading: 'Progressive Enhancement or Imperative Controllers',
        paragraphs: [
          'Import each control from its dedicated subpath (@pallattu/ui/tabs, @pallattu/ui/accordion, @pallattu/ui/stepper). Render HTML on the server with render*Html() and upgrade with enhance*(), or mount a controller / Custom Element directly in the browser.',
        ],
        codeTabs: [
          {
            label: 'Tabs',
            language: 'ts',
            content: `import { PallattuTabs, registerPallattuTabsElement } from '@pallattu/ui/tabs';

registerPallattuTabsElement();

const tabs = new PallattuTabs(document.getElementById('tabs-host')!, {
  ariaLabel: 'Record sections',
  activation: 'automatic',
  items: [
    { id: 'overview', label: 'Overview', content: 'Summary details' },
    { id: 'history', label: 'Audit Log', badge: '3', content: 'Transition history' },
  ],
  onChange: (ev) => console.log('Selected tab:', ev.id),
});`,
          },
          {
            label: 'Accordion',
            language: 'ts',
            content: `import { PallattuAccordion, registerPallattuAccordionElement } from '@pallattu/ui/accordion';

registerPallattuAccordionElement();

const accordion = new PallattuAccordion(document.getElementById('acc-host')!, {
  heading: 'Operations FAQ',
  showToggleAll: true,
  items: [
    { id: 'q1', summary: 'Shipping schedule', content: 'Dispatches every Tuesday.', open: true },
    { id: 'q2', summary: 'Calibration cycle', content: 'Every 90 days.' },
  ],
});`,
          },
          {
            label: 'Stepper',
            language: 'ts',
            content: `import { PallattuStepper, registerPallattuStepperElement } from '@pallattu/ui/stepper';

registerPallattuStepperElement();

const stepper = new PallattuStepper(document.getElementById('step-host')!, {
  ariaLabel: 'Approval stages',
  interactive: true,
  activeId: 'review',
  steps: [
    { id: 'draft', label: 'Draft' },
    { id: 'review', label: 'Manager Review' },
    { id: 'done', label: 'Approved' },
  ],
  onStepSelect: (ev) => console.log('Step:', ev.id),
});`,
          },
        ],
      },
      {
        id: 'ui-navigation-api-table',
        heading: 'Controllers, SSR Helpers & Custom Elements',
        apiRows: [
          {
            name: 'renderTabsHtml / enhanceTabs / PallattuTabs',
            type: '@pallattu/ui/tabs',
            description: 'Accessible tablist with hidden="until-found" find-in-page sync, RTL ArrowLeft/ArrowRight, Home/End, and <pallattu-tabs>.',
          },
          {
            name: 'renderAccordionHtml / enhanceAccordion / PallattuAccordion',
            type: '@pallattu/ui/accordion',
            description: 'Native <details>/<summary> accordion with optional exclusive mode, Expand/Collapse All button sync, and <pallattu-accordion>.',
          },
          {
            name: 'renderStepperHtml / enhanceStepper / PallattuStepper',
            type: '@pallattu/ui/stepper',
            description: 'Horizontal or vertical workflow progress tracker with aria-current="step", non-color status icons, and <pallattu-stepper>.',
          },
        ],
      },
    ],
  },
  {
    id: 'ui-overlays-api',
    title: 'UI Dialog, Drawer, Menu & Toast (@pallattu/ui/dialog, /menu, /toast)',
    category: 'API Reference',
    summary:
      'Top-layer native <dialog> modals and slide-over drawers, popover action menus with focusgroup keyboard navigation, and non-light-dismissing toast notification regions.',
    keywords: [
      'dialog',
      'modal',
      'drawer',
      'menu',
      'popover',
      'toast',
      'notification',
      'PallattuDialog',
      'PallattuMenu',
      'PallattuToastRegion',
      'pallattu-dialog',
      'pallattu-menu',
      'pallattu-toast',
    ],
    sections: [
      {
        id: 'ui-overlays-quickstart',
        heading: 'Modals, Drawers, Menus & Toast Regions',
        paragraphs: [
          'Import each overlay from its own tree-shakeable subpath (@pallattu/ui/dialog, @pallattu/ui/menu, @pallattu/ui/toast). All three ship SSR HTML renderers, progressive enhance*() helpers, controller classes, and SSR-safe Custom Elements.',
        ],
        codeTabs: [
          {
            label: 'Dialog & Drawer',
            language: 'ts',
            content: `import { PallattuDialog, registerPallattuDialogElement } from '@pallattu/ui/dialog';

registerPallattuDialogElement();

const drawer = new PallattuDialog(document.getElementById('dlg-host')!, {
  id: 'asset-drawer',
  title: 'Inspection Details',
  body: 'Review sensor calibration logs before dispatch.',
  variant: 'drawer-end',
  closedBy: 'any',
  triggerLabel: 'Open Drawer',
  secondaryAction: { label: 'Close', returnValue: 'close', autofocus: true },
  onClose: (ev) => console.log('returnValue:', ev.returnValue),
});`,
          },
          {
            label: 'Action Menu',
            language: 'ts',
            content: `import { PallattuMenu, registerPallattuMenuElement } from '@pallattu/ui/menu';

registerPallattuMenuElement();

const menu = new PallattuMenu(document.getElementById('menu-host')!, {
  triggerLabel: 'Actions',
  items: [
    { id: 'duplicate', label: 'Duplicate', shortcut: 'D' },
    { id: 'pin', kind: 'checkbox', label: 'Pin Row', checked: true },
    { id: 'sep', kind: 'separator' },
    { id: 'archive', label: 'Archive', danger: true },
  ],
  onSelect: (ev) => console.log('Menu item:', ev.id, ev.checked),
});`,
          },
          {
            label: 'Toast Region',
            language: 'ts',
            content: `import { PallattuToastRegion, registerPallattuToastElement } from '@pallattu/ui/toast';

registerPallattuToastElement();

const toasts = new PallattuToastRegion(document.getElementById('toast-host')!, {
  position: 'bottom-end',
  maxVisible: 4,
  onAction: (toast) => console.log('Undo clicked for', toast.id),
});

toasts.show({
  title: 'Saved',
  message: 'Updated equipment assignment.',
  tone: 'success',
  action: { label: 'Undo' },
});`,
          },
        ],
      },
      {
        id: 'ui-overlays-api-table',
        heading: 'Overlays API Reference',
        apiRows: [
          {
            name: 'renderDialogHtml / enhanceDialog / PallattuDialog',
            type: '@pallattu/ui/dialog',
            description: 'Native <dialog> modal and drawer-start/drawer-end panels with closedby light-dismiss fallback, returnValue reset, and <pallattu-dialog>.',
          },
          {
            name: 'renderMenuHtml / enhanceMenu / PallattuMenu',
            type: '@pallattu/ui/menu',
            description: 'Popover action menu using commandfor/command="toggle-popover", focusgroup="menu nomemory", checkboxes/radios, and <pallattu-menu>.',
          },
          {
            name: 'renderToastRegionHtml / PallattuToastRegion / <pallattu-toast>',
            type: '@pallattu/ui/toast',
            description: 'Non-light-dismissing popover="manual" region with ariaNotify + live-region fallback, hover/focus pause, and focus-safe dismissal.',
          },
        ],
      },
    ],
  },
  {
    id: 'ui-kanban-api',
    title: 'UI Kanban & Status Board (@pallattu/ui/kanban)',
    category: 'API Reference',
    summary:
      'Accessible Kanban board with pointer drag-and-drop handles, keyboard Grab-Move-Drop, single-pointer move buttons, WIP limits, transition rules, undo/redo, and <pallattu-kanban>.',
    keywords: [
      'kanban',
      'board',
      'drag and drop',
      'wipLimit',
      'PallattuKanban',
      'pallattu-kanban',
      'renderKanbanHtml',
      'moveKanbanCard',
      'validateKanbanSpec',
    ],
    sections: [
      {
        id: 'ui-kanban-quickstart',
        heading: 'Interactive Kanban Board with WIP Limits & Keyboard Moves',
        paragraphs: [
          'Import @pallattu/ui/kanban (7.63 kB gzip entry / 18.71 kB gzip ESM closure) on its own. Reorder cards via pointer drag handles, single-pointer Move Left/Right buttons (WCAG 2.5.7), or Space/Enter + Arrow keys on any handle, with WIP limits, allowedTransitions, and undo/redo history.',
        ],
        code: {
          label: 'TypeScript',
          language: 'ts',
          content: `import { PallattuKanban, registerPallattuKanbanElement } from '@pallattu/ui/kanban';

registerPallattuKanbanElement();

const board = new PallattuKanban(document.getElementById('kanban-host')!, {
  ariaLabel: 'Dispatch workflow',
  enforceWipLimit: true,
  columns: [
    { id: 'backlog', title: 'Backlog' },
    { id: 'doing', title: 'In Progress', tone: 'accent', wipLimit: 2 },
    { id: 'done', title: 'Done', tone: 'success' },
  ],
  cards: [
    { id: 'c1', columnId: 'backlog', title: 'Inspect Camera #104', assignee: 'Nadia' },
    { id: 'c2', columnId: 'doing', title: 'Calibrate Sensor #209', assignee: 'Marco' },
  ],
  onCardMove: (ev) => console.log('Moved:', ev.cardId, 'to', ev.toColumnId),
  onMoveRejected: (ev) => console.warn('Blocked:', ev.reason),
});`,
        },
      },
      {
        id: 'ui-kanban-api-table',
        heading: 'Kanban API & Pure State Helpers',
        apiRows: [
          {
            name: 'PallattuKanban / <pallattu-kanban>',
            type: 'new PallattuKanban(el, options)',
            description: 'Interactive controller and SSR-safe Custom Element supporting moveCard(), toggleColumn(), undo(), redo(), update(), and destroy().',
          },
          {
            name: 'renderKanbanHtml(spec)',
            type: '(spec: UiKanbanSpec) => string',
            description: 'Generates SSR-ready board HTML with polite live region, WIP count badges, drag handles, and optional POST moveFormAction forms.',
          },
          {
            name: 'createKanbanState / moveKanbanCard / canMoveKanbanCard',
            type: '@pallattu/ui/kanban',
            description: 'Pure zero-DOM state helpers enforcing wipLimit, allowedTransitions, and intra-column index ordering.',
          },
          {
            name: 'validateKanbanSpec / KanbanHistoryStack',
            type: '@pallattu/ui/kanban',
            description: 'Validates unique column/card IDs, column references, and safe URLs; manages bounded undo/redo snapshots.',
          },
        ],
      },
    ],
  },
  {
    id: 'ui-calendar-api',
    title: 'UI Calendar & Agenda (@pallattu/ui/calendar)',
    category: 'API Reference',
    summary:
      'UTC-safe month, week, day, and agenda views with multi-day event spans, roving keyboard grid navigation, immutable rescheduling, and <pallattu-calendar>.',
    keywords: [
      'calendar',
      'agenda',
      'schedule',
      'PallattuCalendar',
      'pallattu-calendar',
      'renderCalendarHtml',
      'renderCalendarAgendaHtml',
      'buildMonthGrid',
      'rescheduleCalendarEvent',
      'validateCalendarSpec',
    ],
    sections: [
      {
        id: 'ui-calendar-quickstart',
        heading: 'Month Grid, Week, Day & Agenda Views',
        paragraphs: [
          'Import @pallattu/ui/calendar (6.11 kB gzip entry / 19.85 kB gzip ESM closure) standalone with zero runtime dependencies. Plain YYYY-MM-DD date arithmetic runs strictly in UTC so calendar dates never shift across DST transitions or client time zones.',
        ],
        code: {
          label: 'TypeScript',
          language: 'ts',
          content: `import { PallattuCalendar, registerPallattuCalendarElement } from '@pallattu/ui/calendar';

registerPallattuCalendarElement();

const cal = new PallattuCalendar(document.getElementById('cal-host')!, {
  view: 'month',
  focusDate: '2026-05-06',
  today: '2026-05-06',
  allowReschedule: true,
  events: [
    { id: 'e1', title: 'Maintenance Window', start: '2026-05-05', end: '2026-05-07', allDay: true, tone: 'accent' },
    { id: 'e2', title: 'Dispatch Sync', start: '2026-05-06', startTime: '09:30', endTime: '10:30', tone: 'info' },
  ],
  onEventReschedule: (ev) => console.log(ev.event.id, ev.previousStart, '->', ev.newStart),
});`,
        },
      },
      {
        id: 'ui-calendar-api-table',
        heading: 'Calendar API & Pure UTC Helpers',
        apiRows: [
          {
            name: 'PallattuCalendar / <pallattu-calendar>',
            type: 'new PallattuCalendar(el, options)',
            description: 'Interactive controller and SSR-safe Custom Element exposing setView(), navigate(), goToToday(), selectDate(), rescheduleEvent(), shiftEvent(), and destroy().',
          },
          {
            name: 'renderCalendarHtml / renderCalendarAgendaHtml',
            type: '@pallattu/ui/calendar',
            description: 'Generates SSR-ready ARIA grid markup for month view and accessible semantic cards for week, day, and agenda views.',
          },
          {
            name: 'addCalendarDays / addCalendarMonths / buildMonthGrid / getEventsForDate',
            type: '@pallattu/ui/calendar',
            description: 'Zero-DOM UTC calendar date math and month/week/agenda layout builders with leap-year month-end clamping.',
          },
          {
            name: 'rescheduleCalendarEvent / validateCalendarSpec',
            type: '@pallattu/ui/calendar',
            description: 'Immutably shifts events while preserving multi-day span durations and validates calendar specs against invalid dates or unsafe links.',
          },
        ],
      },
    ],
  },
  {
    id: 'ui-workbench-api',
    title: 'UI Timeline, Command Palette & Split-Pane (@pallattu/ui/timeline, /command, /split-pane)',
    category: 'API Reference',
    summary:
      'Structured activity/audit timeline feeds, fuzzy-searchable native dialog command palettes with IME safety, and keyboard/pointer-resizable split-pane workbenches.',
    keywords: [
      'timeline',
      'audit',
      'command',
      'palette',
      'split-pane',
      'PallattuTimeline',
      'PallattuCommand',
      'PallattuSplitPane',
      'pallattu-timeline',
      'pallattu-command',
      'pallattu-split-pane',
    ],
    sections: [
      {
        id: 'ui-workbench-quickstart',
        heading: 'Timeline, Fuzzy Command Palette & Resizable Split-Pane',
        paragraphs: [
          'Import @pallattu/ui/timeline (3.58 kB gzip entry / 14.66 kB gz closure), @pallattu/ui/command (5.19 kB gzip entry / 16.27 kB gz closure), and @pallattu/ui/split-pane (3.85 kB gzip entry / 14.94 kB gz closure) independently or together.',
        ],
        code: {
          label: 'TypeScript',
          language: 'ts',
          content: `import { PallattuTimeline } from '@pallattu/ui/timeline';
import { PallattuCommand } from '@pallattu/ui/command';
import { PallattuSplitPane } from '@pallattu/ui/split-pane';

new PallattuTimeline('#tl-host', {
  groupByDate: true,
  items: [{ id: 't1', title: 'Deployed v1.6', timestamp: '2026-05-06 14:20', category: 'Deploy', tone: 'success' }],
});

new PallattuCommand('#cmd-host', {
  triggerLabel: 'Commands',
  items: [{ id: 'open', label: 'Open Telemetry View', shortcut: 'G T' }],
  onSelect: ({ item }) => console.log('Selected:', item.id),
});

new PallattuSplitPane('#split-host', {
  initialRatio: 0.35,
  storageKey: 'app-split-ratio',
  primaryTitle: 'Explorer',
  secondaryTitle: 'Details',
});`,
        },
      },
      {
        id: 'ui-workbench-api-table',
        heading: 'Workbench APIs & Pure Helpers',
        apiRows: [
          {
            name: 'renderTimelineHtml / PallattuTimeline / <pallattu-timeline>',
            type: '@pallattu/ui/timeline',
            description: 'Category-filterable, date-grouped activity timeline with filterTimelineItems(), groupTimelineByDate(), and validateTimelineSpec().',
          },
          {
            name: 'renderCommandHtml / PallattuCommand / <pallattu-command>',
            type: '@pallattu/ui/command',
            description: 'Native <dialog> combobox command palette with scoreCommandMatch(), filterCommandItems(), IME-safe Enter, and optional Cmd/Ctrl+K.',
          },
          {
            name: 'renderSplitPaneHtml / PallattuSplitPane / <pallattu-split-pane>',
            type: '@pallattu/ui/split-pane',
            description: 'ARIA separator split-pane supporting pointer drag, keyboard Arrow/Home/End/Enter, clampSplitRatio(), and localStorage ratio persistence.',
          },
        ],
      },
    ],
  },
  {
    id: 'ui-inputs-api',
    title: 'UI Date Picker, Combobox & Tree (@pallattu/ui/date-picker, /combobox, /tree)',
    category: 'API Reference',
    summary:
      'UTC-safe single and date-range picker with relative presets, virtualized async-searchable multi-select combobox with tag chips, and WAI-ARIA virtualized tree explorer.',
    keywords: [
      'date-picker',
      'date range',
      'presets',
      'combobox',
      'multi-select',
      'virtualized',
      'tree',
      'PallattuDatePicker',
      'PallattuCombobox',
      'PallattuTree',
      'pallattu-date-picker',
      'pallattu-combobox',
      'pallattu-tree',
    ],
    sections: [
      {
        id: 'ui-inputs-quickstart',
        heading: 'Date Range Presets, Virtualized Combobox & TreeView',
        paragraphs: [
          'Import @pallattu/ui/date-picker (4.98 kB gzip entry / 18.72 kB gz closure), @pallattu/ui/combobox (5.22 kB gzip entry / 15.34 kB gz closure), and @pallattu/ui/tree (4.68 kB gzip entry / 15.76 kB gz closure) standalone with zero dependencies.',
        ],
        code: {
          label: 'TypeScript',
          language: 'ts',
          content: `import { PallattuDatePicker } from '@pallattu/ui/date-picker';
import { PallattuCombobox } from '@pallattu/ui/combobox';
import { PallattuTree } from '@pallattu/ui/tree';

new PallattuDatePicker('#dp-host', {
  mode: 'range',
  today: '2026-05-06',
  presets: [{ id: 'last7', label: 'Last 7 days', relativeDays: 6, direction: 'past' }],
});

new PallattuCombobox('#cb-host', {
  multiple: true,
  loadOptions: async (q, signal) => fetchOptions(q, signal),
  options: [],
});

new PallattuTree('#tree-host', {
  nodes: [{ id: 'root', label: 'Workspace', children: [{ id: 'c1', label: 'Reports' }] }],
});`,
        },
      },
      {
        id: 'ui-inputs-api-table',
        heading: 'Standalone Input APIs & Helpers',
        apiRows: [
          {
            name: 'renderDatePickerHtml / PallattuDatePicker / <pallattu-date-picker>',
            type: '@pallattu/ui/date-picker',
            description: 'Single/range UTC picker with resolveDatePreset(), normalizeDateRange(), isDateInBounds(), and keyboard grid navigation.',
          },
          {
            name: 'renderComboboxHtml / PallattuCombobox / <pallattu-combobox>',
            type: '@pallattu/ui/combobox',
            description: 'Virtualized listbox & chip multi-select with computeVirtualWindow(), filterComboboxOptions(), and AbortController loadOptions.',
          },
          {
            name: 'renderTreeHtml / PallattuTree / <pallattu-tree>',
            type: '@pallattu/ui/tree',
            description: 'Virtualized WAI-ARIA TreeView with flattenVisibleTree(), collectBranchIds(), typeahead, and RTL-aware Arrow navigation.',
          },
        ],
      },
    ],
  },
  {
    id: 'ui-popover-api',
    title: 'UI Popover & Tooltip (@pallattu/ui/popover)',
    category: 'API Reference',
    summary:
      'Viewport-clamped anchored popovers, hover/focus hints (popover="hint"), and click/Enter accessible toggletips with @supports CSS anchor positioning.',
    keywords: [
      'popover',
      'tooltip',
      'toggletip',
      'PallattuPopover',
      'PallattuTooltip',
      'pallattu-popover',
      'pallattu-tooltip',
      'renderPopoverHtml',
      'renderTooltipHtml',
      'enhancePopover',
      'enhanceTooltip',
    ],
    sections: [
      {
        id: 'ui-popover-quickstart',
        heading: 'Interactive Popover, Tooltip & Toggletip',
        paragraphs: [
          'Import @pallattu/ui/popover standalone. PallattuPopover renders top-layer interactive content anchored to its trigger; PallattuTooltip supports hover/focus hints (popover="hint") as well as click/Enter toggletips for rich or mobile-friendly disclosures.',
        ],
        code: {
          label: 'TypeScript',
          language: 'ts',
          content: `import { PallattuPopover, PallattuTooltip } from '@pallattu/ui/popover';

new PallattuPopover('#pop-host', {
  triggerLabel: 'Sensor Thresholds',
  title: 'Alert Window',
  body: 'Triggers when temperature exceeds 68 C for 3 samples.',
  placement: 'bottom',
  onToggle: (open) => console.log('Popover open:', open),
});

new PallattuTooltip('#tip-host', {
  triggerLabel: 'SLA Info',
  content: 'Measured as 99.9% uptime over trailing 30 days.',
  toggletip: true,
});`,
        },
      },
      {
        id: 'ui-popover-api-table',
        heading: 'Popover & Tooltip API Reference',
        apiRows: [
          {
            name: 'renderPopoverHtml / enhancePopover / PallattuPopover / <pallattu-popover>',
            type: '@pallattu/ui/popover',
            description: 'Anchored popover with @supports (position-area) enhancement, JS viewport clamping fallback, Escape/outside-click dismiss, and focus return.',
          },
          {
            name: 'renderTooltipHtml / enhanceTooltip / PallattuTooltip / <pallattu-tooltip>',
            type: '@pallattu/ui/popover',
            description: 'Hover/focus tooltip using native popover="hint" (or beforetoggle fallback) plus toggletip click/Enter mode.',
          },
          {
            name: 'validatePopoverSpec / validateTooltipSpec',
            type: '(spec) => UiValidationResult',
            description: 'Validates required triggerLabel, body/content strings, placement, and theme values.',
          },
        ],
      },
    ],
  },
  {
    id: 'ui-segmented-api',
    title: 'UI Segmented Control & Filter Chips (@pallattu/ui/segmented)',
    category: 'API Reference',
    summary:
      'Single/multi segmented button groups with RTL Arrow navigation and selectable, dismissible filter chip bars with Clear all.',
    keywords: [
      'segmented',
      'chips',
      'filter chips',
      'tags',
      'PallattuSegmented',
      'PallattuChipGroup',
      'pallattu-segmented',
      'pallattu-chip-group',
      'renderSegmentedHtml',
      'renderChipGroupHtml',
    ],
    sections: [
      {
        id: 'ui-segmented-quickstart',
        heading: 'Segmented Switches & Filter Chip Bars',
        paragraphs: [
          'Import @pallattu/ui/segmented standalone. Use PallattuSegmented for exclusive view/density toggles or multi-select option pills, and PallattuChipGroup for interactive filter bars with removable tags and Clear all.',
        ],
        code: {
          label: 'TypeScript',
          language: 'ts',
          content: `import { PallattuSegmented, PallattuChipGroup } from '@pallattu/ui/segmented';

new PallattuSegmented('#seg-host', {
  ariaLabel: 'Aggregation interval',
  value: 'day',
  options: [
    { id: 'hour', label: 'Hourly' },
    { id: 'day', label: 'Daily' },
    { id: 'week', label: 'Weekly' },
  ],
  onChange: ({ value }) => console.log('Selected:', value),
});

new PallattuChipGroup('#chips-host', {
  ariaLabel: 'Active filters',
  selectable: true,
  showClearAll: true,
  items: [
    { id: 'north', label: 'North Hub', selected: true, removable: true, tone: 'accent' },
    { id: 'warn', label: 'Warnings', selected: false, removable: true, tone: 'warning' },
  ],
  onChange: ({ action, selectedIds }) => console.log(action, selectedIds),
});`,
        },
      },
      {
        id: 'ui-segmented-api-table',
        heading: 'Segmented & ChipGroup API Reference',
        apiRows: [
          {
            name: 'renderSegmentedHtml / enhanceSegmented / PallattuSegmented / <pallattu-segmented>',
            type: '@pallattu/ui/segmented',
            description: 'Radio-group (single) or toggle-group (multiple) segmented control with roving ArrowLeft/ArrowRight navigation and badges.',
          },
          {
            name: 'renderChipGroupHtml / PallattuChipGroup / <pallattu-chip-group>',
            type: '@pallattu/ui/segmented',
            description: 'Filter chip bar supporting selection toggles, individual removal, and Clear all callbacks.',
          },
          {
            name: 'validateSegmentedSpec / validateChipGroupSpec',
            type: '(spec) => UiValidationResult',
            description: 'Validates unique IDs, selection values, and chip tones.',
          },
        ],
      },
    ],
  },
  {
    id: 'ui-nav-pagination-api',
    title: 'UI Breadcrumbs & Pagination (@pallattu/ui/navigation)',
    category: 'API Reference',
    summary:
      'Auto-collapsing breadcrumb trails with overflow expansion and accessible page/page-size pagination controls with SSR href templates.',
    keywords: [
      'breadcrumbs',
      'pagination',
      'pager',
      'pageSize',
      'PallattuBreadcrumbs',
      'PallattuPagination',
      'pallattu-breadcrumbs',
      'pallattu-pagination',
      'computeTotalPages',
      'computePaginationRange',
    ],
    sections: [
      {
        id: 'ui-nav-pagination-quickstart',
        heading: 'Auto-Collapsing Breadcrumbs & Pager',
        paragraphs: [
          'Import @pallattu/ui/navigation standalone. When Breadcrumbs exceed maxItems, middle ancestors collapse behind an accessible expand button; Pagination calculates page windows with ellipsis entries and emits page/pageSize change events or SSR hrefTemplate links.',
        ],
        code: {
          label: 'TypeScript',
          language: 'ts',
          content: `import { PallattuBreadcrumbs, PallattuPagination } from '@pallattu/ui/navigation';

new PallattuBreadcrumbs('#bc-host', {
  maxItems: 3,
  items: [
    { id: 'org', label: 'Fleet Ops', href: '#org' },
    { id: 'region', label: 'North Hub', href: '#north' },
    { id: 'rack', label: 'Telemetry Rack B', href: '#rack-b' },
    { id: 'sensor', label: 'Camera #104', current: true },
  ],
});

new PallattuPagination('#pg-host', {
  page: 1,
  totalItems: 240,
  pageSize: 25,
  pageSizeOptions: [10, 25, 50],
  showFirstLast: true,
  onChange: ({ page, pageSize }) => console.log('Page:', page, 'Size:', pageSize),
});`,
        },
      },
      {
        id: 'ui-nav-pagination-api-table',
        heading: 'Navigation API Reference',
        apiRows: [
          {
            name: 'renderBreadcrumbsHtml / PallattuBreadcrumbs / <pallattu-breadcrumbs>',
            type: '@pallattu/ui/navigation',
            description: 'Semantic <nav aria-label><ol> breadcrumb bar with safeHref links, aria-current="page", and overflow expansion.',
          },
          {
            name: 'renderPaginationHtml / PallattuPagination / <pallattu-pagination>',
            type: '@pallattu/ui/navigation',
            description: 'Accessible pagination nav with Previous/Next/First/Last controls, SSR hrefTemplate support, and page-size <select>.',
          },
          {
            name: 'computeTotalPages / computePaginationRange / validate*Spec',
            type: '@pallattu/ui/navigation',
            description: 'Pure zero-DOM pagination window computation with siblingCount and ellipsis markers.',
          },
        ],
      },
    ],
  },
  {
    id: 'ui-slider-upload-api',
    title: 'UI Range Slider & File Upload (@pallattu/ui/slider, /file-upload)',
    category: 'API Reference',
    summary:
      'Accessible native range sliders (single & dual-thumb intervals) and drag-and-drop file upload queues with validation, progress bars, and AbortController cancellation.',
    keywords: [
      'slider',
      'range',
      'dual thumb',
      'file-upload',
      'dropzone',
      'PallattuSlider',
      'PallattuFileUpload',
      'pallattu-slider',
      'pallattu-file-upload',
    ],
    sections: [
      {
        id: 'ui-slider-upload-quickstart',
        heading: 'Single/Dual-Thumb Slider & Upload Queue',
        paragraphs: [
          'Import @pallattu/ui/slider and @pallattu/ui/file-upload standalone. PallattuSlider synchronizes overlapping native <input type="range"> controls so keyboard Arrow keys and screen-reader announcements remain native; PallattuFileUpload validates file accept/size/count rules and wires async onUpload handlers with cancellation and retry.',
        ],
        code: {
          label: 'TypeScript',
          language: 'ts',
          content: `import { PallattuSlider } from '@pallattu/ui/slider';
import { PallattuFileUpload } from '@pallattu/ui/file-upload';

new PallattuSlider('#slider-host', {
  label: 'Target Latency Band',
  mode: 'range',
  min: 0,
  max: 500,
  step: 10,
  range: [80, 260],
  unit: 'ms',
  onChange: ({ range }) => console.log('Band:', range),
});

new PallattuFileUpload('#upload-host', {
  label: 'Upload Telemetry Logs',
  accept: ['.csv', '.json'],
  maxFileSize: 5 * 1024 * 1024,
  maxFiles: 4,
  onUpload: async (item, _rawFile, { signal, onProgress }) => {
    onProgress(50);
    if (signal.aborted) throw new Error('Cancelled');
    onProgress(100);
  },
});`,
        },
      },
      {
        id: 'ui-slider-upload-api-table',
        heading: 'Slider & File Upload API Reference',
        apiRows: [
          {
            name: 'renderSliderHtml / PallattuSlider / <pallattu-slider>',
            type: '@pallattu/ui/slider',
            description: 'Native single or dual-thumb range input slider with live formatted readouts, optional tick marks, and custom formatValue.',
          },
          {
            name: 'renderFileUploadHtml / PallattuFileUpload / <pallattu-file-upload>',
            type: '@pallattu/ui/file-upload',
            description: 'Drag-and-drop & file picker queue with per-file progress bars, remove/cancel/retry buttons, and AbortController upload hook.',
          },
          {
            name: 'matchesAcceptPattern / validateUploadCandidate / formatBytes',
            type: '@pallattu/ui/file-upload',
            description: 'Pure validation and formatting helpers for MIME types, extensions, and byte sizes.',
          },
        ],
      },
    ],
  },
  {
    id: 'ui-app-shell-api',
    title: 'UI Responsive App Shell (@pallattu/ui/app-shell)',
    category: 'API Reference',
    summary:
      'Accessible application frame with skip link, sticky header, collapsible desktop rail with collapsible nav groups, and inert-guarded mobile drawer.',
    keywords: [
      'app-shell',
      'sidebar',
      'drawer',
      'navigation shell',
      'PallattuAppShell',
      'pallattu-app-shell',
      'renderAppShellHtml',
      'validateAppShellSpec',
    ],
    sections: [
      {
        id: 'ui-app-shell-quickstart',
        heading: 'Responsive Sidebar Rail & Mobile Drawer',
        paragraphs: [
          'Import @pallattu/ui/app-shell standalone. Provides a semantic skip link, sticky top bar, collapsible desktop sidebar rail, accordion-style collapsible nav groups, and an accessible mobile drawer that marks mainEl.inert = true and restores trigger focus on Escape.',
        ],
        code: {
          label: 'TypeScript',
          language: 'ts',
          content: `import { PallattuAppShell, registerPallattuAppShellElement } from '@pallattu/ui/app-shell';

registerPallattuAppShellElement();

const shell = new PallattuAppShell('#shell-host', {
  brandTitle: 'Pallattu Ops',
  headerSubtitle: 'North Region',
  activeNavId: 'overview',
  minHeight: 340,
  navGroups: [
    {
      id: 'core',
      label: 'Operations',
      collapsible: true,
      items: [
        { id: 'overview', label: 'Overview', icon: 'info' },
        { id: 'alerts', label: 'Alerts', icon: 'warning', badge: '2' },
      ],
    },
  ],
  mainText: 'Select any sidebar route to update the active workspace panel.',
  onNavSelect: (item) => shell.update({ activeNavId: item.id, mainText: 'Viewing ' + item.label }),
});`,
        },
      },
      {
        id: 'ui-app-shell-api-table',
        heading: 'App Shell API Reference',
        apiRows: [
          {
            name: 'renderAppShellHtml / PallattuAppShell / <pallattu-app-shell>',
            type: '@pallattu/ui/app-shell',
            description: 'Responsive application layout shell exposing setCollapsed(), setMobileOpen(), setActiveNavId(), update(), and destroy().',
          },
          {
            name: 'validateAppShellSpec(spec)',
            type: '(spec: UiAppShellSpec) => UiValidationResult',
            description: 'Validates brandTitle, navGroups, safe hrefs, and icon/theme enums.',
          },
        ],
      },
    ],
  },
  {
    id: 'ui-carousel-api',
    title: 'UI Accessible Carousel (@pallattu/ui/carousel)',
    category: 'API Reference',
    summary:
      'CSS scroll-snap carousel with previous/next controls, 24px marker dots, reduced-motion smooth scroll, and polite slide announcements.',
    keywords: ['carousel', 'slides', 'scroll snap', 'PallattuCarousel', 'pallattu-carousel', 'renderCarouselHtml'],
    sections: [
      {
        id: 'ui-carousel-quickstart',
        heading: 'Scroll-Snap Carousel with Live Slide Announcements',
        paragraphs: [
          'Import @pallattu/ui/carousel standalone. Uses native horizontal scroll snapping (scroll-snap-type: x mandatory), overscroll-behavior-x: contain, semantic slide group labels, and synchronized markers.',
        ],
        code: {
          label: 'TypeScript',
          language: 'ts',
          content: `import { PallattuCarousel } from '@pallattu/ui/carousel';

const carousel = new PallattuCarousel('#carousel-host', {
  ariaLabel: 'Featured hardware',
  slides: [
    { id: 'cam', title: 'Thermal Camera #104', subtitle: 'North Hub', body: 'Calibrated and field ready.' },
    { id: 'gw', title: 'Gateway Sensor #209', subtitle: 'West Hub', body: 'Scheduled check next week.' },
    { id: 'sw', title: 'Edge Switch #301', subtitle: 'Core Rack', body: '10GbE uplink verified.' },
  ],
  onSlideChange: ({ index, slide }) => console.log('Active slide:', index, slide.id),
});`,
        },
      },
      {
        id: 'ui-carousel-api-table',
        heading: 'Carousel API Reference',
        apiRows: [
          {
            name: 'renderCarouselHtml / enhanceCarousel / PallattuCarousel / <pallattu-carousel>',
            type: '@pallattu/ui/carousel',
            description: 'Scroll-snap carousel exposing goTo(), next(), previous(), getActiveIndex(), update(), and destroy().',
          },
          {
            name: 'resolveCarouselStepIndex / validateCarouselSpec',
            type: '@pallattu/ui/carousel',
            description: 'Pure step index calculator with looping support and spec validator.',
          },
        ],
      },
    ],
  },
  {
    id: 'ui-toolbar-context-api',
    title: 'UI Toolbar & Context Menu (@pallattu/ui/toolbar, /context-menu)',
    category: 'API Reference',
    summary:
      'Single-tab-stop keyboard formatting toolbars (focusgroup + RTL fallback) and cursor/button-triggered top-layer context menus.',
    keywords: ['toolbar', 'focusgroup', 'context-menu', 'right click', 'PallattuToolbar', 'PallattuContextMenu', 'pallattu-toolbar', 'pallattu-context-menu'],
    sections: [
      {
        id: 'ui-toolbar-context-quickstart',
        heading: 'Keyboard Toolbar & Accessible Context Menu',
        paragraphs: [
          'Import @pallattu/ui/toolbar and @pallattu/ui/context-menu standalone. Toolbars group toggle, exclusive, and action buttons under one tab stop with aria-disabled safety; ContextMenu pairs right-click cursor anchoring with an always-visible trigger button and Shift+F10 support.',
        ],
        code: {
          label: 'TypeScript',
          language: 'ts',
          content: `import { PallattuToolbar } from '@pallattu/ui/toolbar';
import { PallattuContextMenu } from '@pallattu/ui/context-menu';

new PallattuToolbar('#toolbar-host', {
  ariaLabel: 'Formatting tools',
  groups: [
    { id: 'style', ariaLabel: 'Text style', items: [{ id: 'bold', label: 'Bold', kind: 'toggle', pressed: true }] },
    { id: 'actions', ariaLabel: 'Actions', items: [{ id: 'save', label: 'Save', kind: 'action' }] },
  ],
});

new PallattuContextMenu('#ctx-host', {
  targetTitle: 'Sensor Report.csv',
  items: [
    { id: 'inspect', label: 'Inspect Schema' },
    { id: 'pin', label: 'Pin Widget', kind: 'checkbox', checked: true },
    { id: 'sep', kind: 'separator' },
    { id: 'remove', label: 'Remove', danger: true },
  ],
});`,
        },
      },
      {
        id: 'ui-toolbar-context-api-table',
        heading: 'Toolbar & ContextMenu API Reference',
        apiRows: [
          {
            name: 'renderToolbarHtml / enhanceToolbar / PallattuToolbar / <pallattu-toolbar>',
            type: '@pallattu/ui/toolbar',
            description: 'Horizontal or vertical ARIA toolbar with grouped controls, exclusive radio-like toggle groups, and roving-tabindex fallback.',
          },
          {
            name: 'renderContextMenuHtml / enhanceContextMenu / PallattuContextMenu / <pallattu-context-menu>',
            type: '@pallattu/ui/context-menu',
            description: 'Top-layer popover menu supporting pointerup cursor coordinates, visible button trigger, Shift+F10, and checkbox/radio items.',
          },
        ],
      },
    ],
  },
  {
    id: 'ui-rating-otp-api',
    title: 'UI Star Rating & SMS OTP (@pallattu/ui/rating, /otp)',
    category: 'API Reference',
    summary:
      'Accessible half-star ratings (<meter> read-only + native <input type="range">) and single-field SMS OTP verification forms with autocomplete="one-time-code".',
    keywords: ['rating', 'stars', 'meter', 'otp', 'sms', 'one-time-code', 'PallattuRating', 'PallattuOtpInput', 'pallattu-rating', 'pallattu-otp-input'],
    sections: [
      {
        id: 'ui-rating-otp-quickstart',
        heading: 'Half-Star Rating & Single-Input OTP Verification',
        paragraphs: [
          'Import @pallattu/ui/rating and @pallattu/ui/otp standalone. Rating renders <meter> for display scores or a range input for editable 0.5/1.0 ratings; OtpInput renders one semantic <input autocomplete="one-time-code"> with instructional hint above the input.',
        ],
        code: {
          label: 'TypeScript',
          language: 'ts',
          content: `import { PallattuRating } from '@pallattu/ui/rating';
import { PallattuOtpInput } from '@pallattu/ui/otp';

new PallattuRating('#rating-host', {
  label: 'Device Reliability',
  value: 4.5,
  max: 5,
  step: 0.5,
  onChange: ({ value }) => console.log('Rated:', value),
});

new PallattuOtpInput('#otp-host', {
  label: 'Verification Code',
  length: 6,
  submitLabel: 'Verify',
  onSubmit: (code) => console.log('Submitted OTP:', code),
});`,
        },
      },
      {
        id: 'ui-rating-otp-api-table',
        heading: 'Rating & OTP API Reference',
        apiRows: [
          {
            name: 'renderRatingHtml / enhanceRating / PallattuRating / <pallattu-rating>',
            type: '@pallattu/ui/rating',
            description: 'Read-only <meter> and interactive <input type="range"> star rating with pointer preview and RTL/forced-colors CSS.',
          },
          {
            name: 'renderOtpInputHtml / enhanceOtpInput / PallattuOtpInput / <pallattu-otp-input>',
            type: '@pallattu/ui/otp',
            description: 'Single-field OTP verification form with normalizeOtpValue() stripping and AbortController-guarded WebOTP listener.',
          },
        ],
      },
    ],
  },
  {
    id: 'ui-color-picker-api',
    title: 'UI Color Swatch Picker (@pallattu/ui/color-picker)',
    category: 'API Reference',
    summary:
      'Accessible swatch radiogroup, native <input type="color"> sync, validated hex editor, and live WCAG 2.2 AA contrast ratio badges.',
    keywords: ['color', 'swatch', 'hex', 'contrast', 'PallattuColorPicker', 'pallattu-color-picker', 'normalizeHexColor', 'computeColorContrastRatio'],
    sections: [
      {
        id: 'ui-color-picker-quickstart',
        heading: 'Swatches, Hex Input & Live Contrast Check',
        paragraphs: [
          'Import @pallattu/ui/color-picker standalone. Lets users pick curated theme tokens or custom hex values while verifying WCAG contrast ratios against light and dark surfaces in real time.',
        ],
        code: {
          label: 'TypeScript',
          language: 'ts',
          content: `import { PallattuColorPicker } from '@pallattu/ui/color-picker';

new PallattuColorPicker('#color-host', {
  label: 'Brand Accent',
  value: '#1d4ed8',
  showContrast: true,
  onChange: ({ value, contrastWhite }) => console.log(value, contrastWhite),
});`,
        },
      },
      {
        id: 'ui-color-picker-api-table',
        heading: 'ColorPicker API Reference',
        apiRows: [
          {
            name: 'renderColorPickerHtml / enhanceColorPicker / PallattuColorPicker / <pallattu-color-picker>',
            type: '@pallattu/ui/color-picker',
            description: 'Swatch radiogroup + hex input + native color input controller exposing getValue(), setValue(), update(), and destroy().',
          },
          {
            name: 'normalizeHexColor / computeColorContrastRatio / validateColorPickerSpec',
            type: '@pallattu/ui/color-picker',
            description: 'Pure 3/6-digit hex normalization, WCAG relative luminance contrast calculator, and spec validator.',
          },
        ],
      },
    ],
  },
  {
    id: 'ui-transfer-api',
    title: 'UI Dual-List Transfer (@pallattu/ui/transfer)',
    category: 'API Reference',
    summary:
      'Accessible two-pane Available/Selected item transfer builder with live search filters, disabled item rules, and batch move controls.',
    keywords: ['transfer', 'dual listbox', 'shuttle', 'PallattuTransfer', 'pallattu-transfer', 'moveTransferItems', 'renderTransferHtml'],
    sections: [
      {
        id: 'ui-transfer-quickstart',
        heading: 'Searchable Dual-List Assignment',
        paragraphs: [
          'Import @pallattu/ui/transfer standalone for column choosers, role permissions, or dataset field mapping.',
        ],
        code: {
          label: 'TypeScript',
          language: 'ts',
          content: `import { PallattuTransfer } from '@pallattu/ui/transfer';

new PallattuTransfer('#transfer-host', {
  availableTitle: 'Available Metrics',
  selectedTitle: 'Visible Columns',
  items: [
    { id: 'rev', label: 'Revenue', description: 'USD net total' },
    { id: 'units', label: 'Units Sold', description: 'Count per order' },
    { id: 'margin', label: 'Gross Margin' },
  ],
  selectedIds: ['rev'],
  onChange: ({ selectedIds }) => console.log('Selected columns:', selectedIds),
});`,
        },
      },
      {
        id: 'ui-transfer-api-table',
        heading: 'Transfer API Reference',
        apiRows: [
          {
            name: 'renderTransferHtml / PallattuTransfer / <pallattu-transfer>',
            type: '@pallattu/ui/transfer',
            description: 'Responsive dual-listbox exposing getSelectedIds(), setSelectedIds(), update(), and destroy().',
          },
          {
            name: 'moveTransferItems / validateTransferSpec',
            type: '@pallattu/ui/transfer',
            description: 'Pure order-preserving item move helper (ignoring disabled items) and spec validator.',
          },
        ],
      },
    ],
  },
];
