# Pallattu Release Evidence & Benchmark Report

Generated at: `2026-12-18T07:12:45.036Z`
Git revision: `ed3a081`
Runtime: Node `v22.23.2` on `darwin-arm64`

Repeat this verification locally with `npm run verify:bench` (or regenerate this report with `node scripts/verify-bench.mjs --write`). Include `PW_CROSS_BROWSER=1` when Firefox and WebKit Playwright binaries are installed.

## 1. Foundation Policy & Bundle Measurements

- All 13 foundation packages (`@pallattu/data`, `@pallattu/layout`, `@pallattu/transport`, `@pallattu/ingest`, `@pallattu/export`, `@pallattu/schedule`, `@pallattu/flow`, `@pallattu/query`, `@pallattu/diff`, `@pallattu/forms`, `@pallattu/ui`, `@pallattu/charts`, `@pallattu/table`) verified with `"dependencies": {}` (zero external runtime dependencies).
- Demo production build (`dist-demo`): max JS chunk `pallattu-ui-vtdEGQWm.js` at `357.84 kB` raw (`75.63 kB` gzip), under the 500 kB Vite warning limit.

| Artifact | Raw Size | Gzip Size |
| --- | ---: | ---: |
| `@pallattu/data` | 45.00 kB | 11.90 kB |
| `@pallattu/layout` | 9.15 kB | 2.85 kB |
| `@pallattu/transport` | 34.85 kB | 9.53 kB |
| `@pallattu/ingest` | 81.37 kB | 21.76 kB |
| `@pallattu/export (root)` | 27.99 kB | 7.67 kB |
| `@pallattu/export/pdf` | 69.11 kB | 20.39 kB |
| `@pallattu/export/pptx` | 99.19 kB | 25.21 kB |
| `@pallattu/export (shared zip chunk)` | 38.74 kB | 11.68 kB |
| `@pallattu/schedule` | 68.07 kB | 17.82 kB |
| `@pallattu/flow (root + chunks)` | 344.64 kB | 86.63 kB |
| `@pallattu/flow/core (+ chunks)` | 190.93 kB | 43.26 kB |
| `@pallattu/flow/sequence (+ chunks)` | 201.24 kB | 46.09 kB |
| `@pallattu/flow/gitgraph (+ chunks)` | 196.17 kB | 45.04 kB |
| `@pallattu/flow/timeline (+ chunks)` | 193.58 kB | 44.27 kB |
| `@pallattu/flow/journey (+ chunks)` | 197.59 kB | 45.16 kB |
| `@pallattu/flow/packet (+ chunks)` | 192.57 kB | 44.11 kB |
| `@pallattu/flow/quadrant (+ chunks)` | 193.47 kB | 44.01 kB |
| `@pallattu/flow/timing (+ chunks)` | 198.91 kB | 45.58 kB |
| `@pallattu/flow/editor (+ chunks)` | 526.44 kB | 121.29 kB |
| `@pallattu/flow/dsl (+ chunks)` | 261.22 kB | 53.68 kB |
| `@pallattu/flow/markdown (+ chunks)` | 474.33 kB | 109.17 kB |
| `@pallattu/query` | 69.55 kB | 17.36 kB |
| `@pallattu/diff` | 49.67 kB | 12.28 kB |
| `@pallattu/forms` | 48.45 kB | 12.12 kB |
| `@pallattu/ui (root + chunks)` | 524.83 kB | 141.78 kB |
| `@pallattu/ui/tokens (+ chunks)` | 90.80 kB | 14.39 kB |
| `@pallattu/ui/primitives (+ chunks)` | 135.39 kB | 25.84 kB |
| `@pallattu/ui/tabs (+ chunks)` | 104.88 kB | 19.07 kB |
| `@pallattu/ui/accordion (+ chunks)` | 108.45 kB | 20.39 kB |
| `@pallattu/ui/stepper (+ chunks)` | 108.06 kB | 20.28 kB |
| `@pallattu/ui/dialog (+ chunks)` | 109.45 kB | 20.50 kB |
| `@pallattu/ui/menu (+ chunks)` | 107.46 kB | 19.79 kB |
| `@pallattu/ui/toast (+ chunks)` | 111.64 kB | 21.06 kB |
| `@pallattu/ui/kanban (+ chunks)` | 126.79 kB | 24.62 kB |
| `@pallattu/ui/calendar (+ chunks)` | 126.83 kB | 25.76 kB |
| `@pallattu/ui/timeline (+ chunks)` | 108.68 kB | 20.57 kB |
| `@pallattu/ui/command (+ chunks)` | 115.18 kB | 22.18 kB |
| `@pallattu/ui/split-pane (+ chunks)` | 110.72 kB | 20.85 kB |
| `@pallattu/ui/date-picker (+ chunks)` | 122.19 kB | 24.63 kB |
| `@pallattu/ui/combobox (+ chunks)` | 112.23 kB | 20.82 kB |
| `@pallattu/ui/tree (+ chunks)` | 114.17 kB | 21.67 kB |
| `@pallattu/ui/popover (+ chunks)` | 110.63 kB | 19.76 kB |
| `@pallattu/ui/segmented (+ chunks)` | 113.97 kB | 21.17 kB |
| `@pallattu/ui/navigation (+ chunks)` | 111.65 kB | 20.79 kB |
| `@pallattu/ui/slider (+ chunks)` | 105.44 kB | 19.11 kB |
| `@pallattu/ui/file-upload (+ chunks)` | 148.41 kB | 29.84 kB |
| `@pallattu/ui/app-shell (+ chunks)` | 109.47 kB | 20.56 kB |
| `@pallattu/ui/carousel (+ chunks)` | 146.76 kB | 29.57 kB |
| `@pallattu/ui/toolbar (+ chunks)` | 108.46 kB | 20.30 kB |
| `@pallattu/ui/context-menu (+ chunks)` | 109.35 kB | 20.72 kB |
| `@pallattu/ui/rating (+ chunks)` | 101.90 kB | 18.37 kB |
| `@pallattu/ui/otp (+ chunks)` | 101.57 kB | 18.44 kB |
| `@pallattu/ui/color-picker (+ chunks)` | 106.81 kB | 20.11 kB |
| `@pallattu/ui/transfer (+ chunks)` | 108.50 kB | 20.29 kB |
| `@pallattu/charts (root + chunks)` | 453.83 kB | 143.60 kB |
| `@pallattu/charts/core (+ chunks)` | 89.72 kB | 25.96 kB |
| `@pallattu/charts/pie (+ chunks)` | 88.22 kB | 25.44 kB |
| `@pallattu/charts/kpi (+ chunks)` | 86.88 kB | 24.89 kB |
| `@pallattu/charts/cartesian (+ chunks)` | 167.47 kB | 48.97 kB |
| `@pallattu/charts/horizontal-bar (+ chunks)` | 97.98 kB | 28.34 kB |
| `@pallattu/charts/scatter (+ chunks)` | 101.58 kB | 30.00 kB |
| `@pallattu/charts/analytical (+ chunks)` | 107.65 kB | 30.72 kB |
| `@pallattu/charts/funnel (+ chunks)` | 99.02 kB | 29.15 kB |
| `@pallattu/charts/treemap (+ chunks)` | 108.03 kB | 32.27 kB |
| `@pallattu/charts/bullet (+ chunks)` | 106.77 kB | 31.02 kB |
| `@pallattu/charts/gantt (+ chunks)` | 101.85 kB | 29.91 kB |
| `@pallattu/charts/sankey (+ chunks)` | 97.53 kB | 28.22 kB |
| `@pallattu/charts/geo (+ chunks)` | 118.95 kB | 35.46 kB |
| `@pallattu/charts/gauge (+ chunks)` | 96.16 kB | 28.05 kB |
| `@pallattu/charts/radar (+ chunks)` | 98.59 kB | 28.94 kB |
| `@pallattu/charts/dumbbell (+ chunks)` | 95.33 kB | 27.37 kB |
| `@pallattu/charts/calendar (+ chunks)` | 105.07 kB | 31.35 kB |
| `@pallattu/charts/candlestick (+ chunks)` | 94.52 kB | 27.32 kB |
| `@pallattu/charts/sunburst (+ chunks)` | 106.41 kB | 31.94 kB |
| `@pallattu/charts/facets (+ chunks)` | 84.78 kB | 25.36 kB |
| `@pallattu/charts/canvas (+ chunks)` | 74.74 kB | 23.28 kB |
| `@pallattu/charts/geo-presets (+ chunks)` | 12.58 kB | 4.21 kB |
| `@pallattu/table` | 429.21 kB | 105.67 kB |
| `@pallattu/table/xlsx` | 20.57 kB | 6.19 kB |
| `@pallattu/deck` | 412.05 kB | 91.53 kB |
| `@pallattu/deck/style.css` | 25.19 kB | 4.58 kB |
| `@pallattu/react` | 2.58 kB | 0.71 kB |
| `@pallattu/vue` | 2.58 kB | 0.71 kB |
| `@pallattu/angular` | 0.52 kB | 0.19 kB |
| `@pallattu/svelte` | 2.33 kB | 0.73 kB |

