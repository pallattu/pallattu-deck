# Pallattu Flow MCP server

Use Flow from a local MCP client over stdio or expose a stateless Streamable HTTP endpoint. The server runs with or without the [ChatGPT widget](../chatgpt-flow/README.md). It requires no model API key.

## Local setup

Use Node.js 22+ from the monorepo root. The private extension has its own lockfile for the MCP SDK and Zod. The root workspace supplies TypeScript, Vite and the local Flow package.

```sh
npm ci
npm ci --prefix extensions/mcp-flow
npm run build:flow-plugin
npm run test:flow-plugin
node extensions/mcp-flow/src/server.mjs
```

Check `GET http://127.0.0.1:8787/healthz`. Connect an MCP client to `http://127.0.0.1:8787/flow` with Streamable HTTP. POST returns JSON. There is no event stream, GET session or durable state. For stdio use the following client configuration, replacing the absolute checkout path.

```json
{
  "mcpServers": {
    "pallattu-flow": {
      "command": "node",
      "args": ["/path/to/pallattu-deck/extensions/mcp-flow/src/server.mjs", "--stdio"]
    }
  }
}
```

## Tool contract

Every call includes `source`, a string of raw Flow DSL or schema version 1 JSON. Never send the surrounding Markdown fences. See the [client recipe](../../docs/recipes.md#45-flow-mcp-tools).

| Tool | Additional input | Result |
| --- | --- | --- |
| create_diagram | None | Source and diagram kind, with interactive view when enabled |
| render_diagram | None | Existing source in the same view |
| update_diagram | before, after | New source after one unique literal replacement |
| validate_diagram | None | Counts or a tool error |
| convert_diagram | format of json or dsl | Converted source. Keep JSON for positions and metadata |
| export_diagram | format of svg or json | File text in content and suggested filename in structuredContent |

Example source for a sequence diagram. Leave spaces around message arrows.

```pflow
sequence
Client ->> API: Submit
API -->> Client: Accepted
```

Use the latest returned source or the user's shared revision for each follow-up. Use the full updated JSON with render_diagram when a change spans several parts of a graph. A missing or ambiguous match returns an error. The caller owns persistence and must decide whether to share the data.

## Hosting

See the [Cloudflare Worker](../mcp-worker/README.md) for the shared product host. Node also accepts the original `/mcp` path for existing clients.

Build the widget-enabled container from the root. Override the default command with `--stdio` for local clients. For headless HTTP run the Node entry point without arguments.

```sh
docker build -f extensions/mcp-flow/Dockerfile -t pallattu-flow-mcp .
docker run --rm -p 127.0.0.1:8787:8787 pallattu-flow-mcp
```

The Node entry point reads `HOST` (default 127.0.0.1) and `PORT` (default 8787). The container listens on all interfaces. Set `PUBLIC_ORIGIN` to the exact external HTTPS origin, without a trailing slash, and preserve its Host header at the proxy. Only loopback hosts on the listening port and the configured public host are accepted on /flow and /mcp. Browser requests with an Origin header must come from the configured origin, ChatGPT or loopback.

This is an anonymous, read-only service. It processes user-supplied diagrams in memory and does not persist them. The tool result returns the source to the client. Before shared deployment, terminate TLS, limit rates and concurrent work, restrict request logging and isolate the process with resource limits. Keep sensitive diagrams on a trusted private deployment. Treat exported SVG as a document and use an image element or sandboxed viewer. HTTP bodies are capped at 256 KiB. Source and normalized JSON are each limited to 49,152 characters. Views allow up to 150 nodes, 300 edges, 50 groups, 30 sequence participants and 200 messages.
