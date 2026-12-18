import type { DocPage } from './docs-types.js';

export const UI_API_PAGES: DocPage[] = [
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
        apiTable: [
          {
            name: 'UI_TOKENS_LIGHT / UI_TOKENS_DARK',
            signature: 'Readonly<UiThemeTokens>',
            description: 'Default light and dark palettes where every foreground/surface pair clears >= 4.5:1 WCAG 2.2 AA contrast.',
          },
          {
            name: 'mapHostPaletteToTokens(palette, baseTheme?)',
            signature: '(palette: UiHostPaletteInput, baseTheme?: UiTheme) => Partial<UiThemeTokens>',
            description: 'Converts a host palette object into sanitized token overrides and proportional sm/md/lg border radii.',
          },
          {
            name: 'createThemeCss(options?)',
            signature: '(options?: { selector?, darkSelector?, light?, dark?, includePrimitivesCss? }) => string',
            description: 'Generates :root and [data-theme="dark"] CSS variables with selector and property-value sanitization.',
          },
          {
            name: 'injectUiStyles(target?)',
            signature: '(target?: Document | ShadowRoot) => HTMLStyleElement | null',
            description: 'Injects the @pallattu/ui stylesheet once per document or ShadowRoot. Returns null safely during Node SSR.',
          },
          {
            name: 'sanitizeCssValue(value)',
            signature: '(value: unknown) => string | null',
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
      'Pure JSON-driven, XSS-escaped SSR HTML renderers and validators for Badge, Callout, StatStrip, EmptyState, Card, CardGrid, and progressive Action buttons.',
    keywords: [
      'primitives',
      'ssr',
      'badge',
      'callout',
      'statStrip',
      'emptyState',
      'card',
      'cardGrid',
      'renderBadgeHtml',
      'renderCalloutHtml',
      'renderStatStripHtml',
      'renderEmptyStateHtml',
      'renderCardHtml',
      'renderCardGridHtml',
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
        apiTable: [
          {
            name: 'renderBadgeHtml(spec) / renderCalloutHtml(spec)',
            signature: '(spec: UiBadgeSpec | UiCalloutSpec) => string',
            description: 'Renders semantic badges (subtle/solid/outline + optional dot/icon) and ARIA role-aware callout banners.',
          },
          {
            name: 'renderStatStripHtml(spec)',
            signature: '(spec: UiStatStripSpec) => string',
            description: 'Renders responsive KPI cards with non-color trend icons, screen-reader direction text, and optional links.',
          },
          {
            name: 'renderCardGridHtml(spec) / renderCardHtml(spec)',
            signature: '(spec: UiCardGridSpec | UiCardSpec) => string',
            description: 'Renders structured cards with badges, <dl> metadata, and actions, falling back to EmptyState when empty.',
          },
          {
            name: 'renderEmptyStateHtml(spec) / renderActionHtml(action)',
            signature: '(spec: UiEmptyStateSpec | UiActionSpec) => string',
            description: 'Renders accessible empty states and progressive actions (<a> link, <form> submit button, or <button>).',
          },
          {
            name: 'validate*Spec(spec) / parseUiSpec(json)',
            signature: '(spec) => UiValidationResult',
            description: 'Validates required fields, safe URLs, and enum values, and parses JSON while rejecting prototype-pollution keys.',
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
        apiTable: [
          {
            name: 'renderTabsHtml / enhanceTabs / PallattuTabs',
            signature: '@pallattu/ui/tabs',
            description: 'Accessible tablist with hidden="until-found" find-in-page sync, RTL ArrowLeft/ArrowRight, Home/End, and <pallattu-tabs>.',
          },
          {
            name: 'renderAccordionHtml / enhanceAccordion / PallattuAccordion',
            signature: '@pallattu/ui/accordion',
            description: 'Native <details>/<summary> accordion with optional exclusive mode, Expand/Collapse All button sync, and <pallattu-accordion>.',
          },
          {
            name: 'renderStepperHtml / enhanceStepper / PallattuStepper',
            signature: '@pallattu/ui/stepper',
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
        apiTable: [
          {
            name: 'renderDialogHtml / enhanceDialog / PallattuDialog',
            signature: '@pallattu/ui/dialog',
            description: 'Native <dialog> modal and drawer-start/drawer-end panels with closedby light-dismiss fallback, returnValue reset, and <pallattu-dialog>.',
          },
          {
            name: 'renderMenuHtml / enhanceMenu / PallattuMenu',
            signature: '@pallattu/ui/menu',
            description: 'Popover action menu using commandfor/command="toggle-popover", focusgroup="menu nomemory", checkboxes/radios, and <pallattu-menu>.',
          },
          {
            name: 'renderToastRegionHtml / PallattuToastRegion / <pallattu-toast>',
            signature: '@pallattu/ui/toast',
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
        apiTable: [
          {
            name: 'PallattuKanban / <pallattu-kanban>',
            signature: 'new PallattuKanban(el, options)',
            description: 'Interactive controller and SSR-safe Custom Element supporting moveCard(), toggleColumn(), undo(), redo(), update(), and destroy().',
          },
          {
            name: 'renderKanbanHtml(spec)',
            signature: '(spec: UiKanbanSpec) => string',
            description: 'Generates SSR-ready board HTML with polite live region, WIP count badges, drag handles, and optional POST moveFormAction forms.',
          },
          {
            name: 'createKanbanState / moveKanbanCard / canMoveKanbanCard',
            signature: '@pallattu/ui/kanban',
            description: 'Pure zero-DOM state helpers enforcing wipLimit, allowedTransitions, and intra-column index ordering.',
          },
          {
            name: 'validateKanbanSpec / KanbanHistoryStack',
            signature: '@pallattu/ui/kanban',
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
        apiTable: [
          {
            name: 'PallattuCalendar / <pallattu-calendar>',
            signature: 'new PallattuCalendar(el, options)',
            description: 'Interactive controller and SSR-safe Custom Element exposing setView(), navigate(), goToToday(), selectDate(), rescheduleEvent(), shiftEvent(), and destroy().',
          },
          {
            name: 'renderCalendarHtml / renderCalendarAgendaHtml',
            signature: '@pallattu/ui/calendar',
            description: 'Generates SSR-ready ARIA grid markup for month view and accessible semantic cards for week, day, and agenda views.',
          },
          {
            name: 'addCalendarDays / addCalendarMonths / buildMonthGrid / getEventsForDate',
            signature: '@pallattu/ui/calendar',
            description: 'Zero-DOM UTC calendar date math and month/week/agenda layout builders with leap-year month-end clamping.',
          },
          {
            name: 'rescheduleCalendarEvent / validateCalendarSpec',
            signature: '@pallattu/ui/calendar',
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
        apiTable: [
          {
            name: 'renderTimelineHtml / PallattuTimeline / <pallattu-timeline>',
            signature: '@pallattu/ui/timeline',
            description: 'Category-filterable, date-grouped activity timeline with filterTimelineItems(), groupTimelineByDate(), and validateTimelineSpec().',
          },
          {
            name: 'renderCommandHtml / PallattuCommand / <pallattu-command>',
            signature: '@pallattu/ui/command',
            description: 'Native <dialog> combobox command palette with scoreCommandMatch(), filterCommandItems(), IME-safe Enter, and optional Cmd/Ctrl+K.',
          },
          {
            name: 'renderSplitPaneHtml / PallattuSplitPane / <pallattu-split-pane>',
            signature: '@pallattu/ui/split-pane',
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
        apiTable: [
          {
            name: 'renderDatePickerHtml / PallattuDatePicker / <pallattu-date-picker>',
            signature: '@pallattu/ui/date-picker',
            description: 'Single/range UTC picker with resolveDatePreset(), normalizeDateRange(), isDateInBounds(), and keyboard grid navigation.',
          },
          {
            name: 'renderComboboxHtml / PallattuCombobox / <pallattu-combobox>',
            signature: '@pallattu/ui/combobox',
            description: 'Virtualized listbox & chip multi-select with computeVirtualWindow(), filterComboboxOptions(), and AbortController loadOptions.',
          },
          {
            name: 'renderTreeHtml / PallattuTree / <pallattu-tree>',
            signature: '@pallattu/ui/tree',
            description: 'Virtualized WAI-ARIA TreeView with flattenVisibleTree(), collectBranchIds(), typeahead, and RTL-aware Arrow navigation.',
          },
        ],
      },
    ],
  },
];
