export interface UiA11yKeyBinding {
  key: string;
  action: string;
}

export interface UiComponentA11yDoc {
  summary: string;
  semantics: string[];
  keyboard: UiA11yKeyBinding[];
  visualAndMotion: string[];
  hostResponsibilities: string[];
}

export const UI_COMPONENT_A11Y_DOCS: Record<string, UiComponentA11yDoc> = {
  'standalone-ui-tokens': {
    summary:
      'Design token bridge emitting WCAG 2.2 AA light and dark palettes with sanitized CSS variable values and >= 4.5:1 foreground/surface contrast.',
    semantics: [
      'Generates :root and [data-theme="dark"] custom property blocks cleanly without leaking unsafe CSS fragments.',
    ],
    keyboard: [
      { key: 'Tab', action: 'Moves across palette preset toggles and focusable preview controls.' },
    ],
    visualAndMotion: [
      'Every default light and dark token pair clears >= 4.5:1 contrast for body text and >= 3:1 for focus rings and UI borders.',
      'Focus ring tokens (--pd-accent / --pui-focus) adapt cleanly in high-contrast dark palettes.',
    ],
    hostResponsibilities: [
      'Ensure custom host accent colors preserve >= 4.5:1 contrast with accentText.',
      'Include scoped focus styles when rendering custom host widgets.',
    ],
  },
  'standalone-ui-stat-strip': {
    summary:
      'Responsive KPI strip pairing semantic metric labels with directional trend icons and visually hidden delta context.',
    semantics: [
      'Exposes explicit metric labels and non-color trend markers with screen-reader direction text.',
      'Optional clickable stat tiles render as native semantic links with visible focus outlines.',
    ],
    keyboard: [
      { key: 'Tab', action: 'Focuses clickable stat links in reading order.' },
    ],
    visualAndMotion: [
      'Trend icons combine shape and text direction alongside tone colors.',
      'Metric values and deltas clear >= 4.5:1 contrast in both light and dark modes.',
    ],
    hostResponsibilities: [
      'Supply clear unit formatting and non-ambiguous delta comparisons.',
    ],
  },
  'standalone-ui-badge': {
    summary:
      'Subtle, solid, and outline status pills pairing semantic color tokens with optional icons and accessible text contrast.',
    semantics: [
      'Renders concise inline status text without hijacking interactive button or link roles.',
    ],
    keyboard: [
      { key: 'N/A', action: 'Static inline status badge; stays non-focusable unless embedded inside a button or link.' },
    ],
    visualAndMotion: [
      'Outline and solid variants maintain crisp border and text contrast in forced-colors mode.',
      'Status icons reinforce meaning beyond color alone.',
    ],
    hostResponsibilities: [
      'Keep badge text brief and avoid relying on color without a label or icon.',
    ],
  },
  'standalone-ui-callout': {
    summary:
      'Role-aware status and warning callouts mapping urgency cleanly to status/alert semantics without stealing focus.',
    semantics: [
      'Info and success callouts use role="status"; warnings and errors use role="alert".',
      'Action controls render native <button> or <a> elements with sanitized URLs.',
    ],
    keyboard: [
      { key: 'Tab', action: 'Moves focus directly to optional callout action triggers.' },
      { key: 'Enter / Space', action: 'Activates focused callout action buttons.' },
    ],
    visualAndMotion: [
      'Tone borders, background surfaces, and status icons ensure forced-colors readability.',
    ],
    hostResponsibilities: [
      'Reserve danger callout tone for genuine failures requiring immediate awareness.',
    ],
  },
  'standalone-ui-card-grid': {
    summary:
      'Structured inventory and summary cards using semantic heading hierarchies, <dl> metadata pairs, and progressive native actions.',
    semantics: [
      'Each card groups metadata cleanly with <dl>, <dt>, and <dd> tags.',
      'Primary card links use safeHref() sanitized anchors; secondary buttons remain distinct targets.',
    ],
    keyboard: [
      { key: 'Tab', action: 'Moves across card title links and card action buttons in visual order.' },
      { key: 'Enter / Space', action: 'Navigates links (Enter) or triggers action buttons (Enter or Space).' },
    ],
    visualAndMotion: [
      'Card grid reflows smoothly into single-column cards at narrow viewports.',
      'Visible hover and focus borders clear contrast checks in light and dark themes.',
    ],
    hostResponsibilities: [
      'Keep action button labels unique per card when multiple actions appear (for example via aria-label).',
    ],
  },
  'standalone-ui-empty-state': {
    summary:
      'Zero-data placeholder presenting clear diagnostic messaging, recovery actions, and optional help links in reading order.',
    semantics: [
      'Pairs a concise heading and descriptive copy with native primary/secondary action controls.',
    ],
    keyboard: [
      { key: 'Tab', action: 'Focuses the primary CTA button and secondary link.' },
      { key: 'Enter / Space', action: 'Activates the recovery action.' },
    ],
    visualAndMotion: [
      'Decorative icons carry aria-hidden="true" so screen readers focus on actionable copy.',
    ],
    hostResponsibilities: [
      'Explain why content is empty and what step fills or restores it.',
    ],
  },
  'standalone-ui-skeleton': {
    summary:
      'Loading placeholder shapes marking busy regions with aria-busy="true" while automatically pausing shimmer under reduced motion.',
    semantics: [
      'Exposes aria-busy="true" and explicit loading aria-label so assistive technology announces pending state cleanly.',
    ],
    keyboard: [
      { key: 'N/A', action: 'Non-interactive placeholder while content loads.' },
    ],
    visualAndMotion: [
      'Shimmer animations disable automatically when prefers-reduced-motion: reduce is active.',
    ],
    hostResponsibilities: [
      'Remove the skeleton element and aria-busy state once content arrives.',
    ],
  },
  'standalone-ui-progress': {
    summary:
      'Linear, indeterminate, and circular SVG progress indicators exposing explicit ARIA progressbar states and text readouts.',
    semantics: [
      'Uses role="progressbar" with aria-valuenow, aria-valuemin, aria-valuemax, and aria-label (omits aria-valuenow when indeterminate).',
    ],
    keyboard: [
      { key: 'N/A', action: 'Non-interactive status display.' },
    ],
    visualAndMotion: [
      'Indeterminate pulse respects prefers-reduced-motion: reduce.',
      'Track and fill colors keep strong boundary contrast in both light and dark modes.',
    ],
    hostResponsibilities: [
      'Provide visible label text alongside numeric percentage progress when feasible.',
    ],
  },
  'standalone-ui-avatar': {
    summary:
      'Image and initials avatars with presence badges and accessible +N overflow crew stacks.',
    semantics: [
      'Renders img alt attributes for photo avatars and aria-label with full name and online/away/busy status for initials.',
    ],
    keyboard: [
      { key: 'Tab', action: 'Skips non-interactive avatars cleanly.' },
    ],
    visualAndMotion: [
      'Status rings pair crisp surface cutout borders with text/aria status rather than relying on dot color alone.',
    ],
    hostResponsibilities: [
      'Supply full user names or alt text on every avatar item.',
    ],
  },
  'standalone-ui-switch': {
    summary:
      'Native checkbox switch (<input type="checkbox" role="switch">) pairing crisp visual thumb transitions with helper text.',
    semantics: [
      'Associates visible label text and optional helper description cleanly via aria-describedby.',
    ],
    keyboard: [
      { key: 'Space', action: 'Toggles the focused Switch on or off.' },
      { key: 'Tab', action: 'Moves focus into and out of the native switch control.' },
    ],
    visualAndMotion: [
      'Combines thumb position, border outline, and accent fill for forced-colors clarity.',
      'Focus ring renders visibly around the switch track.',
    ],
    hostResponsibilities: [
      'Use positive phrasing describing what enabling the switch activates.',
    ],
  },
  'standalone-ui-description-list': {
    summary:
      'Responsive multi-column key-value list rendered as semantic <dl>, <dt>, and <dd> elements for rapid screen-reader scanning.',
    semantics: [
      'Uses native description list elements (<dl>, <dt>, <dd>) without breaking term-value associations in grid layout.',
    ],
    keyboard: [
      { key: 'Tab', action: 'Skips static metadata while reaching any embedded links.' },
    ],
    visualAndMotion: [
      'Striped row tints preserve >= 4.5:1 text contrast in both light and dark themes.',
    ],
    hostResponsibilities: [
      'Keep metadata terms brief and scannable.',
    ],
  },
  'standalone-ui-code-snippet': {
    summary:
      'Monospace code snippet block and inline copy chip with polite live-region copy confirmation.',
    semantics: [
      'Wraps code cleanly in <pre><code> and pairs the Copy button with an accessible label and polite status readout.',
    ],
    keyboard: [
      { key: 'Tab', action: 'Focuses the Copy button (and scrollable <pre> region when horizontally overflowing).' },
      { key: 'Enter / Space', action: 'Copies the snippet to the clipboard and updates the live announcement.' },
    ],
    visualAndMotion: [
      'Monospace surface and text preserve strong contrast in light and dark modes.',
    ],
    hostResponsibilities: [
      'Provide clean snippet labels describing the command or file shown.',
    ],
  },
  'standalone-ui-banner': {
    summary:
      'Full-width status or warning banner with accessible status/alert role mapping, safe action links, and predictable dismissal.',
    semantics: [
      'Uses role="status" for info/success announcements and role="alert" for warning/danger notices.',
      'Dismiss button carries explicit aria-label describing what banner is closed.',
    ],
    keyboard: [
      { key: 'Tab', action: 'Moves focus through action links and the Dismiss button.' },
      { key: 'Enter / Space', action: 'Activates banner actions or dismisses the banner.' },
    ],
    visualAndMotion: [
      'Pairs tone icons and borders with clear background contrast across themes.',
    ],
    hostResponsibilities: [
      'Restore focus cleanly to an adjacent landmark or restore trigger when dismissing.',
    ],
  },
  'standalone-ui-kbd': {
    summary:
      'Semantic <kbd> shortcut keycaps separating key combinations clearly with bordered pill contrast.',
    semantics: [
      'Uses native <kbd> elements grouped cleanly so screen readers read individual shortcut keys naturally.',
    ],
    keyboard: [
      { key: 'N/A', action: 'Static visual notation documenting keyboard shortcuts.' },
    ],
    visualAndMotion: [
      'Keycap borders and text maintain >= 4.5:1 contrast across both light and dark modes.',
    ],
    hostResponsibilities: [
      'Pair shortcut notation with plain text descriptions of each command.',
    ],
  },
  'standalone-ui-divider': {
    summary:
      'Horizontal and vertical content separators using semantic role="separator" and aria-orientation.',
    semantics: [
      'Renders role="separator" with aria-orientation="horizontal" or "vertical" and accessible section text when labeled.',
    ],
    keyboard: [
      { key: 'N/A', action: 'Structural non-interactive visual divider.' },
    ],
    visualAndMotion: [
      'Hairline border tokens stay subtle while keeping optional centered/left text high-contrast.',
    ],
    hostResponsibilities: [
      'Use heading elements for primary document sections rather than labeled dividers alone.',
    ],
  },
  'standalone-ui-tabs': {
    summary:
      'WAI-ARIA tabbed interface with focusgroup roving tabindex fallback, hidden="until-found" find-in-page sync, and a border-based selected indicator.',
    semantics: [
      'Tab strip uses role="tablist" with focusgroup="tablist nomemory" and role="tab" buttons.',
      'Panels use role="tabpanel" linked via aria-labelledby and hidden="until-found" when inactive.',
      'Native beforematch events switch the active tab automatically when browser Find in Page reveals content.',
    ],
    keyboard: [
      { key: 'ArrowRight / ArrowLeft', action: 'Moves selection/focus between tabs (flips automatically in RTL).' },
      { key: 'Home / End', action: 'Jumps directly to the first or last enabled tab.' },
      { key: 'Tab', action: 'Moves from the active tab directly into the active tabpanel content.' },
    ],
    visualAndMotion: [
      'Active tab indicator uses a 3px pseudo-element border-block-end so it stays visible in forced-colors mode.',
      'Hidden panels apply zero outer padding or borders so collapsed panels leave no layout gap.',
    ],
    hostResponsibilities: [
      'Set ariaLabel on the tablist to identify the tab group purpose.',
      'Use manual activation when switching tabs fetches remote data or shifts tall layouts.',
    ],
  },
  'standalone-ui-accordion': {
    summary:
      'Built on native <details> and <summary> elements for zero-JS resilience, progressive Expand/Collapse All syncing, and optional exclusive open mode.',
    semantics: [
      'Each disclosure header is a native <summary> button inside <details>, preserving native screen reader state.',
      'Summary text stays free of nested interactive elements so expanded/collapsed state stays unambiguous.',
    ],
    keyboard: [
      { key: 'Enter / Space', action: 'Toggles the focused <summary> disclosure open or closed.' },
      { key: 'Tab / Shift+Tab', action: 'Moves across summary headers and focusable elements inside open panels.' },
    ],
    visualAndMotion: [
      'Disclosure chevrons rotate smoothly only when prefers-reduced-motion is no-preference.',
      'Summary rows maintain at least a 36px pointer target and visible focus outline.',
    ],
    hostResponsibilities: [
      'Keep summary headings concise and scannable.',
      'Avoid exclusive single-open mode when users need to compare multiple sections side by side.',
    ],
  },
  'standalone-ui-stepper': {
    summary:
      'Horizontal and vertical multi-step progress tracker with aria-current="step" and distinct completion, active, and error icons.',
    semantics: [
      'Uses an ordered list (<ol>) inside a labeled navigation or group landmark.',
      'Active step exposes aria-current="step" alongside explicit completed, current, error, or upcoming labels.',
    ],
    keyboard: [
      { key: 'Tab', action: 'Focuses interactive clickable steps in sequential order.' },
      { key: 'Enter / Space', action: 'Selects an enabled clickable step and fires onStepClick.' },
    ],
    visualAndMotion: [
      'Completed and error states pair check and warning glyphs with borders so color is never the sole cue.',
      'Connector lines and numbers meet contrast thresholds in both light and dark themes.',
    ],
    hostResponsibilities: [
      'Mark unreached future steps as non-clickable or disabled until prerequisites pass.',
      'Move focus to the active step panel heading when advancing steps.',
    ],
  },
  'standalone-ui-breadcrumbs': {
    summary:
      'Navigation breadcrumb trail supporting automatic middle overflow expansion and aria-current="page" active semantics.',
    semantics: [
      'Wraps an ordered list (<ol>) inside <nav aria-label="Breadcrumb">, marking the active segment with aria-current="page".',
      'Overflow ellipsis renders a labeled button that expands hidden middle items in place.',
    ],
    keyboard: [
      { key: 'Tab', action: 'Moves across breadcrumb links and the overflow expansion button.' },
      { key: 'Enter / Space', action: 'Navigates focused links (Enter) or expands collapsed crumbs (Enter or Space).' },
    ],
    visualAndMotion: [
      'Link contrast and focus rings stay clearly visible in light and dark themes.',
    ],
    hostResponsibilities: [
      'Keep root/current segment titles concise to minimize wrapping on mobile viewports.',
    ],
  },
  'standalone-ui-pagination': {
    summary:
      'Accessible pagination bar with aria-current="page", previous/next/first/last buttons, and labeled page-size selection.',
    semantics: [
      'Marks the active page button with aria-current="page" and provides distinct descriptive aria-label text for each page.',
      'Pairs the page-size <select> control with an explicit label.',
    ],
    keyboard: [
      { key: 'Tab', action: 'Moves through First, Previous, page number buttons, Next, Last, and page-size selector.' },
      { key: 'Enter / Space', action: 'Switches to the focused page.' },
    ],
    visualAndMotion: [
      'Active page button pairs accent surface tokens, distinct border, and >= 4.5:1 ink contrast in both light and dark themes.',
      'Buttons wrap cleanly at narrow viewport widths.',
    ],
    hostResponsibilities: [
      'Give multiple pagination bars on one page distinct ariaLabel values.',
      'Move focus or announce page updates politely when fetching remote pages.',
    ],
  },
  'standalone-ui-app-shell': {
    summary:
      'Application frame with a skip-to-content link, sticky top bar, collapsible desktop rail, and inert-guarded mobile drawer.',
    semantics: [
      'Renders skip link first in DOM order pointing directly to <main id="...">.',
      'Desktop rail uses landmark navigation with aria-expanded on collapsible section groups.',
      'Mobile drawer applies inert and restores focus to the menu button when dismissed.',
    ],
    keyboard: [
      { key: 'Tab', action: 'Reveals the skip link first, then navigates header actions, rail links, and main content.' },
      { key: 'Escape', action: 'Closes the open mobile navigation drawer and restores trigger focus.' },
    ],
    visualAndMotion: [
      'Drawer backdrop and slide transitions respect prefers-reduced-motion: reduce.',
      'Maintains visible focus outlines on the collapsed icon-rail and mobile toggle button.',
    ],
    hostResponsibilities: [
      'Pass meaningful landmark labels when hosting multiple navigation lists.',
      'Ensure main content views keep a single top-level <h1>.',
    ],
  },
  'standalone-ui-split-pane': {
    summary:
      'Pointer-captured and keyboard-adjustable splitter separating two workbench panes with full ARIA separator value reporting.',
    semantics: [
      'Divider uses role="separator" with aria-orientation, aria-valuenow, aria-valuemin, and aria-valuemax.',
      'Primary/secondary panes expose clean landmark or region structure.',
    ],
    keyboard: [
      { key: 'ArrowLeft / ArrowRight', action: 'Resizes horizontal panes in 2% steps (10% with Shift).' },
      { key: 'ArrowUp / ArrowDown', action: 'Resizes vertical panes in 2% steps (10% with Shift).' },
      { key: 'Home / End', action: 'Collapses toward minimum or expands toward maximum bound.' },
    ],
    visualAndMotion: [
      'Separator handle enlarges visual grab feedback on hover and :focus-visible without relying on color alone.',
      'Respects min/max bounds so pane toolbars and focusable controls stay reachable at narrow widths.',
    ],
    hostResponsibilities: [
      'Supply a descriptive splitterLabel (for example "Resize sidebar and editor").',
      'Persist pane ratios carefully without hiding essential actions when collapsed.',
    ],
  },
  'standalone-ui-carousel': {
    summary:
      'Scroll-snap slide track with previous/next controls, 24px target slide markers, and polite screen-reader slide status updates.',
    semantics: [
      'Outer region uses role="region" with aria-roledescription="carousel" and descriptive aria-label.',
      'Each slide uses role="group" with aria-roledescription="slide" and "N of Total" position context.',
      'Live status node announces active slide index politely on control navigation.',
    ],
    keyboard: [
      { key: 'Tab', action: 'Navigates Previous, Next, slide content links, and pagination marker dots.' },
      { key: 'ArrowLeft / ArrowRight', action: 'Scrolls or steps across slides when focused inside controls/track.' },
      { key: 'Enter / Space', action: 'Activates Previous/Next controls or jumps to a specific slide dot.' },
    ],
    visualAndMotion: [
      'Slide markers meet the 24x24 CSS pixel WCAG 2.2 target size requirement.',
      'Uses behavior: "instant" instead of smooth scrolling when prefers-reduced-motion: reduce is active.',
    ],
    hostResponsibilities: [
      'Avoid unrequested auto-advance timers, or always provide a visible pause control if enabled.',
      'Supply descriptive titles and concise text per slide.',
    ],
  },
  'standalone-ui-dialog': {
    summary:
      'Native top-layer <dialog> modals and slide-over drawers with inert background handling, light-dismiss fallback, and trigger focus restoration.',
    semantics: [
      'Uses native <dialog> via showModal(), exposing aria-labelledby to the dialog title and aria-describedby to body text.',
      'Close buttons in dialogs and drawers carry explicit accessible labels.',
    ],
    keyboard: [
      { key: 'Escape', action: 'Cancels and closes the dialog cleanly (unless explicitly disabled) and restores trigger focus.' },
      { key: 'Tab / Shift+Tab', action: 'Stays contained inside the open modal dialog top layer.' },
    ],
    visualAndMotion: [
      'Applies overscroll-behavior: contain inside scrollable bodies so background pages do not scroll.',
      'Drawer slide transitions disable under prefers-reduced-motion: reduce.',
    ],
    hostResponsibilities: [
      'Always launch modals from a clear user action or pass a restore target if opened programmatically.',
      'Reset returnValue and focus properly after destructive confirmations.',
    ],
  },
  'standalone-ui-menu': {
    summary:
      'Popover-backed action menu using commandfor/command triggers, focusgroup keyboard traversal, and checkbox/radio item roles.',
    semantics: [
      'Trigger exposes aria-haspopup="menu" and aria-expanded synced with popover open state.',
      'Menu container uses role="menu" with menuitem, menuitemcheckbox, and menuitemradio children.',
    ],
    keyboard: [
      { key: 'Enter / Space / ArrowDown', action: 'Opens the menu from the focused trigger and focuses the first item.' },
      { key: 'ArrowUp / ArrowDown', action: 'Moves focus cleanly across enabled menu items with wrap-around.' },
      { key: 'Escape', action: 'Dismisses the menu popover and returns focus to the trigger button.' },
    ],
    visualAndMotion: [
      'Viewport collision checks keep menus inside visible screen bounds on narrow windows.',
      'Checked checkbox and radio items render visible check/dot icons rather than color alone.',
    ],
    hostResponsibilities: [
      'Avoid placing non-menu inputs inside role="menu"; use Popover for rich interactive forms.',
      'Keep action labels brief and action-oriented.',
    ],
  },
  'standalone-ui-context-menu': {
    summary:
      'Pairs pointer right-click anchoring with an always-visible single-pointer menu button and Shift+F10 keyboard trigger.',
    semantics: [
      'Target region exposes context instructions via aria-describedby and coordinates focus cleanly.',
      'Pairs a visible menu button trigger so touch and voice users never depend solely on right-click.',
    ],
    keyboard: [
      { key: 'Shift+F10', action: 'Opens the context menu from the focused target container.' },
      { key: 'ArrowUp / ArrowDown', action: 'Navigates enabled items inside the open menu.' },
      { key: 'Escape', action: 'Closes the context menu and restores focus to the trigger or target card.' },
    ],
    visualAndMotion: [
      'Menu placement clamps cleanly to the viewport near pointer coordinates.',
      'Destructive menu items combine color contrast with clear icon/text differentiation.',
    ],
    hostResponsibilities: [
      'Keep the visible fallback menu button labeled clearly for touch and switch users.',
      'Ensure context actions also remain reachable through primary UI controls when critical.',
    ],
  },
  'standalone-ui-popover': {
    summary:
      'Interactive top-layer Popover anchored to a trigger button with automatic viewport clamping, Escape dismissal, and focus management.',
    semantics: [
      'Trigger button updates aria-expanded cleanly and opens interactive popover panel content in the top layer.',
    ],
    keyboard: [
      { key: 'Enter / Space', action: 'Toggles the Popover open or closed from its trigger button.' },
      { key: 'Tab', action: 'Navigates links or controls inside the open Popover.' },
      { key: 'Escape', action: 'Closes the Popover and returns focus to the trigger button.' },
    ],
    visualAndMotion: [
      'Uses CSS anchor-positioning with automatic viewport collision clamping fallback.',
      'Popovers clear >= 4.5:1 border and surface contrast across light and dark modes.',
    ],
    hostResponsibilities: [
      'Place buttons, forms, or interactive links in Popovers rather than Tooltips.',
    ],
  },
  'standalone-ui-tooltip': {
    summary:
      'Hover/focus Tooltips (popover="hint") paired with click/Enter interactive Toggletips for equal keyboard and touch accessibility.',
    semantics: [
      'Hover/focus tooltips wire brief hint copy via aria-describedby cleanly.',
      'Toggletips open explicitly on click, Enter, or Space so touch and switch users have full access.',
    ],
    keyboard: [
      { key: 'Tab / Focus', action: 'Reveals hover/focus Tooltips automatically while focused.' },
      { key: 'Enter / Space', action: 'Toggles interactive Toggletips open or closed.' },
      { key: 'Escape', action: 'Dismisses the active Tooltip or Toggletip immediately.' },
    ],
    visualAndMotion: [
      'Enforces crisp surface, text, and border contrast in both light and dark modes.',
    ],
    hostResponsibilities: [
      'Use Toggletips whenever hint details must remain readable on touch devices.',
    ],
  },
  'standalone-ui-toast': {
    summary:
      'Non-light-dismissing popover="manual" toast queue with ariaNotify fallback, hover/focus timer pause, and explicit dismiss buttons.',
    semantics: [
      'Each toast announces messages politely (or assertively for errors) without stealing keyboard focus.',
      'Dismiss buttons have descriptive accessible labels referencing the notification title.',
    ],
    keyboard: [
      { key: 'Tab', action: 'Focuses optional Undo/Action buttons and Toast Dismiss buttons.' },
      { key: 'Enter / Space', action: 'Triggers the toast action or closes that notification.' },
    ],
    visualAndMotion: [
      'Timers automatically pause whenever pointer hovers over or keyboard focus enters a toast.',
      'Severity icons pair with clear text borders and accessible light/dark surface contrast.',
    ],
    hostResponsibilities: [
      'Never auto-dismiss critical errors before users can act on them, or offer generous durations.',
      'Always provide an alternative place to review failed background actions.',
    ],
  },
  'standalone-ui-command': {
    summary:
      'Modal <dialog> command palette combining a labeled search combobox, fuzzy match ranking, IME composition safety, and keyboard execution.',
    semantics: [
      'Combines input[role="combobox"] with aria-activedescendant tracking on the filtered role="listbox" options.',
      'Announces filtered result counts cleanly and skips Enter submission during IME composition.',
    ],
    keyboard: [
      { key: 'ArrowDown / ArrowUp', action: 'Moves active selection across matching commands.' },
      { key: 'Home / End', action: 'Jumps to the first or last visible command option.' },
      { key: 'Enter', action: 'Executes the highlighted command (ignored while composing IME text).' },
      { key: 'Escape', action: 'Closes the command dialog and restores trigger focus.' },
    ],
    visualAndMotion: [
      'Highlighted active option uses both surface contrast and accent left indicator.',
      'Scrolls active options smoothly into view without page jitter.',
    ],
    hostResponsibilities: [
      'Provide clear placeholder text and group headings for large command sets.',
      'Include a visible trigger button alongside any global keyboard shortcut.',
    ],
  },
  'standalone-ui-date-picker': {
    summary:
      'UTC-safe single and date-range picker with preset shortcuts, bounded navigation, and full WAI-ARIA calendar grid keyboard support.',
    semantics: [
      'Calendar grid exposes role="grid" with month/year caption and explicit aria-label date descriptions on each day cell.',
      'Selected dates, range endpoints, and out-of-bounds disabled dates carry explicit ARIA states.',
    ],
    keyboard: [
      { key: 'ArrowLeft / ArrowRight', action: 'Moves day focus by +/- 1 day across weeks.' },
      { key: 'ArrowUp / ArrowDown', action: 'Moves day focus by +/- 7 days (same weekday).' },
      { key: 'PageUp / PageDown', action: 'Moves to the previous or next month (Shift for year).' },
      { key: 'Enter / Space', action: 'Selects the focused date or completes the active range.' },
    ],
    visualAndMotion: [
      'Selected day cells use outline, fill contrast, and shape cues distinguishable from today indicators.',
      'Relative preset pills and month controls maintain full keyboard focus rings.',
    ],
    hostResponsibilities: [
      'Accept keyboard typed input or presets in addition to grid picking for known dates like birthdates.',
      'Format validation errors clearly with expected format examples.',
    ],
  },
  'standalone-ui-combobox': {
    summary:
      'Virtualized 500+ option combobox and multi-select with AbortController async loading, removable tag chips, and active-descendant tracking.',
    semantics: [
      'Input exposes role="combobox", aria-expanded, and aria-activedescendant synced to virtualized options.',
      'Removable multi-select tag chips include individual accessible remove buttons identifying the tag label.',
    ],
    keyboard: [
      { key: 'ArrowDown / ArrowUp', action: 'Opens list if closed and moves highlighted option across virtualized items.' },
      { key: 'Enter', action: 'Selects/toggles the active option cleanly (safe under IME composition).' },
      { key: 'Backspace', action: 'Removes the last selected chip when the filter input is empty in multi-select mode.' },
      { key: 'Escape', action: 'Closes the listbox without clearing committed selections.' },
    ],
    visualAndMotion: [
      'Virtualized window preserves stable scroll height and keeps focused options visible inside the viewport.',
      'Loading and empty states render readable high-contrast messages inside the listbox.',
    ],
    hostResponsibilities: [
      'Always associate a visible <label> with the combobox input.',
      'Surface async network errors cleanly via the built-in status banner.',
    ],
  },
  'standalone-ui-segmented': {
    summary:
      'Single- or multi-select segmented toggle bar with RTL-aware arrow-key navigation and non-color selection states.',
    semantics: [
      'Exposes explicit aria-checked state and group aria-label for single and multi-select modes.',
    ],
    keyboard: [
      { key: 'ArrowRight / ArrowLeft', action: 'Navigates options inside the segmented bar (RTL-aware).' },
      { key: 'Enter / Space', action: 'Toggles or selects the focused segment option.' },
    ],
    visualAndMotion: [
      'Selected segments pair elevated surfaces, strong borders, and bold accent contrast rather than color alone.',
    ],
    hostResponsibilities: [
      'Provide concise segment labels and a descriptive group ariaLabel.',
    ],
  },
  'standalone-ui-chips': {
    summary:
      'Selectable and dismissible Filter Chip bar with individual remove triggers and Clear All restoration.',
    semantics: [
      'Selectable chips expose aria-pressed states; dismiss buttons carry explicit remove labels identifying each chip.',
    ],
    keyboard: [
      { key: 'Tab', action: 'Moves across filter chips, dismiss buttons, and the Clear All control.' },
      { key: 'Enter / Space', action: 'Toggles chip selection, removes a chip, or clears all active chips.' },
    ],
    visualAndMotion: [
      'Selected chips display check glyphs and distinct border contrast in light and dark modes.',
    ],
    hostResponsibilities: [
      'Ensure Clear All or adjacent chips keep logical focus placement after removing a chip.',
    ],
  },
  'standalone-ui-slider': {
    summary:
      'Native <input type="range"> scalar and dual-thumb min/max sliders ensuring full platform keyboard and assistive technology compatibility.',
    semantics: [
      'Each thumb is a labeled native <input type="range"> with accurate min, max, step, and aria-valuetext formatting.',
      'Dual-thumb sliders clamp min <= max dynamically and expose live formatted value readouts.',
    ],
    keyboard: [
      { key: 'ArrowLeft / ArrowDown', action: 'Decrements the focused thumb value by one step.' },
      { key: 'ArrowRight / ArrowUp', action: 'Increments the focused thumb value by one step.' },
      { key: 'PageUp / PageDown', action: 'Steps by a larger increment.' },
      { key: 'Home / End', action: 'Moves thumb to minimum or maximum allowed bound.' },
    ],
    visualAndMotion: [
      'Slider thumbs keep >= 24px interactive hit areas and high-contrast focus halos in both light and dark modes.',
      'Active track fill uses forced-color-compatible borders.',
    ],
    hostResponsibilities: [
      'Provide clear min/max labels and unit formatting (currency, %, ms).',
      'Consider pairing precision numeric fields if exact typing is critical.',
    ],
  },
  'standalone-ui-file-upload': {
    summary:
      'Accessible drag-and-drop and click-to-browse upload queue with file type/size error reporting, progress tracking, AbortController cancel, and retry.',
    semantics: [
      'Wraps a real <input type="file"> trigger inside a keyboard-operable dropzone button/label.',
      'Announces validation rejections, upload completions, and retries in a live status region.',
    ],
    keyboard: [
      { key: 'Tab', action: 'Moves between the file picker trigger, Cancel buttons, Retry buttons, and Remove buttons.' },
      { key: 'Enter / Space', action: 'Opens the system file chooser when focused on the dropzone control.' },
    ],
    visualAndMotion: [
      'Error, uploading, and complete rows show distinct status icons alongside text and progress bars.',
      'Dropzone active drag border keeps strong contrast without flashing.',
    ],
    hostResponsibilities: [
      'Display accepted extensions and max file size clearly before upload.',
      'Move focus to the next queue item or picker trigger when removing a queued file.',
    ],
  },
  'standalone-ui-toolbar': {
    summary:
      'Single-tab-stop ARIA toolbar grouping formatting toggles, exclusive radio choices, and disabled-focusable actions with aria-disabled.',
    semantics: [
      'Container uses role="toolbar" with focusgroup and grouped toggle/radio button states (aria-pressed / aria-checked).',
      'Disabled controls stay discoverable in arrow navigation via aria-disabled="true" rather than disappearing.',
    ],
    keyboard: [
      { key: 'Tab', action: 'Enters or exits the entire toolbar in a single tab stop.' },
      { key: 'ArrowLeft / ArrowRight', action: 'Moves focus across toolbar buttons (respects RTL).' },
      { key: 'Home / End', action: 'Jumps to first or last button in the toolbar.' },
      { key: 'Enter / Space', action: 'Activates or toggles the focused toolbar control.' },
    ],
    visualAndMotion: [
      'Pressed toggles pair high-contrast borders and fill tokens so active tools stay obvious in forced-colors mode.',
      'Buttons wrap or scroll cleanly without hiding controls.',
    ],
    hostResponsibilities: [
      'Supply concise labels on icon-only toolbar buttons.',
      'Group related actions logically for screen reader clarity.',
    ],
  },
  'standalone-ui-rating': {
    summary:
      'Read-only semantic <meter> star score displays paired with interactive native <input type="range"> half-star pickers.',
    semantics: [
      'Read-only mode renders a semantic <meter min="0" max="5"> with readable text summary.',
      'Interactive mode uses a labeled <input type="range"> supporting 0.5 or 1.0 step selection.',
    ],
    keyboard: [
      { key: 'ArrowRight / ArrowUp', action: 'Increases star rating by step (0.5 or 1).' },
      { key: 'ArrowLeft / ArrowDown', action: 'Decreases star rating by step.' },
      { key: 'Home / End', action: 'Sets minimum (0) or maximum star rating.' },
    ],
    visualAndMotion: [
      'Star icons use stroke outlines in addition to fill contrast so empty vs. filled stars remain distinct in all themes.',
      'Focus outline highlights the whole interactive star control clearly.',
    ],
    hostResponsibilities: [
      'Include the numeric score in text beside star icons for clarity.',
      'Allow clearing or resetting a rating when optional.',
    ],
  },
  'standalone-ui-otp': {
    summary:
      'Single semantic input OTP verification field supporting native SMS autofill, numeric keypad hint, digit sanitization, and WebOTP lifecycle cleanup.',
    semantics: [
      'Uses one native <input autocomplete="one-time-code" inputmode="numeric"> instead of fragmented multi-box inputs.',
      'Places format hint above the input and associates both hint and error message via aria-describedby.',
    ],
    keyboard: [
      { key: '0-9 / Paste', action: 'Accepts digits directly or pastes full verification codes cleanly in one step.' },
      { key: 'Enter', action: 'Submits the form to trigger verification.' },
    ],
    visualAndMotion: [
      'Respects WCAG 2.2 Accessible Authentication by supporting full clipboard paste and SMS autofill.',
      'Error validation banners show explicit icons and >= 4.5:1 contrast.',
    ],
    hostResponsibilities: [
      'Never block paste or drag-and-drop into the verification code field.',
      'Provide a visible "Resend code" button and clear error recovery guidance.',
    ],
  },
  'standalone-ui-color-picker': {
    summary:
      'Swatch radiogroup combined with a validated hex input, native <input type="color"> sync, and live WCAG AA contrast ratio calculation.',
    semantics: [
      'Swatches use role="radiogroup" and role="radio" with human-readable color names and aria-checked state.',
      'Hex input validates #RRGGBB values and pairs with a live AA contrast ratio status readout.',
    ],
    keyboard: [
      { key: 'ArrowLeft / ArrowRight / ArrowUp / ArrowDown', action: 'Moves selection between preset color swatches.' },
      { key: 'Tab', action: 'Moves between swatches, text hex input, and native color picker.' },
    ],
    visualAndMotion: [
      'Selected swatches show a checkmark glyph and double border ring so selection never relies on color alone.',
      'Checkmarks automatically adapt dark/light ink against bright or dark swatches.',
    ],
    hostResponsibilities: [
      'Provide friendly color names (for example "Indigo 600") rather than hex-only labels.',
      'Surface the live contrast badge relative to your actual card/text background.',
    ],
  },
  'standalone-ui-transfer': {
    summary:
      'Searchable dual-list assignment shuttle keeping Available and Selected lists synchronized with per-pane live filtering and disabled-item safety.',
    semantics: [
      'Each pane renders a labeled search input, explicit count status, and role="listbox" with multi-select check options.',
      'Move controls expose directional labels ("Move selected to assigned") and disabled states when empty.',
    ],
    keyboard: [
      { key: 'Tab', action: 'Moves across Available filter/list, Move action buttons, and Selected filter/list.' },
      { key: 'ArrowUp / ArrowDown', action: 'Moves focus through items inside the active pane.' },
      { key: 'Space / Enter', action: 'Marks items checked for transfer or activates the focused move button.' },
    ],
    visualAndMotion: [
      'Selection checkboxes and active move buttons maintain full contrast in both light and dark modes.',
      'Disabled pre-locked items display explicit locked status text.',
    ],
    hostResponsibilities: [
      'Preserve clear pane titles (for example "Available Roles" and "Assigned Roles").',
      'Announce count updates cleanly after batch transfers.',
    ],
  },
  'standalone-ui-kanban': {
    summary:
      'Accessible board combining pointer drag handles, single-pointer Move controls, Space+Arrow Grab-Move-Drop keyboard flows, and undo/redo history.',
    semantics: [
      'Columns expose landmark headings and live WIP count readouts.',
      'Cards include both keyboard Grab/Drop support and explicit single-pointer column/order move buttons (WCAG 2.5.7).',
      'Polite live announcements report card grab, target preview, drop column/position, and undo/redo actions.',
    ],
    keyboard: [
      { key: 'Space / Enter (on handle)', action: 'Grabs or drops the active card.' },
      { key: 'ArrowLeft / ArrowRight', action: 'Moves a grabbed card between columns.' },
      { key: 'ArrowUp / ArrowDown', action: 'Reorders a grabbed card vertically within a column.' },
      { key: 'Escape', action: 'Cancels the active keyboard move and returns the card cleanly.' },
    ],
    visualAndMotion: [
      'WIP limit warnings use text/icon indicators alongside border contrast.',
      'Focus returns reliably to the moved card after column transfers or undo.',
    ],
    hostResponsibilities: [
      'Keep card titles unique enough to distinguish announcements clearly.',
      'Provide visible Undo controls after destructive removes or moves.',
    ],
  },
  'standalone-ui-calendar': {
    summary:
      'UTC-safe Month, Week, Day, and Agenda views with full roving keyboard grid navigation and immutable event rescheduling.',
    semantics: [
      'Month and Week grids use role="grid" with day headers, selected date tracking, and formatted event counts.',
      'View switcher uses accessible pressed/tab controls keeping view switches non-destructive.',
    ],
    keyboard: [
      { key: 'ArrowLeft / ArrowRight', action: 'Moves day focus horizontally across the calendar grid.' },
      { key: 'ArrowUp / ArrowDown', action: 'Moves day focus by week row in Month view or time slot in Week/Day.' },
      { key: 'Enter / Space', action: 'Inspects or activates events or the focused calendar date.' },
    ],
    visualAndMotion: [
      'Multi-day event bars preserve readable contrast and clear border edges.',
      'Today, selected, and busy states combine outline/badge cues with color.',
    ],
    hostResponsibilities: [
      'Offer the Agenda view option for linear screen-reader and mobile scanning.',
      'Confirm timezones clearly in event metadata.',
    ],
  },
  'standalone-ui-timeline': {
    summary:
      'Date-grouped, category-filterable activity timeline using semantic chronological lists and non-color tone markers.',
    semantics: [
      'Uses ordered/unordered semantic lists grouped by date headings and <time> metadata.',
      'Filter controls update visible events without losing focus or breaking reading order.',
    ],
    keyboard: [
      { key: 'Tab', action: 'Moves through category filter chips/tabs and any interactive event links.' },
      { key: 'Enter / Space', action: 'Applies or resets category filters.' },
    ],
    visualAndMotion: [
      'Success, warning, info, and error markers pair distinct SVG icons with surface/border contrast.',
      'Vertical timeline connector lines remain subtle without obscuring text contrast.',
    ],
    hostResponsibilities: [
      'Use unambiguous timestamps and timezone labels for audit logs.',
      'Keep badge counts concise inside event metadata.',
    ],
  },
  'standalone-ui-tree': {
    summary:
      'Virtualized WAI-ARIA TreeView supporting 200+ nodes with full branch expansion keyboard navigation, typeahead search, and Expand All controls.',
    semantics: [
      'Container uses role="tree" with role="treeitem" nodes exposing aria-expanded, aria-selected, aria-level, and aria-setsize/aria-posinset.',
      'Maintain accurate tree positional metadata even when rows are virtualized.',
    ],
    keyboard: [
      { key: 'ArrowDown / ArrowUp', action: 'Moves focus to the next or previous visible tree node.' },
      { key: 'ArrowRight', action: 'Expands a collapsed branch, or moves into the first child of an expanded branch.' },
      { key: 'ArrowLeft', action: 'Collapses an expanded branch, or moves focus to its parent node.' },
      { key: 'Home / End / Letters', action: 'Jumps to first/last visible node or performs character typeahead.' },
    ],
    visualAndMotion: [
      'Selected and focused tree rows distinguish focus ring from selected highlight cleanly in light and dark modes.',
      'Branch chevrons pair visual indentation with explicit aria-level reporting.',
    ],
    hostResponsibilities: [
      'Provide concise unique node labels so typeahead navigation stays predictable.',
      'Provide top-level Expand All / Collapse All buttons for large hierarchies.',
    ],
  },
};
