import { UI_COMPONENT_A11Y_DOCS, type UiComponentA11yDoc } from './ui-a11y-docs.js';

const DEFAULT_PRODUCT_A11Y: Record<string, UiComponentA11yDoc> = {
  studio: {
    summary:
      'WCAG 2.2 AA embeddable analytics studio pairing keyboard widget navigation, single-pointer move/resize alternatives, and polite live announcements.',
    semantics: [
      'Uses regional landmarks for top toolbar, filter bar, and dashboard grid tiles.',
      'Interactive edit handles, resize controls, and undo/redo actions expose explicit accessible names and state announcements.',
    ],
    keyboard: [
      { key: 'Tab / Shift+Tab', action: 'Moves focus across toolbar actions, filter inputs, widget headers, and interactive chart/grid elements.' },
      { key: 'Arrow keys (edit mode)', action: 'Moves or resizes the focused widget using single-step keyboard controls without dragging.' },
      { key: 'Escape', action: 'Closes open inspector drawers, menus, or active cross-filter popovers cleanly.' },
    ],
    visualAndMotion: [
      'Maintains >= 4.5:1 text contrast and >= 3:1 focus ring contrast across both supplied light and dark themes.',
      'Honors prefers-reduced-motion during layout compaction and panel transitions.',
    ],
    hostResponsibilities: [
      'Ensure custom widgets mounted inside Studio expose clear headings, keyboard controls, and contrast-compliant colors.',
      'Announce host save errors or permission failures through onSaveError or host status alerts.',
    ],
  },
  table: {
    summary:
      'Virtualized ARIA grid with full keyboard cell traversal, accessible column sort and filter popovers, and keyboard-recoverable inline editing.',
    semantics: [
      'Exposes role="grid", aria-rowcount, aria-colcount, aria-sort on sorted column headers, and row/col indices across virtualized blocks.',
      'Inline editors keep explicit labels, validation messages, and live announcement text when saves fail or roll back.',
    ],
    keyboard: [
      { key: 'Arrow keys', action: 'Navigates cells and automatically scrolls virtualized off-screen rows and columns into view.' },
      { key: 'Enter / F2', action: 'Enters inline cell edit mode on editable columns and commits the pending edit.' },
      { key: 'Escape', action: 'Cancels the active cell edit and restores previous cell value and focus.' },
      { key: 'Space / Shift+Space', action: 'Toggles row selection or extends cell range selection without pointer drag.' },
    ],
    visualAndMotion: [
      'Focus outlines stay visible and unobscured even across pinned left/right columns and sticky headers.',
      'Cleared for >= 4.5:1 text contrast and forced-colors visibility in both light and dark modes.',
    ],
    hostResponsibilities: [
      'Provide concise column labels and ensure custom cell renderers expose text alternatives for icons or badges.',
      'Include accessible validation feedback text when returning asynchronous save rejections.',
    ],
  },
  charts: {
    summary:
      'Native SVG charts and KPI cards exposing role="img" summaries, keyboard datum navigation, and non-color patterns/labels.',
    semantics: [
      'Every SVG root carries role="img" with an accessible title/summary describing chart type, series, and datum count.',
      'Legend items use native interactive buttons with aria-pressed states to toggle series visibility without losing focus.',
    ],
    keyboard: [
      { key: 'Tab', action: 'Moves focus between chart plot canvas, interactive legend toggles, zoom controls, and linked tables.' },
      { key: 'ArrowLeft / ArrowRight', action: 'Steps sequentially across data points, surfacing tooltip values for screen readers and keyboard users.' },
      { key: 'Enter / Space', action: 'Selects or cross-filters the focused data point or toggles a focused legend series.' },
    ],
    visualAndMotion: [
      'Series distinguish categories via labels, shapes, markers, or stroke styles in addition to color palettes.',
      'Text labels, axis ticks, and threshold annotations preserve >= 4.5:1 contrast in light and dark themes.',
    ],
    hostResponsibilities: [
      'Provide meaningful chart titles, axis units, and valueFormat settings so numeric values read unambiguously.',
      'Include a companion table or CSV/text summary when presenting dense analytical datasets.',
    ],
  },
  transport: {
    summary:
      'Headless fetch middleware and streaming helpers designed so UI hosts can surface deterministic loading, retry, and error states.',
    semantics: [
      'Exposes explicit fetch phase telemetry (loading, cached, retrying, aborted, error) for ARIA live regions and status banners.',
    ],
    keyboard: [
      { key: 'Tab / Enter', action: 'Focuses and activates host retry or stream cancel buttons wired to AbortController.' },
    ],
    visualAndMotion: [
      'Does not inject visual chrome directly; supports deterministic cancellation for user-controlled loading indicators.',
    ],
    hostResponsibilities: [
      'Map transport failures and retry countdowns into polite status messages or alert banners.',
    ],
  },
  ingest: {
    summary:
      'Step-by-step CSV, TSV, and XLSX import wizard with labelled schema mapping selects, validation summaries, and focus management.',
    semantics: [
      'File dropzone wraps a native file input and labelled upload button; mapping dropdowns associate column headers cleanly with target fields.',
      'Validation issue tables report row/column context and actionable messages rather than relying on color alone.',
    ],
    keyboard: [
      { key: 'Tab / Shift+Tab', action: 'Navigates file picker, field mapping selects, preview table, and commit buttons.' },
      { key: 'Enter / Space', action: 'Opens system file chooser on the dropzone trigger or submits valid import steps.' },
    ],
    visualAndMotion: [
      'Error, warning, and valid mapping statuses pair icons and explicit badges with color tokens.',
      'Wizard controls wrap cleanly at narrow mobile viewports and high text zoom.',
    ],
    hostResponsibilities: [
      'Supply clear field descriptions and human-readable validation constraints on your schema fields.',
    ],
  },
  schedule: {
    summary:
      'Interactive resource timeline and Gantt chart providing keyboard task navigation alongside pointer drag/resize scheduling.',
    semantics: [
      'Resource lanes and task bars expose start/end date ranges, progress percentage, and dependency state.',
      'Zoom scale switchers use native controls with explicit active states.',
    ],
    keyboard: [
      { key: 'Tab / Arrow keys', action: 'Traverses resource lanes and scheduled task bars in chronological order.' },
      { key: 'Enter / Space', action: 'Activates or inspects the focused task item.' },
    ],
    visualAndMotion: [
      'Dependency links, critical-path markers, and today indicators maintain >= 3:1 non-text contrast in light and dark themes.',
      'Zoom transitions respect prefers-reduced-motion.',
    ],
    hostResponsibilities: [
      'Provide keyboard/inspector forms alongside the chart if end-users reschedule or reassign tasks.',
    ],
  },
  flow: {
    summary:
      'SVG flow canvas and visual diagram editor pairing keyboard node movement, ARIA toolbar labels, and text-based DSL parity.',
    semantics: [
      'Exposes semantic node labels, edge labels, and an editable Flow DSL representation alongside visual SVG rendering.',
      'Toolbar controls, zoom buttons, palette items, and fullscreen toggles carry explicit accessible labels.',
    ],
    keyboard: [
      { key: 'Tab / Arrow keys', action: 'Navigates toolbar controls, palette shapes, and moves selected canvas nodes.' },
      { key: 'Enter', action: 'Inserts the focused palette shape onto the canvas at the current viewport center.' },
      { key: 'Delete / Backspace', action: 'Removes selected editable nodes or edges (recording an undo snapshot).' },
    ],
    visualAndMotion: [
      'Selection rings, edge arrows, and swimlane borders meet >= 3:1 contrast against light and dark canvas backgrounds.',
      'DSL view offers a full keyboard and screen-reader editable equivalent of visual diagrams.',
    ],
    hostResponsibilities: [
      'Supply clear node and edge labels; avoid encoding meaning solely via node color.',
    ],
  },
  query: {
    summary:
      'Structured visual rule builder using native accessible inputs, labelled group combinators (AND/OR), and live rule summaries.',
    semantics: [
      'Field selector, operator selector, value input, and remove-rule triggers carry explicit labels referencing their rule row.',
      'Nested groups announce hierarchy depth and logical combinator state.',
    ],
    keyboard: [
      { key: 'Tab / Shift+Tab', action: 'Moves across combinator toggles, field/operator/value controls, and add/remove buttons.' },
      { key: 'Enter / Space', action: 'Adds rules or groups, removes rules, and switches AND/OR combinators.' },
    ],
    visualAndMotion: [
      'Group indentation lines and rule validation errors preserve crisp contrast at narrow widths and 200% zoom.',
    ],
    hostResponsibilities: [
      'Ensure field option labels and custom value editors maintain clear accessible names.',
    ],
  },
  diff: {
    summary:
      'Structured record and table diff viewer combining explicit Added/Removed/Changed labels with accessible accept/reject buttons.',
    semantics: [
      'Never relies on red/green shading alone: pairs explicit text labels/badges (+, -, Changed) with semantic contrast.',
      'Review decision controls expose unambiguous accessible names referencing the target field or row.',
    ],
    keyboard: [
      { key: 'Tab / Enter / Space', action: 'Focuses diff view toggles and individual accept/reject approval actions.' },
    ],
    visualAndMotion: [
      'Light and dark diff highlight surfaces guarantee >= 4.5:1 text contrast on all changed values.',
    ],
    hostResponsibilities: [
      'Supply descriptive field names and announce bulk approval outcomes clearly.',
    ],
  },
  forms: {
    summary:
      'Accessible multi-step forms with native label/input associations, inline error summaries, and keyboard step progression.',
    semantics: [
      'Every input binds a visible <label> via matching id/for attributes, aria-describedby hints, and aria-invalid on errors.',
      'Error summary links jump directly to invalid fields on failed submission.',
    ],
    keyboard: [
      { key: 'Tab / Shift+Tab', action: 'Moves sequentially through fields, validation summaries, and Back/Next/Submit buttons.' },
      { key: 'Enter', action: 'Submits single-line form steps or activates focused step controls.' },
    ],
    visualAndMotion: [
      'Focus rings, error borders, and required indicators meet WCAG 2.2 AA contrast in both themes.',
    ],
    hostResponsibilities: [
      'Keep field labels clear and provide specific recovery instructions inside validation messages.',
    ],
  },
  export: {
    summary:
      'Client-side PPTX/PDF/PNG export panel with labelled format selectors, progress status updates, and native dialog controls.',
    semantics: [
      'Format radios/selects and export trigger buttons use native semantics paired with an aria-live completion/error status region.',
    ],
    keyboard: [
      { key: 'Tab / Enter / Space', action: 'Navigates format options, orientation controls, and downloads the generated file.' },
    ],
    visualAndMotion: [
      'Focus indicators and progress badges maintain >= 4.5:1 contrast in light and dark mode.',
    ],
    hostResponsibilities: [
      'Ensure embedded custom charts or tables provide readable titles before exporting documents.',
    ],
  },
  layout: {
    summary:
      'Grid layout math and Pointer Events drag/resize controller engineered with keyboard arrow nudge and single-pointer alternatives.',
    semantics: [
      'Exposes explicit item bounds and collision resolution hooks so hosts can offer keyboard move/resize alongside pointer dragging.',
    ],
    keyboard: [
      { key: 'Arrow keys (on handle)', action: 'Moves or resizes the focused grid item by deterministic column/row steps.' },
      { key: 'Escape', action: 'Cancels an active drag/resize operation and restores original item placement.' },
    ],
    visualAndMotion: [
      'Drag placeholders and drop previews preserve clear boundary contrast against background grid tracks.',
    ],
    hostResponsibilities: [
      'Wire move/resize buttons or keyboard step shortcuts alongside Pointer Events dragging for full keyboard parity.',
    ],
  },
};

