import type { DocPage } from './docs-types.js';

interface ProductA11yGuideSpec {
  id: string;
  productTitle: string;
  pkg: string;
  summary: string;
  semantics: string[];
  keyboardRows: string[][];
  contrastNotes: string[];
  hostRows: string[][];
  exampleCode: string;
}

const GUIDE_SPECS: ProductA11yGuideSpec[] = [
  {
    id: 'studio-accessibility',
    productTitle: 'Studio (@pallattu/deck)',
    pkg: '@pallattu/deck',
    summary:
      'WCAG 2.2 Level AA engineering standards for Pallattu Deck covering keyboard and single-pointer dashboard editing, focus restoration, live save announcements, and light/dark theme contrast.',
    semantics: [
      'Dashboards organize toolbars, cross-filter pills, page tabs, and widget regions with native controls and explicit ARIA landmarks.',
      'Dashboard edits record atomic undo/redo snapshots without disturbing cross-filter focus, and autosave coordinators surface failures cleanly for polite live announcements.',
    ],
    keyboardRows: [
      ['Dashboard Toolbar & Pages', 'Tab, Enter, Space', 'Cycles Edit/View mode, undo/redo, bookmarks, and multi-page tabs.'],
      ['Edit Mode Widget Move/Resize', 'Arrow keys, Single-pointer buttons', 'Moves and resizes selected widgets deterministically without requiring Pointer dragging.'],
      ['Inspector & Filter Drawers', 'Tab, Esc', 'Moves across properties and restores trigger focus on close.'],
    ],
    contrastNotes: [
      'Supplied light and dark --pd-* token palettes clear >= 4.5:1 body text contrast and >= 3:1 border/focus ring contrast.',
      'Reduced motion is respected when widgets reflow during compaction or page switches.',
    ],
    hostRows: [
      ['Accessible Widget Titles', 'Set clear title and ariaLabel metadata on dashboard widgets and custom plugins.'],
      ['Durable Error Announcements', 'Surface failed onSave responses through clear live status feedback.'],
    ],
    exampleCode: `import { PallattuDeck } from '@pallattu/deck';

const deck = new PallattuDeck({
  theme: 'light',
  mode: 'edit',
  datasets: [{ id: 'orders', rows }],
  onSaveError: (err) => announceStatus(\`Save failed: \${err.message}\`),
}).mount('#deck-mount');`,
  },
  {
    id: 'table-accessibility',
    productTitle: 'Table (@pallattu/table)',
    pkg: '@pallattu/table',
    summary:
      'WCAG 2.2 Level AA standards for @pallattu/table covering ARIA grid navigation, virtualized focus stability, sort/filter states, and keyboard inline editing.',
    semantics: [
      'Exposes role="grid", row/column counts, aria-sort on sorted headers, and preserved keyboard focus even when virtualized rows mount or recycle.',
      'Column filter popovers, pinned header menus, and inline cell editors include explicit accessible names and validation errors.',
    ],
    keyboardRows: [
      ['Grid Cell Navigation', 'ArrowUp / Down / Left / Right, Home, End', 'Navigates cells and smoothly scrolls virtualized rows and wide columns into view.'],
      ['Inline Editing & Recovery', 'Enter / F2, Esc', 'Opens cell editor, commits validated values, or cancels back to the cell.'],
      ['Header Menus & Filters', 'Enter, Space, Arrow keys, Esc', 'Opens column action and filter popovers and restores focus on dismissal.'],
    ],
    contrastNotes: [
      'Pinned headers, selection ranges, and focus rings maintain >= 4.5:1 text contrast and >= 3:1 outline contrast in light and dark themes.',
      'Horizontal and vertical scrolling keeps surrounding toolbars reflowing cleanly at narrow widths.',
    ],
    hostRows: [
      ['Descriptive Column Labels', 'Provide unambiguous column.label values for every column including custom formatters.'],
      ['Custom Editor Labels', 'Ensure custom DOM cell renderers preserve visible text or aria-label attributes.'],
    ],
    exampleCode: `import { PallattuTable } from '@pallattu/table';

new PallattuTable('#table-host', {
  rows,
  columns: [
    { key: 'account', label: 'Account', sortable: true },
    { key: 'arr', label: 'Annual Revenue', type: 'currency', editable: true },
  ],
  searchable: true,
});`,
  },
  {
    id: 'charts-accessibility',
    productTitle: 'Charts (@pallattu/charts)',
    pkg: '@pallattu/charts',
    summary:
      'WCAG 2.2 Level AA standards for @pallattu/charts covering accessible SVG names and summaries, keyboard point inspection, and non-color visual distinctions.',
    semantics: [
      'Every SVG root exposes role="img" and an accessible aria-label describing the chart type, metrics, and datum counts.',
      'Series legends render native toggle buttons and pair color palettes with distinct markers, shapes, or direct value labels.',
    ],
    keyboardRows: [
      ['Plot Point Exploration', 'ArrowLeft / ArrowRight', 'Moves focus through data points and announces series/value readouts without hover.'],
      ['Selection & Filtering', 'Enter, Space', 'Toggles point selection or cross-filters linked tables and dashboards.'],
      ['Legend & Zoom Controls', 'Tab, +, -, Esc', 'Toggles series visibility and adjusts zoom/brush state by keyboard.'],
    ],
    contrastNotes: [
      'Axis ticks, gridlines, annotations, and canvas overlays maintain >= 4.5:1 text and >= 3:1 graphic contrast in light and dark themes.',
    ],
    hostRows: [
      ['Units & Formatting', 'Configure axis.valueFormat or y2Axis.valueFormat so numeric values are unambiguous.'],
      ['Tabular Companion', 'Provide a downloadable CSV or paired table view for dense multi-series reports.'],
    ],
    exampleCode: `import { PallattuChart } from '@pallattu/charts';

new PallattuChart('#chart-host', {
  type: 'bar',
  xField: 'quarter',
  yField: 'revenue',
  valueFormat: 'currency',
  data,
});`,
  },
  {
    id: 'ingest-accessibility',
    productTitle: 'Ingest (@pallattu/ingest)',
    pkg: '@pallattu/ingest',
    summary:
      'WCAG 2.2 Level AA standards for @pallattu/ingest covering native file triggers, labelled column-mapping selects, validation feedback, and keyboard step review.',
    semantics: [
      'Associates every mapped file column with its target schema field via explicit labels and clear validation counts.',
    ],
    keyboardRows: [
      ['Upload & Mapping', 'Tab, Enter, Space', 'Triggers the native file picker and maps uploaded columns with keyboard selects.'],
      ['Validation Inspection', 'Tab, Arrow keys', 'Moves across invalid cell alerts and commit confirmation controls.'],
    ],
    contrastNotes: [
      'Validation states pair error/warning icons and explicit issue text with high-contrast borders.',
    ],
    hostRows: [
      ['Field Validation Messages', 'Provide clear required, type, and pattern constraints on IngestSchema fields.'],
    ],
    exampleCode: `import { PallattuIngestWizard } from '@pallattu/ingest';

new PallattuIngestWizard('#ingest-host', {
  schema: { fields: [{ key: 'email', type: 'string', required: true }] },
});`,
  },
  {
    id: 'schedule-accessibility',
    productTitle: 'Schedule (@pallattu/schedule)',
    pkg: '@pallattu/schedule',
    summary:
      'WCAG 2.2 Level AA standards for @pallattu/schedule covering chronological timeline traversal, critical-path markers, and non-color dependency indicators.',
    semantics: [
      'Resource rows and task bars expose task names, start/end dates, duration, and completion percentages.',
    ],
    keyboardRows: [
      ['Lane & Task Focus', 'Tab, Arrow keys, Enter', 'Steps through timeline tasks and inspects details without pointer hovering.'],
      ['Scale Controls', 'Tab, Space / Enter', 'Switches Day/Week/Month/Quarter zoom granularity.'],
    ],
    contrastNotes: [
      'Dependency connectors, baseline bars, and today markers meet >= 3:1 contrast in light and dark themes.',
    ],
    hostRows: [
      ['Keyboard Rescheduling Form', 'Offer a structured inspector or dialog form if users edit task dates.'],
    ],
    exampleCode: `import { PallattuSchedule } from '@pallattu/schedule';

new PallattuSchedule('#schedule-host', {
  resources: [{ id: 'r1', label: 'Core Engineering' }],
  tasks,
});`,
  },
  {
    id: 'flow-accessibility',
    productTitle: 'Flow (@pallattu/flow)',
    pkg: '@pallattu/flow',
    summary:
      'WCAG 2.2 Level AA standards for @pallattu/flow covering accessible canvas navigation, keyboard shape insertion, arrow-key node movement, and Flow DSL parity.',
    semantics: [
      'Every toolbar trigger, palette shape, minimap toggle, and canvas node carries explicit accessible labels.',
      'The synchronized Flow DSL pane provides a full text-based, keyboard and screen-reader editable equivalent of visual graphs.',
    ],
    keyboardRows: [
      ['Palette Insertion', 'Tab, Enter', 'Focuses a palette item and inserts it cleanly at the viewport center.'],
      ['Canvas Node Movement', 'Arrow keys, Shift+Arrow', 'Moves selected nodes deterministically in world units without pointer drag.'],
      ['Undo / Redo / Delete', 'Cmd/Ctrl+Z, Delete, Esc', 'Reverts edits, deletes selected elements, or clears selection cleanly.'],
    ],
    contrastNotes: [
      'Nodes, connectors, selection outlines, and grid markers satisfy WCAG AA contrast across light and dark themes.',
    ],
    hostRows: [
      ['Descriptive Node & Edge Labels', 'Provide meaningful text labels rather than distinguishing steps by color alone.'],
    ],
    exampleCode: `import { PallattuFlowEditor } from '@pallattu/flow/editor';

new PallattuFlowEditor('#flow-host', {
  theme: 'light',
  editable: true,
  snapToGrid: true,
});`,
  },
  {
    id: 'query-accessibility',
    productTitle: 'Query (@pallattu/query)',
    pkg: '@pallattu/query',
    summary:
      'WCAG 2.2 Level AA standards for @pallattu/query covering labelled rule inputs, combinator semantics, and responsive group wrapping.',
    semantics: [
      'Field selectors, operator controls, and condition values maintain clear row-scoped labels and group announcements.',
    ],
    keyboardRows: [
      ['Rule Navigation', 'Tab, Shift+Tab', 'Cycles through combinator toggles, field/operator selects, and rule values.'],
      ['Group & Rule Actions', 'Enter, Space', 'Adds rules/groups or removes focused rules in sequence.'],
    ],
    contrastNotes: [
      'Combinator badges and group nesting rails maintain clear contrast and wrap cleanly on mobile viewports.',
    ],
    hostRows: [
      ['Meaningful Field Names', 'Supply human-readable labels and value hints on query schema fields.'],
    ],
    exampleCode: `import { PallattuQueryBuilder } from '@pallattu/query';

new PallattuQueryBuilder('#query-host', {
  fields: [{ name: 'region', label: 'Region', type: 'string' }],
});`,
  },
  {
    id: 'diff-accessibility',
    productTitle: 'Diff (@pallattu/diff)',
    pkg: '@pallattu/diff',
    summary:
      'WCAG 2.2 Level AA standards for @pallattu/diff covering explicit change markers beyond color, keyboard approval actions, and readable contrast.',
    semantics: [
      'Every diff cell and field pairs change symbols (+, -, Changed) with semantic contrast.',
    ],
    keyboardRows: [
      ['Approval Controls', 'Tab, Enter, Space', 'Moves through change rows and toggles accept/reject decisions cleanly.'],
    ],
    contrastNotes: [
      'Light and dark diff highlight tokens preserve >= 4.5:1 foreground contrast across added and removed values.',
    ],
    hostRows: [
      ['Announcement on Apply', 'Announce decision counts and conflict summaries when committing reviews.'],
    ],
    exampleCode: `import { PallattuDiffViewer } from '@pallattu/diff';

new PallattuDiffViewer('#diff-host', {
  before,
  after,
  allowReviewDecisions: true,
});`,
  },
  {
    id: 'forms-accessibility',
    productTitle: 'Forms (@pallattu/forms)',
    pkg: '@pallattu/forms',
    summary:
      'WCAG 2.2 Level AA standards for @pallattu/forms covering native label bindings, inline error summaries, aria-invalid states, and wizard step focus management.',
    semantics: [
      'Associates labels, descriptions, and validation messages programmatically with every form control and links failed validation summaries directly to invalid inputs.',
    ],
    keyboardRows: [
      ['Form Fields & Controls', 'Tab, Shift+Tab', 'Navigates step fields, conditional sections, and navigation buttons.'],
      ['Error Summary Jump', 'Enter (on error link)', 'Moves keyboard focus directly to the referenced invalid input.'],
    ],
    contrastNotes: [
      'Focus outlines, error hints, and stepper progress meet >= 4.5:1 text and >= 3:1 border contrast in both themes.',
    ],
    hostRows: [
      ['Actionable Validation Text', 'Write clear corrective error messages indicating how to resolve invalid input.'],
    ],
    exampleCode: `import { PallattuForm } from '@pallattu/forms';

new PallattuForm('#form-host', {
  schema: { title: 'Request Access', fields },
});`,
  },
];

