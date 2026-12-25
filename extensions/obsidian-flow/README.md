# Pallattu Flow Obsidian Plugin

Zero-dependency Obsidian plugin that renders fenced `pallattu-flow`, `pflow`, and `pallattu-flow-json` code blocks directly inside Obsidian notes as static SVGs or interactive `PallattuFlow` canvases.

## Features

- Renders all 28 `@pallattu/flow/dsl` diagram syntaxes (including all 14 official UML 2.5 diagram types, C4, Cloud/K8s deploy, BPMN 2.0, packet bit-fields, requirements, and quadrant matrices) plus `FlowGraphConfig` JSON blocks.
- Adapts automatically to Obsidian's light and dark themes (`theme: "auto"` inspects `body.theme-dark`).
- Supports static SVG mode (fast, printable) and interactive canvas mode (`PallattuFlow` pan/zoom/minimap/fullscreen with automatic teardown via `ctx.addChild`).
- Renders accessible `role="alert"` diagnostics with HTML-escaped source when a block fails validation.

## Build & Vault Installation

From the monorepo root:

```bash
npm --prefix extensions/obsidian-flow run typecheck
npm --prefix extensions/obsidian-flow run build
```

Copy these three files into `<your-vault>/.obsidian/plugins/pallattu-flow/`:
- `extensions/obsidian-flow/dist/main.js`
- `extensions/obsidian-flow/manifest.json`
- `extensions/obsidian-flow/styles.css`

Then enable **Pallattu Flow** in Obsidian under **Settings -> Community plugins**.

## Automated Release Artifacts

Running `npm run verify:extensions` from the monorepo root validates `manifest.json`, `versions.json`, `styles.css`, and the bundled `dist/main.js`, and stages `main.js`, `manifest.json`, and `styles.css` under `dist-extensions/obsidian-flow/`. On `v*` release tags, [.github/workflows/release.yml](../../.github/workflows/release.yml) attaches these three Obsidian release files directly to the GitHub Release alongside `release-manifest.json`.

## Offline & Security Boundary

Runs 100% locally inside Obsidian with zero network requests, zero telemetry, and zero external runtime dependencies.

## Privacy and Permissions

This plugin renders diagrams locally inside your Obsidian vault with no external network requests and zero telemetry.