## 2. Browser Performance Benchmarks (Chromium 159.0.8154.6, 3 Measured Trials)

| Workload | Metric | Median | P95 | Result |
| --- | --- | ---: | ---: | --- |
| 100K-Point Canvas Scatter (`@pallattu/charts`) | Initial render | 67.1 ms | 100.2 ms | 1 canvas layer, 22 SVG axis nodes |
| 100K-Point Canvas Scatter (`@pallattu/charts`) | Pointer hit-test hover | 33.2 ms | 33.7 ms | 0 console errors |
| 100K-Point Canvas Scatter (`@pallattu/charts`) | Zoom rerender | 33.5 ms | 34.4 ms | Frame budget passed |
| 100K-Row x 8-Col Grid (`@pallattu/table`) | Initial mount | 33.7 ms | 33.8 ms | Max 29 rendered DOM rows |
| 100K-Row x 8-Col Grid (`@pallattu/table`) | 10 full-height scroll jumps | 33.4 ms | 33.8 ms | Virtualized window bounded |
| 100K-Row x 8-Col Grid (`@pallattu/table`) | Numeric descending sort | 66.9 ms | 67.2 ms | Passed |
| 100K-Row x 8-Col Grid (`@pallattu/table`) | Search filter | 33.1 ms | 33.4 ms | Passed |
| 120-Column x 2K-Row Virtual Grid | Initial mount | 33.2 ms | 33.5 ms | Max 16 DOM header cells |
| 120-Column x 2K-Row Virtual Grid | 5 horizontal scroll jumps | 33.6 ms | 34.2 ms | Column virtualization active |
| 6-Widget Studio Deck (2K rows) | Initial mount | 33.3 ms | 33.4 ms | 0 leaked roots over 4 remounts |
| 6-Widget Studio Deck (2K rows) | Cross-filter propagation | 33.1 ms | 33.5 ms | Passed |
| Flow Pan & Zoom (50n / 80e, 108 frames) | Viewport update / rAF frame | 0.1 ms / 16.7 ms | 0.3 ms / 17.5 ms | 47 frames > 16.7ms (0 > 33.3ms), 0 DOM rebuilds (full render 1.7 ms) |
| Flow Pan & Zoom (250n / 400e, 108 frames) | Viewport update / rAF frame | 0.1 ms / 16.7 ms | 0.6 ms / 17.5 ms | 53 frames > 16.7ms (0 > 33.3ms), 0 DOM rebuilds (full render 5.3 ms) |