const MOUNT_A11Y_OVERRIDES: Record<string, Partial<UiComponentA11yDoc>> = {
  'standalone-flow-editor': {
    summary:
      'Full interactive visual flow editor with ARIA toolbars, keyboard palette insertion (Enter), node arrow-key nudge, undo/redo, and synchronized Flow DSL pane.',
  },
  'standalone-flow-markdown': {
    summary:
      'Renders Markdown fenced Flow blocks into accessible SVGs with role="img", titles, and keyboard pan/zoom/DSL inspection.',
  },
  'standalone-ingest-headless': {
    summary:
      'Headless streaming CSV/TSV/XLSX parser and schema validator providing structured per-row validation issues for host UI announcements.',
  },
  'standalone-point-selection': {
    summary:
      'Supports pointer freehand lasso plus full keyboard point traversal and Spacebar selection toggling.',
  },
  'standalone-canvas-plot': {
    summary:
      'Hybrid HiDPI <canvas> plot layer paired with accessible SVG axes, keyboard Arrow/Enter point inspection, and live selection readouts.',
  },
};

export function getComponentA11yDoc(product: string, mountId: string): UiComponentA11yDoc {
  if (product === 'ui' && UI_COMPONENT_A11Y_DOCS[mountId]) {
    return UI_COMPONENT_A11Y_DOCS[mountId]!;
  }
  const base = DEFAULT_PRODUCT_A11Y[product] ?? DEFAULT_PRODUCT_A11Y.studio!;
  const override = MOUNT_A11Y_OVERRIDES[mountId];
  return override ? { ...base, ...override } : base;
}
