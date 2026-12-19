# Changelog

All notable changes to the Pallattu Deck monorepo are documented in this file.

## [1.7.0] - 2026-12-18

- Adopted unprefixed component names across packages, framework adapters, starters, and documentation.
- Expanded `@pallattu/table` with bulk edit validation and diff preview, concurrent edit conflict resolution with host revisions, full remote export requests (progress, cancel, and retry), cross-field and cross-row async validation, pivot drill-down, scoped Find replacement, column profiling with filter-from-profile actions, reviewable edit history, and saved view overwrite, duplicate, delete, and default controls (T6.1 to T6.9).
- Hardened `@pallattu/table` across editing, drafts, row replacement and edit ownership, structured operation failures, shared state validation, remote cache preservation, indexed range/rowSpan caching, sparse remote scroll scaling, XLSX sheet name normalization, aligned CSV/TSV/XLSX/Print exports, narrow/touch layout and focus handling (T5.1 to T5.10), and 66 bug fixes covering state sync, selection, pivot, Find, keyboard isolation, and transactions (TB01 to TB66).
- Expanded `@pallattu/ui` with new primitives, overlays, navigation, slider, file upload, app shell, Kbd, Divider, Banner, Carousel, Toolbar, ContextMenu, Rating, OTP, ColorPicker, and Transfer components, plus unified docs and framework wrappers.
- Completed `@pallattu/flow` FL13, FL14, and FL15 workflows, routing, structured editing, and Docs Portal updates.
- Improved Docs Portal onboarding, Quick Search ranking and navigation, deep-link Back/Forward history, clipboard error reporting, component tab/panel ARIA wiring, and accessibility badge scoping.

## [1.6.0] - 2026-12-16

- Added `@pallattu/ui`: a zero-dependency, SSR-first, JSON-driven UI token and component library with 16 modular subpath entry points (`@pallattu/ui/tokens`, `/primitives`, `/tabs`, `/accordion`, `/stepper`, `/dialog`, `/menu`, `/toast`, `/kanban`, `/calendar`, `/timeline`, `/command`, `/split-pane`, `/date-picker`, `/combobox`, and `/tree`), WCAG 2.2 AA light and dark themes, 14 progressively enhanced interactive controllers with matching `<pallattu-*>` Custom Elements, and live Theme Builder preview parity.
- Added optional `/ui` framework adapters (`@pallattu/react/ui`, `@pallattu/vue/ui`, `@pallattu/angular/ui`, and `@pallattu/svelte/ui`) wrapping all 14 interactive UI controllers with SSR safety, isolated packed-consumer verification, Docs Portal framework guides, and Recipe #49.
- Added modular `@pallattu/flow` subpath entry points and Start Here interactive onboarding in the Docs Portal (`https://deck.pallattu.dev`).
- Hardened CI and release workflows on `ubuntu-24.04`.

## [1.5.0] - 2026-12-15

