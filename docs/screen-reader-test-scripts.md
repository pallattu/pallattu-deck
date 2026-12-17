# Screen-Reader & WCAG 2.2 AA Manual Test Scripts

Manual verification scripts for VoiceOver (macOS) and NVDA (Windows) covering the three critical journeys tracked in [BACKLOG.md](../BACKLOG.md) and [release-evidence.md](release-evidence.md). Automated Chromium, Firefox, and WebKit checks cover DOM/ARIA assertions (`tests/e2e/table-localization.spec.ts`, `tests/e2e/charts-c3.spec.ts`, `tests/e2e/studio-returns-report.spec.ts`, `tests/e2e/a11y.spec.ts`); these scripts validate real spoken announcements and focus order with assistive technology.

---

## Setup Before Testing

1. Serve the target build cleanly:
   - Production static portal: `npm run build:demo && npx vite preview --outDir dist-demo`
   - Or local dev playground: `npm run dev`
2. Record exact versions before starting:
   - Git commit SHA (`git rev-parse --short HEAD`)
   - OS + version (e.g., macOS `15.x`, Windows `11`)
   - Browser + exact version (Safari / Chromium / Firefox)
   - Screen reader + exact version (VoiceOver / NVDA)
3. Complete each script **using keyboard only** (no mouse or trackpad pointer).

---

## Script 1: Table Edit, Rejected Save Rollback & Retry (`@pallattu/table`)

**Target Demo:** `#example/standalone-custom-table` (with Save Mode set to `Reject & Rollback`, then `Instant`) or isolated Table pilot harness.

| Step | Keyboard Action (VoiceOver / NVDA) | Expected Focus & Spoken Announcement | Pass / Fail |
| --- | --- | --- | --- |
| 1 | `Tab` into the data grid; move to an editable numeric cell with `ArrowRight` / `ArrowDown`. | Focus enters the grid cell; screen reader speaks column header, row index, and current cell value. | |
| 2 | Press `Enter` or `F2`, type an invalid/rejected value, and press `Enter`. | Input field has accessible column/row name; on save rejection, live-region alert (`role="alert"`) announces the error and restored original value. | |
| 3 | Locate the Retry / Edit control or reopen the cell with `Enter`, enter a valid value (`95`), and press `Enter`. | Screen reader announces the accepted edit; computed subtotal / row total updates consistently. | |
| 4 | Press `Escape` (if editing) and move focus across cells. | Focus stays visible on the active cell in the grid and never jumps unexpectedly to `<body>`. | |

---

## Script 2: Charts Keyboard Exploration & Export (`@pallattu/charts`)

**Target Demo:** `#example/standalone-explorer` or `#example/standalone-series-styling` (test in both Light and Dark themes).

| Step | Keyboard Action (VoiceOver / NVDA) | Expected Focus & Spoken Announcement | Pass / Fail |
| --- | --- | --- | --- |
| 1 | `Tab` onto the chart container (`role="img"` or interactive chart region). | Screen reader speaks the chart accessible name (`<title>`) and data summary (`<desc>`). | |
| 2 | `Tab` to the first interactive mark (or series slider on dense `>120`-point charts) and press `ArrowRight` / `ArrowLeft`. | Each step moves visible focus cleanly; spoken output identifies category, series name, and formatted value. | |
| 3 | Press `Enter` on a mark, then press `Escape`. | Selection state updates and announces cleanly; `Escape` dismisses tooltip/selection while keeping keyboard focus on the chart mark. | |
| 4 | `Tab` to the chart's Export SVG / PNG control and press `Enter`. | Control has clear accessible button name (`aria-label` / text) and triggers download without trapping focus. | |

---

## Script 3: Studio Save, Conflict Recovery & Reopen (`@pallattu/deck`)

**Target Demo:** `#studio/returns-report` (Returns Report template).

| Step | Keyboard Action (VoiceOver / NVDA) | Expected Focus & Spoken Announcement | Pass / Fail |
| --- | --- | --- | --- |
| 1 | `Tab` to the Studio **Save** button (enable **Save Conflict / Slow** simulation first if testing error path) and activate with `Enter`. | Live status region announces saving/failure clearly while focus remains on the **Save** button. | |
| 2 | Resolve conflict / switch back to normal save and press `Enter` on **Save**. | Live region announces save success without losing button focus. | |
| 3 | Reload or reopen the saved report (`#studio/returns-report`) and navigate headings/widgets with screen-reader heading/landmark shortcuts (`VO+U` or `NVDA+F7` / `H`). | Report title, monthly rates (`50%`, `0%`, `75%`), and chart annotation text are discoverable in logical reading order. | |
| 4 | *(Optional)* Trigger **Explain this number** on `8%` returns and press `Escape` to close the panel. | Dialog/drawer opens with labeled numerator/denominator controls and restores focus to the trigger control on close. | |

---

## Release Evidence Record Template

Paste completed runs into [release-evidence.md](release-evidence.md):

```markdown
### Manual Screen-Reader Sign-Off (<Revision SHA>)
- **Environment:** <OS>, <Browser + version>, <VoiceOver/NVDA + version>
- **Table (Edit / Rollback / Retry):** PASS | FAIL (Focus: <notes>; Spoken output: <notes>)
- **Charts (Explore / Escape / Export):** PASS | FAIL (Focus: <notes>; Spoken output: <notes>)
- **Studio (Save Conflict / Reopen):** PASS | FAIL (Focus: <notes>; Spoken output: <notes>)
- **Linked Defects:** None | #<issue> (Retested: <sha>)
```
