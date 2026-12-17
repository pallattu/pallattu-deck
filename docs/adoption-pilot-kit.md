# Adoption Pilot Evaluation Kit

Structured pilot tasks, pre-session verification steps, hand-checked expected values, and feedback capture templates for running the three standalone product adoption pilots (**Table**, **Charts**, and **Studio**) plus the five-team **Explain this number** workflow study tracked in [BACKLOG.md](../BACKLOG.md).

---

## Pre-Session Checklist (Maintainer)

1. Confirm the clean build and isolated consumer verification pass on the target revision:
   ```bash
   npm run build && npm run verify:packages && npm run typecheck && npm test
   ```
2. Capture the exact commit SHA (`git rev-parse --short HEAD`) and installed package versions.
3. Share only the public README and installation guide for the product being evaluated:
   - Table: [packages/table/README.md](../packages/table/README.md)
   - Charts: [packages/charts/README.md](../packages/charts/README.md)
   - Studio: [packages/deck/README.md](../packages/deck/README.md)
   - Framework adapters: [packages/react/README.md](../packages/react/README.md), [packages/vue/README.md](../packages/vue/README.md), [packages/angular/README.md](../packages/angular/README.md), [packages/svelte/README.md](../packages/svelte/README.md)
4. Instruct participants to install only the target package (and framework wrapper if used) without referencing monorepo workspace source aliases.

---

## Pilot 1: Standalone Table (`@pallattu/table`)

**Goal:** Verify a host team can install `@pallattu/table`, render its own rows without Studio CSS, edit a record, recover from a rejected save, restore a named view, and assess self-service pivot/grouping needs.

### Participant Tasks
1. Install `@pallattu/table` (or `@pallattu/react/table`, `@pallattu/vue/table`, `@pallattu/angular/table`, `@pallattu/svelte/table`).
2. Mount a grid with a 6-order dataset (or representative host rows with pre-computed totals).
3. Edit a cell value and test both:
   - A rejected save callback (confirm the prior value restores cleanly).
   - A retry that succeeds (confirm updated total).
4. Save a named view (`North`, filter + sort + column widths), modify state, and reopen the saved view.
5. Try multi-level row grouping and ask how frequently the team needs to flip dimensions or switch aggregations (`sum` vs `avg`) in the UI without developer configuration changes.

### Reference Benchmark / Expected Check
- Baseline internal dry run: 6 sample orders, initial total `640` rendered in `102 ms`; rejected edit restored `80`, accepted retry saved `95`, reopened `North` view retained accepted edits (`375` total). Nested grouping reproduced `315` (January) and `350` (February).

---

## Pilot 2: Standalone Charts (`@pallattu/charts` or Subpath)

**Goal:** Verify a team can install standalone `@pallattu/charts` (or a single-family subpath like `@pallattu/charts/cartesian` or `@pallattu/charts/pie`), plot its own series, explore points by keyboard, and verify exported SVG/PNG outputs match on-screen visuals.

### Participant Tasks
1. Install `@pallattu/charts` and render a chart with long category labels, negative/positive large currency values, or a dense series (`10,000` points).
2. Navigate marks with `Tab`, `ArrowRight`/`ArrowLeft`, `Enter`, and `Escape` without using a mouse, verifying category, series name, and value readability.
3. Resize the container between narrow (`320 px`) and wide (`720 px` / `960 px`) widths in both light and dark themes.
4. Export SVG and PNG files and visually compare legend labels, colors, axes, and annotations against the live viewport.

### Reference Benchmark / Expected Check
- Baseline internal dry run: first mark verified in `36 ms`; `Tab` and `Enter` selected January enterprise revenue (`$2,650,000`) while retaining focus on the mark; `320 px` and `720 px` exports in both themes preserved legend, series colors, and annotations; `10,000`-point line rendered `500` downsampled points with disclosure.

---

## Pilot 3: Embeddable Studio (`@pallattu/deck`) + Explain This Number

**Goal:** Have an analyst or host engineer mount `@pallattu/deck`, build the returns report without writing custom report math, and complete a metric-reconciliation walkthrough.

### Participant Tasks (Returns Report)
1. Mount `@pallattu/deck` with the host providing the [returns fixture](../examples/returns-report-fixture.ts) datasets (`orders` and `returns`) and a save/load storage callback.
2. In Studio authoring UI, define:
   - Relationship joining `returns.orderId -> orders.id`.
   - Distinct conditional count of returned orders alongside eligible orders.
   - Calculated return rate expression (`returned / eligible`) and a chart annotation.
3. Save the report, reload it from host storage, and compare displayed monthly rates.
4. *(Explain This Number Workflow)* Click the `8%` return rate KPI/point/subtotal, inspect numerator and denominator separately, split by product, save a shareable question bookmark (`#studio/explain-number`), and verify duplicate return rows on the same order count once (`8` returned orders out of `100` eligible orders).

### Hand-Checked Expected Results
- **January:** `50%`
- **February:** `0%` (zero-return month)
- **March:** `75%`
- **Overall Explain-this-number fixture:** `8%` (`8` unique returned orders / `100` eligible orders, deduplicated across multi-entry return rows).
- Verify shareable URLs contain no raw row/record payloads.

---

## Session Capture Scorecard Template

Copy one block per pilot session into your notes or linked GitHub issue:

```markdown
### Pilot Session Report
- **Product / Scope:** Table | Charts | Studio | Explain-This-Number
- **Revision SHA & Package Version:** `<sha>` / `<version>`
- **Participant Team / Role:** <role>
- **Environment:** <OS>, <Browser + version>, <Framework + version>
- **Dataset Summary:** <row/point count, source type>
- **Time to First Verified Result:** <seconds/minutes from npm install>
- **Steps Completed Unassisted:** <list>
- **Steps Requiring Help / Guide Gaps:** <list exact doc gaps>
- **Incorrect Results, Focus Issues, or Lost Work:** <none or repro steps>
- **Table Pivot Frequency (if Table pilot):** Never | Monthly | Weekly | Daily (and needed UI controls)
- **Would Team Adopt Workflow / Run Second Metric?:** Yes | No (notes)
- **Linked Issues:** #<id>
```