- Added five zero-dependency standalone packages: `@pallattu/schedule` (interactive Gantt and resource timeline scheduler with critical path, cascade dependencies, and virtualized rows), `@pallattu/flow` (visual node, pipeline, and architecture diagram canvas with `@pallattu/flow/dsl` and `@pallattu/flow/markdown` subpaths), `@pallattu/query` (typed query/filter AST builder with SQL, URL, and REST compilers), `@pallattu/diff` (Myers text, JSON path, and keyed table diff viewer), and `@pallattu/forms` (schema-driven conditional forms and multi-step wizards), each with SSR-safe Web Components and optional `@pallattu/react`, `@pallattu/vue`, `@pallattu/angular`, and `@pallattu/svelte` subpath adapters.
- Expanded `@pallattu/charts` with 10 additional chart families and modes (`horizontalStackedBar`, `horizontalNormalizedStackedBar`, `divergingBar`, monotone/step `curve` interpolation, `gauge`, `radar`, `dumbbell`, `calendarHeatmap`, `candlestick`, and `sunburst`), modular `@pallattu/charts/core` plus 21 per-family subpath entry points, synchronized crosshairs and interactive annotations (`createChartSync`), and readability, keyboard exploration, and SVG/PNG export fidelity fixes including explicit `exportSvg({ includeLegend })` overrides when on-screen legends are hidden.
- Expanded `@pallattu/flow` across `@pallattu/flow/dsl` and `@pallattu/flow/markdown` to support all 14 UML 2.5 diagram types (activity, component, object, package, timing, communication, interaction overview, composite structure, profile, class, sequence, state, use case, and deployment), C4 boundaries, Cloud/K8s topology icons, network packet bit-fields, BPMN 2.0, requirements traceability, 2x2 quadrant matrices, git graphs, timelines, user journeys, swimlanes, org charts, mindmaps, in-place pan/zoom viewport updates, composite DSL round-trip fixes, and companion VS Code, Obsidian, browser, and stateless SVG service extensions.
- Added `@pallattu/table/xlsx` and `@pallattu/charts/canvas` bundle splitting, code-split playground bundles, multi-sheet dashboard `.xlsx` export (`toMultiSheetXlsx`, `exportDeckToXlsx`), declarative nested `detailTable` sub-grids, deterministic JSON Schema safe-patch authoring (`QUERY_SPEC_JSON_SCHEMA`, `DECK_PATCH_JSON_SCHEMA`, `previewPatch`, `applyPatch`), deep controller modularization for `table.ts` and `deck.ts`, and `npm run verify:bench` performance and accessibility evidence reporting.

## [1.4.0] - 2026-12-11

- Added native editable OOXML PPTX `<c:chart>` charts (`column`, `bar`, `line`, `area`, `pie`, `doughnut`, `scatter`) with embedded `.xlsx` workbooks (`ExportChartBlock`, `pptx-chart.ts`, plus `pptx-template.ts` `appendSlides` and vector SVG fallback for PDF/Print HTML) and pure-TypeScript TrueType `.ttf` parsing (`parseTrueTypeFont`) + composite-aware `Type0`/`CIDFontType2` Unicode font subsetting (`PdfExportOptions.fonts`) in `@pallattu/export`.
- Added declarative conditional formatting rules (`TableConditionalFormatRule`: highlight operators, 2- and 3-stop `colorScale` gradients with WCAG contrast text, and 4 `iconSet` styles) across `@pallattu/table`, Studio Table Inspector (`@pallattu/deck`), `table-options-validation.ts`, and native OpenXML `<conditionalFormatting>`/`.xlsx` export.
- Added optional high-density `<canvas>` plot mode (`renderer: 'svg' | 'canvas' | 'auto'`, `canvasThreshold`) across `@pallattu/charts` and Studio config validation for 100K+ scatter, line, area, and heatmap workloads while preserving accessible SVG axes, tooltips, sampled keyboard navigation, composited SVG/PNG export, and interactive pointer/wheel zoom, pan, rectangular brush, and freehand lasso selection with focus restoration (`canvas-interactions.ts`).
- Added zero-dependency `@pallattu/svelte` action adapters (`pallattuTable`, `pallattuChart`, `pallattuIngest`, `pallattuExport`, `pallattuDeck` with independent subpaths and SvelteKit SSR safety), `starters/svelte`, Svelte API guides, refreshed all `starters/*` templates to showcase `@pallattu/ingest`, `@pallattu/export`, and `@pallattu/transport`, and added `npm run verify:starters` CI verification across all 6 templates.
- Added the `@pallattu/charts/geo-presets` subpath export alongside controller and renderer modularization (`table.ts`, `deck.ts`, `config-validation.ts`, `chart.ts`, `render-cartesian.ts`, `facet-panel-renderer.ts`, `chart-render-dispatch.ts`, `table-controls-bar.ts`, `deck-widget-host.ts`), live `v1.4.0` playground showcases, expanded automated WCAG 2.2 AA Playwright checks, and Node 24 workflow updates.

## [1.3.0] - 2026-12-10