export const PRODUCT_A11Y_DOC_PAGES: DocPage[] = GUIDE_SPECS.map((spec) => ({
  id: spec.id,
  title: `${spec.productTitle.split(' ')[0]} Accessibility (WCAG 2.2 AA)`,
  category: 'Accessibility',
  parentTitle: spec.productTitle,
  summary: spec.summary,
  highlights: [
    'WCAG 2.2 Level AA target',
    'Keyboard & single-pointer parity',
    'Light & dark contrast >= 4.5:1',
    'Live status announcements',
  ],
  keywords: ['accessibility', 'a11y', 'wcag', 'keyboard', 'aria', 'contrast', spec.pkg, spec.id],
  sections: [
    {
      id: `${spec.id}-semantics`,
      heading: 'Conformance Target & Semantics',
      paragraphs: spec.semantics,
    },
    {
      id: `${spec.id}-keyboard`,
      heading: 'Keyboard & Pointer Interaction',
      table: {
        headers: ['Task / Control', 'Keys', 'Expected Behavior'],
        rows: spec.keyboardRows,
      },
    },
    {
      id: `${spec.id}-contrast`,
      heading: 'Contrast, Motion & Reflow',
      paragraphs: spec.contrastNotes,
    },
    {
      id: `${spec.id}-host`,
      heading: 'Host Responsibilities',
      table: {
        headers: ['Area', 'Host Guidance'],
        rows: spec.hostRows,
      },
    },
    {
      id: `${spec.id}-example`,
      heading: 'Accessible Setup Example',
      paragraphs: ['Configure labels, formatting, and error callbacks cleanly on initialization:'],
      code: {
        label: 'TypeScript',
        language: 'ts',
        content: spec.exampleCode,
      },
    },
  ],
}));
