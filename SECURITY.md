# Security Policy

## Scope

This policy covers:

- All npm workspace packages under `@pallattu/*`: `data`, `layout`, `transport`, `ingest`, `charts`, `table`, `deck`, `flow`, `ui`, `schedule`, `forms`, `query`, `diff`, `export`, `react`, `vue`, `angular`, and `svelte`.
- Extensions and services under `extensions/`: `browser-flow`, `vscode-flow`, `obsidian-flow`, `svg-service`, `mcp-flow`, `chatgpt-flow`, and `mcp-worker`.
- Hosted static showcase sites and Workers: `*.pallattu.dev` and `mcp.pallattu.dev`.

Support status: Pallattu Deck is maintained as a personal, noncommercial open-source project by Jacob George on a best-effort basis with no formal SLA.

## Reporting a Vulnerability

If you discover a security vulnerability, please report it privately rather than opening a public GitHub issue.

- **GitHub Security Advisories (preferred):** Use **Security -> Report a vulnerability** at [pallattu/pallattu-deck/security/advisories/new](https://github.com/pallattu/pallattu-deck/security/advisories/new).
- **What to include:** Affected package, extension, or endpoint, version or commit, minimal reproduction steps using synthetic data, expected vs. actual behavior, and potential impact.
- **Do not include:** Credentials, tokens, API keys, or confidential user diagrams.

## Safe Testing Rules

- Only test against local instances or systems you own.
- Avoid denial-of-service, spam, or automated abuse against hosted `*.pallattu.dev` or `mcp.pallattu.dev` endpoints.