- Added Sankey (`sankey`) and Geographic Map (`geoMap`) native SVG chart families to `@pallattu/charts` (23 SVG chart families total), including built-in `world`, `world-countries` (54 ISO-2 / ISO-3 country polygons), `us-regions`, `us-states` (50 states + DC), and `custom` presets, `equirectangular` / `mercator` projections, coordinate point markers, unmatched-key / missing-coordinate diagnostics, interactive wheel/drag/button/keyboard pan & zoom, `zoomOnSelect`, `zoomToRegion`, collision-free compact labels, and Studio Inspector / cross-filtering parity (`#studio/workspace-ops` starter template).
- Added native zero-dependency vector chart export in `@pallattu/export`: `parseSvgToVectorScene()` renders inline SVG shapes, elliptical arcs, cubic Bézier curves, gradients, transforms, `--pd-*` theme tokens, and labels directly into PDF vector paths with `/ExtGState` opacity (`@pallattu/export/pdf`) and native DrawingML `<p:grpSp>` / `<a:custGeom>` PPTX shapes (`@pallattu/export/pptx`), with optional `renderSvgAs: 'raster'` fallback.
- Added server-side pivot and aggregation HTTP adapters (`createHttpRemotePivotSource`, `createHttpAggregationAdapter`, `buildPivotQueryPayload`) in `@pallattu/transport` with zero sibling imports.
- Added multi-view and cross-tab live state synchronization (`createTableStateSync`, `createMemoryTableSyncHub`, `createBroadcastChannelTableTransport`, `table.subscribeState()` in `@pallattu/table`; `createDeckStateSync`, `createMemoryDeckSyncHub`, `createBroadcastChannelDeckTransport`, `selectWidget()`, `getSelectedWidgetId()` in `@pallattu/deck`) with scoped patches and echo-loop prevention.
- Added the edit-mode Studio Formula Bar (`showFormulaBar`, `renderDeckFormulaBar`, `evaluateFormulaPreview`, `table.calculatedColumns`) in `@pallattu/deck` with live sample preview, unknown-field checks, field/function pills, saved formula chips, and undo support, plus modularization of oversized validation, inspector, deck, and table helpers.

## [1.2.0] - 2026-12-10

- Expanded `@pallattu/table` grid ergonomics and filtering: searchable Set Filter popovers with Blanks and value counts, extended text/number/date filter operators (`notContains`, `notEquals`, `neq`, `blank`, `notBlank`), dismissible active filter chips, per-column header menus (`headerMenus`), pointer drag-and-drop column reordering (`columnDragReorder`), double-click and `Alt+Arrow` column resizing, type-to-edit, `Tab`/`Shift+Tab`/`Enter` cell navigation, `Delete`/`Backspace` clear, `PageUp`/`PageDown`/`Ctrl+Arrow` navigation, and `Ctrl+Shift+C` copy with headers.
- Added `@pallattu/table` operational editing and workspace features: full-row editing (`editMode: 'row'`, `startRowEdit`, `commitRowEdit`, `cancelRowEdit`, `onRowEditCommit`), inline row creation/deletion (`allowRowAdd`, `allowRowDelete`, `addRow`, `deleteRows`), pointer row drag reordering (`rowDragReorder`), `textarea`/`autocomplete`/`multiselect` editors, `valueParser`/`valueSetter`, `singleClickEdit`, `getRowClass`/`getRowStyle`, `cellClass`/`cellStyle`, custom empty/loading overlays, `pinnedBottomRows`, inline SVG sparklines (`line`, `bar`, `area`), coalesced `applyTransactionAsync` updates with directional cell flash, drag-to-group bar (`groupPanel`, `groupDisplayType`, `groupIncludeFooter`, `groupDefaultExpanded`), `treeData.getDataPath`, dockable Side Bar (`sideBar`), Status Bar (`statusBar`), and XLSX `freezeHeader`/`autoFilter`/`columnWidths`.
- Wired Tier 1/2/3 `@pallattu/table` capabilities into Studio (`@pallattu/deck`): validated options in `packages/deck/src/core/table-options-validation.ts`, forwarded options in `tableWidgetDefinition`, and added Table Inspector controls in `packages/deck/src/ui/inspector-table.ts`.
- Split the documentation and playground examples into four focused `@pallattu/table` demos (`#standalone-filters-headers-table`, `#standalone-rich-editors-table`, `#standalone-row-crud-table`, `#standalone-workspace-table`), added the dedicated `Workspace Panels, Sparklines & Streaming` API page (`#docs/table-workspace-api`), un-lumped Table API tables, and added focused README sections and Recipes #10 and #11.