> **Flow Pan & Zoom Profile Note:** Prior to viewport-only fast-path updates (`updateFlowViewport()`), `setViewport()` invoked full `renderFlowCanvas()` on every frame, spending 1.3 ms median (50n/80e) and 4.1 ms median / 4.7 ms P95 (250n/400e) rebuilding all DOM/SVG nodes across all 72/72 measured baseline frames (2 trials). With `updateFlowViewport()`, 0/108 frames tear down canvas nodes while full canvas rebuild cost remains 1.7 ms (50n/80e) and 5.3 ms (250n/400e).

## 3. Accessibility & Theme Contrast Verification Matrix

Checks ARIA grid roles/counts/keyboard sort and selection (`@pallattu/table`), `svg[role="img"]` title/desc and keyboard mark selection (`@pallattu/charts`), and region semantics, edit-mode keyboard Escape focus restoration, and light/dark WCAG AA contrast ratios >= 4.5:1 (`@pallattu/deck`).

| Browser | Status | Table ARIA & Keys | Charts ARIA & Keys | Studio Focus & Escape | Contrast (Light / Dark) | Console Errors |
| --- | --- | --- | --- | --- | --- | ---: |
| Chromium (159.0.8154.6) | Passed | Passed (grid/sort/select) | Passed (img/title/Enter) | Passed (Escape focus) | 17.9:1 / 14.0:1 | 0 |

<!-- manual-verification-records:start -->

### Chart Readability, Keyboard Exploration & Export Fidelity

Verified in the isolated `@pallattu/charts` packed consumer (`tests/e2e/charts-pilot-verification.spec.ts` and `packages/charts/tests/readability-keyboard-export.test.ts`) using representative pilot workloads with long category/legend labels, large currency values (`$12,450,000,000` and `-$1,350,000,000`), and 10,000-point dense series across narrow (`320px`) and wide (`960px`) layouts in both light (`#ffffff`) and dark (`#0f172a`) themes:

- **Readability & Bounds Clamping:** Updated `appendXAxisLabel` (`computeXAxisLabelLayout`) and `appendChartAnnotations` in `packages/charts/src/svg-helpers.ts`, `cartesian-axes.ts`, `render-horizontal-bar.ts`, and `render-canvas-plot.ts` so X-axis tick labels, annotation labels, and `$12.45B`-scale Y-axis margins stay inside SVG bounds without overlapping or clipping.
- **Keyboard Exploration:** Added `bindFocusableSvgMark` (`cartesian-bars.ts`, `cartesian-lines.ts`, `render-horizontal-bar.ts`, `render-pie.ts`, `chart-dom-scaffold.ts`) so read-only charts without `onSelect` expose focusable marks and tooltips, plus `sampleDenseSeriesPoints` (`packages/charts/src/dense-keyboard.ts`) and a 2-node keyboard hitbox (`data-pc-dense-hitbox`) on dense (`>120` pt) SVG line/area charts supporting `ArrowLeft`/`ArrowRight`/`Home`/`End`, `ArrowUp`/`ArrowDown` series switching, `Enter`/`Space` selection, and `Escape` tooltip dismissal (`26` total SVG nodes at 10K points).
- **SVG & PNG Export Fidelity:** Added `resolveExportThemeColors` (`packages/charts/src/export-svg.ts`) to enforce `>= 4.5:1` contrast when exporting with light or dark `background` overrides, and wired `buildPieExportLegendItems` (`packages/charts/src/chart-export-actions.ts`, `chart-core.ts`) so Pie/Donut SVG and 2x PNG exports include slice legends alongside axis, series, and annotation colors.
