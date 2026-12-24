# @pallattu/ui

[Live Playground & Docs (ui.pallattu.dev)](https://ui.pallattu.dev)

Zero-dependency TypeScript SSR-first, JSON-driven UI design tokens, progressively enhanced display primitives (`Badge`, `Callout`, `StatStrip`, `EmptyState`, `Card`, `CardGrid`, `Skeleton`, `Progress`, `Avatar`, `AvatarGroup`, `DescriptionList`, `Switch`, `CodeSnippet`, `Kbd`, `Divider`, `Banner`), navigation & discovery (`Tabs`, native `<details>` `Accordion`, `Stepper`, `Breadcrumbs`, `Pagination`, `Carousel`), top-layer overlays (`Dialog`/`Drawer`, `Menu`, `ContextMenu`, `Toast`, `Popover`, `Tooltip`/`Toggletip`), segmented toggles, toolbars & filter chips (`Segmented`, `ChipGroup`, `Toolbar`), workflow boards (`Kanban`), scheduling views (`Calendar`), workbench & layout shells (`Timeline`, `Command`, `Split-Pane`, `AppShell`), and standalone inputs (`DatePicker`, `Combobox`, `Tree`, `Slider`, `FileUpload`, `Rating`, `OtpInput`, `ColorPicker`, `Transfer`) with WCAG 2.2 AA light and dark themes.

## Install

```bash
npm install @pallattu/ui
```

Runs cleanly in Node, Bun, edge runtimes, and modern browsers with `"dependencies": {}` and zero sibling `@pallattu/*` imports.

[Try the standalone `@pallattu/ui` starter in StackBlitz](https://stackblitz.com/github/pallattu/pallattu-deck/tree/main/starters/ui).

Subpath entry points keep bundles small when you only need tokens or SSR primitives:

- `@pallattu/ui` (all exports)
- `@pallattu/ui/tokens` (`UI_TOKENS_LIGHT`, `UI_TOKENS_DARK`, `createThemeCss`, `mapHostPaletteToTokens`, `getUiBaseCss`, `injectUiStyles`)
- `@pallattu/ui/primitives` (`renderBadgeHtml`, `renderCalloutHtml`, `renderStatStripHtml`, `renderEmptyStateHtml`, `renderCardHtml`, `renderCardGridHtml`, `renderActionHtml`, `renderSkeletonHtml`, `renderProgressHtml`, `renderAvatarHtml`, `renderAvatarGroupHtml`, `renderDescriptionListHtml`, `renderSwitchHtml`, `Switch`, `<pallattu-switch>`, `renderCodeSnippetHtml`, `CodeSnippet`, `<pallattu-code-snippet>`, `renderKbdHtml`, `renderDividerHtml`, `renderBannerHtml`, `Banner`, `<pallattu-banner>`, and `validate*Spec` helpers)
- `@pallattu/ui/tabs` (`renderTabsHtml`, `enhanceTabs`, `Tabs`, `<pallattu-tabs>`, `validateTabsSpec`)
- `@pallattu/ui/accordion` (`renderAccordionHtml`, `enhanceAccordion`, `Accordion`, `<pallattu-accordion>`, `validateAccordionSpec`)
- `@pallattu/ui/stepper` (`renderStepperHtml`, `enhanceStepper`, `Stepper`, `<pallattu-stepper>`, `validateStepperSpec`)
- `@pallattu/ui/dialog` (`renderDialogHtml`, `enhanceDialog`, `Dialog`, `<pallattu-dialog>`, `validateDialogSpec`)
- `@pallattu/ui/menu` (`renderMenuHtml`, `enhanceMenu`, `Menu`, `<pallattu-menu>`, `validateMenuSpec`)
- `@pallattu/ui/toast` (`renderToastRegionHtml`, `renderToastItemHtml`, `ToastRegion`, `<pallattu-toast>`, `validateToastSpec`)
- `@pallattu/ui/popover` (`renderPopoverHtml`, `enhancePopover`, `Popover`, `<pallattu-popover>`, `renderTooltipHtml`, `enhanceTooltip`, `Tooltip`, `<pallattu-tooltip>`, `validatePopoverSpec`, `validateTooltipSpec`)
- `@pallattu/ui/segmented` (`renderSegmentedHtml`, `enhanceSegmented`, `Segmented`, `<pallattu-segmented>`, `renderChipGroupHtml`, `ChipGroup`, `<pallattu-chip-group>`, `validateSegmentedSpec`, `validateChipGroupSpec`)
- `@pallattu/ui/navigation` (`renderBreadcrumbsHtml`, `Breadcrumbs`, `<pallattu-breadcrumbs>`, `renderPaginationHtml`, `Pagination`, `<pallattu-pagination>`, `computeTotalPages`, `computePaginationRange`, `validateBreadcrumbsSpec`, `validatePaginationSpec`)
- `@pallattu/ui/kanban` (`renderKanbanHtml`, `Kanban`, `<pallattu-kanban>`, `validateKanbanSpec`, `moveKanbanCard`, `KanbanHistoryStack`)
- `@pallattu/ui/calendar` (`renderCalendarHtml`, `renderCalendarAgendaHtml`, `Calendar`, `<pallattu-calendar>`, `buildMonthGrid`, `addCalendarMonths`, `rescheduleCalendarEvent`, `validateCalendarSpec`)
- `@pallattu/ui/timeline` (`renderTimelineHtml`, `Timeline`, `<pallattu-timeline>`, `filterTimelineItems`, `groupTimelineByDate`, `validateTimelineSpec`)
- `@pallattu/ui/command` (`renderCommandHtml`, `Command`, `<pallattu-command>`, `scoreCommandMatch`, `filterCommandItems`, `validateCommandSpec`)
- `@pallattu/ui/split-pane` (`renderSplitPaneHtml`, `SplitPane`, `<pallattu-split-pane>`, `clampSplitRatio`, `stepSplitRatio`, `validateSplitPaneSpec`)
- `@pallattu/ui/date-picker` (`renderDatePickerHtml`, `DatePicker`, `<pallattu-date-picker>`, `resolveDatePreset`, `normalizeDateRange`, `validateDatePickerSpec`)
- `@pallattu/ui/combobox` (`renderComboboxHtml`, `Combobox`, `<pallattu-combobox>`, `computeVirtualWindow`, `filterComboboxOptions`, `validateComboboxSpec`)
- `@pallattu/ui/tree` (`renderTreeHtml`, `Tree`, `<pallattu-tree>`, `flattenVisibleTree`, `collectBranchIds`, `validateTreeSpec`)
- `@pallattu/ui/slider` (`renderSliderHtml`, `enhanceSlider`, `Slider`, `<pallattu-slider>`, `validateSliderSpec`)
- `@pallattu/ui/file-upload` (`renderFileUploadHtml`, `FileUpload`, `<pallattu-file-upload>`, `matchesAcceptPattern`, `validateUploadCandidate`, `formatBytes`, `validateFileUploadSpec`)
- `@pallattu/ui/app-shell` (`renderAppShellHtml`, `AppShell`, `<pallattu-app-shell>`, `validateAppShellSpec`)
- `@pallattu/ui/carousel` (`renderCarouselHtml`, `enhanceCarousel`, `Carousel`, `<pallattu-carousel>`, `resolveCarouselStepIndex`, `validateCarouselSpec`)
- `@pallattu/ui/toolbar` (`renderToolbarHtml`, `enhanceToolbar`, `Toolbar`, `<pallattu-toolbar>`, `validateToolbarSpec`)
- `@pallattu/ui/context-menu` (`renderContextMenuHtml`, `enhanceContextMenu`, `ContextMenu`, `<pallattu-context-menu>`, `validateContextMenuSpec`)
- `@pallattu/ui/rating` (`renderRatingHtml`, `enhanceRating`, `Rating`, `<pallattu-rating>`, `formatRatingText`, `validateRatingSpec`)
- `@pallattu/ui/otp` (`renderOtpInputHtml`, `enhanceOtpInput`, `OtpInput`, `<pallattu-otp-input>`, `normalizeOtpValue`, `validateOtpInputSpec`)
- `@pallattu/ui/color-picker` (`renderColorPickerHtml`, `enhanceColorPicker`, `ColorPicker`, `<pallattu-color-picker>`, `normalizeHexColor`, `computeColorContrastRatio`, `validateColorPickerSpec`)
- `@pallattu/ui/transfer` (`renderTransferHtml`, `Transfer`, `<pallattu-transfer>`, `moveTransferItems`, `validateTransferSpec`)

## Quick Start (SSR HTML + Theme CSS)

```ts
import {
  UI_SCHEMA_VERSION,
  parseUiSpec,
  serializeUiSpec,
  type UiCardGridSpec,
} from '@pallattu/ui';
import { createThemeCss, mapHostPaletteToTokens } from '@pallattu/ui/tokens';
import {
  renderCalloutHtml,
  renderCardGridHtml,
  renderStatStripHtml,
  validateCardGridSpec,
} from '@pallattu/ui/primitives';

const themeCss = createThemeCss({
  light: mapHostPaletteToTokens({ accent: '#5234bc', radius: 12 }),
  includePrimitivesCss: true,
});

const statsHtml = renderStatStripHtml({
  ariaLabel: 'Operations summary',
  items: [
    { label: 'Open Requests', value: '24', delta: '+4', deltaDirection: 'up', tone: 'accent' },
    { label: 'SLA Met', value: '99.2%', delta: '0.0%', deltaDirection: 'flat', tone: 'success' },
  ],
});

const gridSpec: UiCardGridSpec = {
  columns: 2,
  cards: [
    {
      id: 'item-1',
      title: 'Field Laptop #104',
      subtitle: 'Engineering Pool',
      href: '/inventory/104',
      badge: { label: 'Available', tone: 'success', icon: 'check' },
      meta: [{ label: 'Location', value: 'Austin Hub' }],
      actions: [{ label: 'Reserve', formAction: '/inventory/104/reserve', formMethod: 'post', variant: 'primary' }],
    },
  ],
};

const check = validateCardGridSpec(gridSpec);
if (!check.valid) throw new Error(check.issues[0]?.message);

const roundTripped = parseUiSpec<UiCardGridSpec>(serializeUiSpec(gridSpec));
const bannerHtml = renderCalloutHtml({ title: 'Synced', body: 'Inventory updated.', tone: 'info' });
const cardsHtml = renderCardGridHtml(roundTripped);
void [UI_SCHEMA_VERSION, themeCss, statsHtml, bannerHtml, cardsHtml];
```

## Key Exports

- **Design Tokens (`@pallattu/ui/tokens`):** `UI_STYLE_ID`, `UI_TOKENS_LIGHT`, `UI_TOKENS_DARK`, `UI_TOKEN_CSS_MAP`, `sanitizeCssValue`, `mapHostPaletteToTokens`, `createThemeCss`, `getUiBaseCss`, `injectUiStyles`.
- **Safe HTML & JSON (`@pallattu/ui`):** `UI_SCHEMA_VERSION`, `escapeHtml`, `escapeAttr`, `safeHref`, `safeId`, `renderAttrs`, `serializeUiSpec`, `parseUiSpec`.
- **SSR Primitives & Validators (`@pallattu/ui/primitives`):** `renderActionHtml`, `renderBadgeHtml`, `renderCalloutHtml`, `renderStatStripHtml`, `renderEmptyStateHtml`, `renderCardHtml`, `renderCardGridHtml`, `renderSkeletonHtml`, `renderProgressHtml`, `renderAvatarHtml`, `renderAvatarGroupHtml`, `renderDescriptionListHtml`, `renderSwitchHtml`, `enhanceSwitch`, `Switch`, `SwitchElement`, `registerSwitchElement`, `renderCodeSnippetHtml`, `enhanceCodeSnippet`, `CodeSnippet`, `CodeSnippetElement`, `registerCodeSnippetElement`, `renderKbdHtml`, `renderDividerHtml`, `renderBannerHtml`, `enhanceBanner`, `Banner`, `BannerElement`, `registerBannerElement`, and `validate*Spec`.
- **Navigation, Breadcrumbs, Pagination & Carousel (`@pallattu/ui/tabs`, `/accordion`, `/stepper`, `/navigation`, `/carousel`):** `renderTabsHtml`, `enhanceTabs`, `Tabs`, `TabsElement`, `registerTabsElement`; `renderAccordionHtml`, `enhanceAccordion`, `Accordion`, `AccordionElement`, `registerAccordionElement`; `renderStepperHtml`, `enhanceStepper`, `Stepper`, `StepperElement`, `registerStepperElement`; `renderBreadcrumbsHtml`, `Breadcrumbs`, `BreadcrumbsElement`, `registerBreadcrumbsElement`; `renderPaginationHtml`, `Pagination`, `PaginationElement`, `registerPaginationElement`, `computeTotalPages`, `computePaginationRange`; `renderCarouselHtml`, `enhanceCarousel`, `Carousel`, `CarouselElement`, `registerCarouselElement`, `resolveCarouselStepIndex`.
- **Overlays, Popovers, Menus, Context Menus & Toasts (`@pallattu/ui/dialog`, `/menu`, `/context-menu`, `/toast`, `/popover`):** `renderDialogHtml`, `enhanceDialog`, `Dialog`, `DialogElement`, `registerDialogElement`; `renderMenuHtml`, `enhanceMenu`, `Menu`, `MenuElement`, `registerMenuElement`; `renderContextMenuHtml`, `enhanceContextMenu`, `ContextMenu`, `ContextMenuElement`, `registerContextMenuElement`; `renderToastRegionHtml`, `renderToastItemHtml`, `ToastRegion`, `ToastElement`, `registerToastElement`; `renderPopoverHtml`, `enhancePopover`, `Popover`, `PopoverElement`, `registerPopoverElement`, `renderTooltipHtml`, `enhanceTooltip`, `Tooltip`, `TooltipElement`, `registerTooltipElement`.
- **Segmented Controls, Toolbars & Filter Chips (`@pallattu/ui/segmented`, `/toolbar`):** `renderSegmentedHtml`, `enhanceSegmented`, `Segmented`, `SegmentedElement`, `registerSegmentedElement`; `renderChipGroupHtml`, `ChipGroup`, `ChipGroupElement`, `registerChipGroupElement`; `renderToolbarHtml`, `enhanceToolbar`, `Toolbar`, `ToolbarElement`, `registerToolbarElement`.
- **Kanban & Status Board (`@pallattu/ui/kanban`):** `renderKanbanHtml`, `Kanban`, `KanbanElement`, `registerKanbanElement`, `validateKanbanSpec`, `createKanbanState`, `moveKanbanCard`, `canMoveKanbanCard`, `toggleKanbanColumnCollapse`, `KanbanHistoryStack`.
- **Calendar & Agenda (`@pallattu/ui/calendar`):** `renderCalendarHtml`, `renderCalendarAgendaHtml`, `Calendar`, `CalendarElement`, `registerCalendarElement`, `validateCalendarSpec`, `createCalendarState`, `buildMonthGrid`, `buildWeekDays`, `buildAgendaGroups`, `getEventsForDate`, `addCalendarDays`, `addCalendarMonths`, `rescheduleCalendarEvent`.
- **Timeline, Command Palette, Split-Pane & App Shell (`@pallattu/ui/timeline`, `/command`, `/split-pane`, `/app-shell`):** `renderTimelineHtml`, `Timeline`, `TimelineElement`, `registerTimelineElement`, `filterTimelineItems`, `groupTimelineByDate`; `renderCommandHtml`, `Command`, `CommandElement`, `registerCommandElement`, `scoreCommandMatch`, `filterCommandItems`; `renderSplitPaneHtml`, `SplitPane`, `SplitPaneElement`, `registerSplitPaneElement`, `clampSplitRatio`, `stepSplitRatio`; `renderAppShellHtml`, `AppShell`, `AppShellElement`, `registerAppShellElement`, `validateAppShellSpec`.
- **Rich Standalone Inputs & Builders (`@pallattu/ui/date-picker`, `/combobox`, `/tree`, `/slider`, `/file-upload`, `/rating`, `/otp`, `/color-picker`, `/transfer`):** `renderDatePickerHtml`, `DatePicker`, `DatePickerElement`, `registerDatePickerElement`, `resolveDatePreset`, `normalizeDateRange`; `renderComboboxHtml`, `Combobox`, `ComboboxElement`, `registerComboboxElement`, `computeVirtualWindow`, `filterComboboxOptions`; `renderTreeHtml`, `Tree`, `TreeElement`, `registerTreeElement`, `flattenVisibleTree`, `collectBranchIds`; `renderSliderHtml`, `enhanceSlider`, `Slider`, `SliderElement`, `registerSliderElement`; `renderFileUploadHtml`, `FileUpload`, `FileUploadElement`, `registerFileUploadElement`, `matchesAcceptPattern`, `validateUploadCandidate`, `formatBytes`; `renderRatingHtml`, `enhanceRating`, `Rating`, `RatingElement`, `registerRatingElement`, `formatRatingText`; `renderOtpInputHtml`, `enhanceOtpInput`, `OtpInput`, `OtpInputElement`, `registerOtpInputElement`, `normalizeOtpValue`; `renderColorPickerHtml`, `enhanceColorPicker`, `ColorPicker`, `ColorPickerElement`, `registerColorPickerElement`, `normalizeHexColor`, `computeColorContrastRatio`; `renderTransferHtml`, `Transfer`, `TransferElement`, `registerTransferElement`, `moveTransferItems`.
- **Framework Adapters (`@pallattu/react/ui`, `@pallattu/vue/ui`, `@pallattu/angular/ui`, `@pallattu/svelte/ui`):** Thin subpath wrappers for all 33 `@pallattu/ui` controllers without installing unrelated `@pallattu/*` packages.

## Accessibility & Security Boundaries

- **WCAG 2.2 AA contrast:** All light and dark foreground/surface token pairs clear `>= 4.5:1` contrast, and semantic states pair color with inline SVG icons (`aria-hidden="true"`) and screen-reader trend labels.
- **No-JS progressive enhancement:** Actions with `href` render native `<a>` links, actions with `formAction` render native `<form method="get|post"><button type="submit">` controls, and plain actions render `<button type="button">`.
- **Host-owned authorization & escaping:** All text values are HTML-escaped, `safeHref` restricts links and form actions to relative paths or `http:`/`https:`/`mailto:`/`tel:` URLs, `sanitizeCssValue` blocks rule injection in theme overrides, and `parseUiSpec` rejects prototype-pollution keys (`__proto__`, `constructor`, `prototype`). Hosts still own authentication, CSRF protection on form endpoints, and authorization checks.