## [1.1.0] - 2026-12-10

- First public npm release of `@pallattu/transport`, `@pallattu/ingest`, and zero-dependency isomorphic `@pallattu/export` (`/pptx`, `/pdf`, `/schema.json`, `renderExportTemplate()`, `fillPptxTemplate()`, `buildExportPrintHtml()`, and `<pallattu-export>`) for both Browser and Node.js (`>= 18`).
- Added `./ingest` framework adapters (`@pallattu/react/ingest`, `@pallattu/vue/ingest`, `@pallattu/angular/ingest`) and `<pallattu-ingest>` Web Component.
- Expanded the unified docs portal (`https://deck.pallattu.dev`), interactive examples, and Recipes with dedicated `@pallattu/transport`, `@pallattu/ingest`, `@pallattu/export`, and Java / JVM Companion (`pallattu-export-java`) documentation.

## [1.0.0] - 2026-12-09

- First stable major release covering all eight workspace packages (`@pallattu/data`, `@pallattu/layout`, `@pallattu/charts`, `@pallattu/table`, `@pallattu/deck`, `@pallattu/react`, `@pallattu/vue`, and `@pallattu/angular`) with semantic versioning commitments for public APIs, JSON configuration/state schemas, and `--pd-*` theme tokens.
- Stable 1.0.0 baseline across the product family: zero-dependency standalone Table (row and column virtualization, inline and batch editing with rollback, interactive pivot mode, multi-level grouping, remote row model, CSV/XLSX/print export), zero-dependency Charts (21 native SVG chart families, zoom/pan, range navigator, downsampling, facets, intervals, and SVG/PNG export), embeddable Studio (visual authoring, semantic joins, window calculations, typed parameters, named views, page composition, and Explain This Number metric lineage), standalone Web Components (`<pallattu-table>`, `<pallattu-chart>`, `<pallattu-deck>`), and optional React, Vue 3, and Angular adapters.
- Modularized `@pallattu/table` and `@pallattu/deck` internal controllers into focused sub-modules without changing public APIs, and added author ORCID metadata to [CITATION.cff](CITATION.cff).

## [0.8.0] - 2026-12-08

- Added Interactive Table Pivot Mode (`pivotable: true`, `TablePivotConfig`, `setPivotConfig()`, `computeTablePivot()`, and accessible inline field panel) supporting row and column dimensions, multi-level parent subtotals, row/column dimension swapping, six aggregations (`sum`, `avg`, `min`, `max`, `count`, `countDistinct`) computed directly over filtered local source rows, `TableState.pivot` persistence in named views, and grand totals.
- Added the **Interactive Revenue Pivot** demo (`#standalone-pivot-table`) and API documentation contrasting Table Pivot Mode with `@pallattu/data`'s `pivotRows()` chart helper.
- Added four runnable StackBlitz starter templates under `starters/` (`vanilla-ts`, `react`, `vue`, `angular`) and launch links in `README.md` and product hero sections.

## [0.7.1] - 2026-12-08

- Split the playground and documentation portal into product-scoped entry pages (`Deck`, `Table`, `Charts`, `Foundations`) with flattened sidebar navigation.
- Updated repository, package homepage, and citation URLs to `https://deck.pallattu.dev`.
- Added [CITATION.cff](CITATION.cff), `"author": "Jacob George"` across all workspace manifests, and updated MIT copyright notices across root and package `LICENSE` files.
- Updated Angular and Babel development dependencies in `package-lock.json` to clear `npm audit` alerts (all runtime packages keep zero third-party dependencies).

