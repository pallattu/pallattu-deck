# Pallattu MCP on Cloudflare Workers

The `pallattu-mcp` Worker owns `mcp.pallattu.dev`. The [router](../mcp-core/router.mjs) selects a product by exact path. Each request creates a fresh MCP server. The Worker bundles the [ChatGPT widget](../chatgpt-flow/README.md) and the same [Flow tools](../mcp-flow/README.md) used by Node and Docker.

| Path | Behavior after deployment |
| --- | --- |
| `POST /flow` | Streamable HTTP for the six Flow tools and widget |
| `GET /healthz` | Returns `ok` |
| `GET /pallattu-flow/` | Public product, support and policy pages with review media under this prefix |
| Other paths | 404, including `/`, `/mcp` and `/flow/mcp` |

Keep `/` available for a future unified service. To add a product, register its handler under a distinct path in [index.mjs](index.mjs) and test its tools and isolation. Paths such as `/deck`, `/charts` and `/table` have no handlers yet.

## Run locally

Use Node.js 22.12 or newer, npm and Bash from the repository root. The npm commands fetch a pinned Wrangler CLI on demand. No Cloudflare credentials are needed for these checks.

```sh
npm ci
npm ci --prefix extensions/mcp-flow --ignore-scripts
npm run build:flow-plugin
npm run test:flow-plugin
npm run check:mcp-worker
npm run test:mcp-worker
```

The last command starts a temporary local Worker on port 8787, runs an SDK client through every tool and checks the HTML resource. Keep that port free. Use `npm run dev:mcp-worker` for interactive testing at `http://127.0.0.1:8787/flow`. The local command pins the host to loopback so the production domain cannot change the local Origin check.

## Deploy from GitHub

1. Check that the Cloudflare account has the active `pallattu.dev` zone and that `mcp.pallattu.dev` is unused. Leave DNS alone. The [custom domain](wrangler.jsonc) provisions DNS and TLS during deployment. The default workers.dev and preview URLs are disabled.
2. For the existing Worker, create an account token with **Individual Workers Editor** on `pallattu-mcp` and **Workers Routes Write** on `pallattu.dev`. An account owner must provision the Worker before an individual Worker can be selected. Copy the account ID from the account overview.
3. In GitHub repository settings, open **Secrets and variables → Actions**. Save `CLOUDFLARE_ACCOUNT_ID` and `CLOUDFLARE_API_TOKEN` as repository secrets. Never commit a token.
4. Under **Actions → Deploy Pallattu MCP**, run the [manual workflow](../../.github/workflows/deploy-mcp.yml) on `main`. It builds and tests locally, deploys, then verifies the public endpoint. Merging a change does not deploy it.
5. If certificate activation takes longer than the verification window, rerun `node extensions/mcp-flow/tests/worker-smoke.mjs --live` after HTTPS is ready. A failed post-deployment check does not roll back the Worker. Check deployment history before retrying.

Use `https://mcp.pallattu.dev/flow` as the MCP URL. Visiting that URL in a browser returns 405 because MCP calls use POST. For a browser check open `https://mcp.pallattu.dev/healthz`. When packaging, set `PUBLIC_ORIGIN=https://mcp.pallattu.dev` without a path. Complete the [ChatGPT verification steps](../chatgpt-flow/README.md) before submission.

## Operating limits

Access is anonymous. Diagram data is processed in memory and responses use `Cache-Control: no-store`. Avoid sensitive inputs and keep request payloads out of logs. The shared router enforces a 256 KiB request limit and checks browser origins. The Worker rate limit is shared across callers on each product path at each Cloudflare location, initially 600 requests per minute. Treat this as an approximate limit. Review CPU usage, errors and plan limits under realistic diagrams before wider rollout.
