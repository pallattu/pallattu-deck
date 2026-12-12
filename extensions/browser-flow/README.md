# Pallattu Flow Browser Extension

Zero-dependency Manifest V3 browser extension that renders `pallattu-flow`, `pflow`, and `pallattu-flow-json` Markdown code blocks directly inside hosted Git repository views (GitHub, Gist, GitLab, Bitbucket, Codeberg) without modifying repository files or making external network requests.

## Features

- Runs 100% locally inside the browser page with zero extension permissions or outbound network calls.
- Supports all `@pallattu/flow` diagram families via `@pallattu/flow/markdown`.
- Non-destructive enhancement: keeps the original `<pre>` source block available via an accessible `Diagram` / `Source` header toggle.
- Watches SPA navigation via `MutationObserver` and adapts live to light and dark repository themes.

## Build

From the repository root:

```bash
npx tsc -p extensions/browser-flow/tsconfig.json --noEmit
npx vite build --config extensions/browser-flow/vite.config.ts
```

This writes the self-contained content script bundle to `extensions/browser-flow/dist/content.js`.

## Load Unpacked

1. Open `chrome://extensions` (or Edge `edge://extensions`).
2. Enable **Developer mode**.
3. Click **Load unpacked** and select the `extensions/browser-flow/` directory.

For self-hosted Git domains, add matching URL patterns to `content_scripts[0].matches` in `manifest.json`.