## [0.7.0] - 2026-12-08

- Added `@pallattu/vue` (Vue 3 adapters with independent subpath entry points and SSR safety) and `@pallattu/angular` (standalone Angular adapters with `NgZone` isolation).
- Added standalone `<pallattu-table>` and `<pallattu-chart>` Web Components with JSON slot/attribute configuration and reconnection state preservation.
- Added Explain This Number metric lineage inspection, optional host-provided detail callbacks, cross-view handoff, and save/share state across KPI cards, charts, and tables.
- Added Studio typed parameters (`$param.*` bindings, visibility rules, conditional presentation) and page composition (collapsible sections, narrow-screen overrides, paginated print layouts).

## [0.6.0] - 2026-12-08

- Added Studio named views and bookmarks (`DeckBookmarkConfig`) with isolated view switching and persisted page, filter, and widget states.
- Added configurable Studio dashboard actions (`navigatePage`, `filter`, `resetFilters`) and back navigation bar.
- Added bullet, stacked area, 100% stacked area, treemap, and funnel chart families in `@pallattu/charts` and Studio.
- Added interval series and error bars, noncontiguous point selection and scatter lasso, and incremental streaming series updates (`appendPoints`, `patchLatestPoint`).

## [0.5.0] - 2026-12-06

- Added prior-period and window calculations (`lag`, `lead`, `diff`, `pctChange`, `rollingAvg`, `rollingSum`, `runningSum`, `rank`, `denseRank`, `shareOfTotal`) in `@pallattu/data` and Studio.
- Added derived table columns (`valueGetter`), custom aggregates (`countDistinct` and custom functions), multi-level remote grouping, remote select-all descriptors, batch draft editing, multi-range selection and fill, automatic row height, cell spanning (`colSpan`/`rowSpan`), typed OpenXML `.xlsx` export, create-chart-from-range, find-in-results, calculated columns, and RTL localization.
- Added small multiples (`ChartFacetConfig`), per-series styling, collision-aware data labels, and Studio standalone chart option parity.
- Resolved table issues `#7` through `#13` and upgraded Vitest dev tooling.

## [0.4.0] - 2026-12-03

- Added visual returns-report authoring in Studio (`config.relationships`, date grains, conditional distinct counts, post-aggregation calculated fields, and chart annotations).
- Split `@pallattu/react` into independent `@pallattu/react/table`, `@pallattu/react/charts`, and `@pallattu/react/deck` subpath exports.
- Preserved Studio save state and revision tracking across DOM remounts, and detached replaced React object/callback refs cleanly.

## [0.3.2] - 2026-12-03

- Fixed `@pallattu/react` repository metadata for npm provenance publishing.

## [0.3.1] - 2026-12-03

- Added `SaveCoordinator` to prevent Studio save races and fixed forwarded React instance refs under Strict Mode.
- Expanded Studio inspector controls and upgraded standalone demo pages with inline TypeScript/React code toggles and multi-level/streaming/remote Data Grid demos.

## [0.3.0] - 2026-12-03

- Added optional `@pallattu/react` adapter package (`PallattuTableView`, `PallattuChartView`, `PallattuDeckView`).
- Added 24-widget and 50-batch streaming benchmarks, widget comments, and provider-neutral natural-language authoring adapter.

## [0.2.0] - 2026-12-03

- Added SSR import safety tests, i18n dictionaries, RTL layout support, static/semantic config diagnostics, and `SECURITY.md`.
- Added widget convenience actions (duplicate, expand, inline title edit, manual refresh) and declarative `<pallattu-deck>` JSON `<script>` slot support.

## [0.1.0] - 2026-12-03

- Initial release of `@pallattu/data`, `@pallattu/layout`, `@pallattu/charts`, `@pallattu/table`, and `@pallattu/deck` with zero third-party runtime dependencies.
- Added docs portal, interactive theme builder, quick search, and isolated packed-tarball verification (`npm run verify:packages`).
