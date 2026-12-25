# Pallattu Flow Stateless SVG Service

Zero-dependency stateless Node HTTP service and container image that renders `@pallattu/flow` DSL and JSON diagrams directly to sandboxed `image/svg+xml`. Works as a direct Markdown image backend (`![diagram](https://your-host/svg/<encoded>)`) or behind an open diagram gateway without committing generated SVG files to Git repositories.

## Endpoints

| Route | Method | Description |
| --- | --- | --- |
| `/healthz` | `GET` | JSON liveness check (`{ "status": "ok" }`). |
| `/svg/:encoded` | `GET` | Decodes deflate/zlib base64url diagram payload, renders SVG with `Cache-Control: public, max-age=86400, immutable` and ETag (`304` support). |
| `/pallattu-flow/svg/:encoded` | `GET` | Open diagram gateway compatible encoded GET endpoint. |
| `/svg` | `POST` | Renders raw DSL/JSON (`text/plain`) or JSON (`{ source, theme, direction, padding }`). |
| `/pallattu-flow/svg` | `POST` | Open diagram gateway JSON envelope (`{ diagram_source, diagram_options }`) or plain text source. |

### Query Parameters & JSON Options

- `theme`: `'light' | 'dark'` (default `'light'`)
- `direction`: `'LR' | 'RL' | 'TB' | 'BT'`
- `padding`: `16..128` (default `32`)
- `format` / `language`: `'pallattu-flow' | 'pflow' | 'pallattu-flow-json' | 'dsl' | 'json' | 'auto'`
- `autoLayout`: `'false'` to preserve explicit coordinates in JSON payloads

## Build & Run Locally

From the repository root:

```bash
npx tsc -p extensions/svg-service/tsconfig.json --noEmit
npx vite build --config extensions/svg-service/vite.config.ts
node extensions/svg-service/dist/server.js
```

Test with curl:

```bash
curl -X POST http://127.0.0.1:8080/svg \
  -H 'Content-Type: text/plain' \
  --data-binary $'flow LR\napi(API Gateway) --> worker(Worker)'
```

## Container Usage

Build after running `npx vite build --config extensions/svg-service/vite.config.ts`:

```bash
docker build -t pallattu-flow-svg-service ./extensions/svg-service
docker run --rm -p 8080:8080 pallattu-flow-svg-service
```

### Environment Variables

- `HOST` (default `0.0.0.0`) and `PORT` (default `8080`)
- `PALLATTU_DEFAULT_THEME` (`light` or `dark`)
- `PALLATTU_MAX_SOURCE_BYTES` (default `65536`)
- `PALLATTU_MAX_ENCODED_BYTES` (default `65536`)
- `PALLATTU_CORS_ORIGIN` (optional CORS allow-origin header)

## Security Headers & Host Boundary

All SVG responses include `Content-Security-Policy: sandbox; default-src 'none'; style-src 'unsafe-inline'` and `X-Content-Type-Options: nosniff`. The service maintains zero persistence or credentials. Deploy TLS termination, authentication, and rate limiting in your reverse proxy or gateway layer.

## Privacy and Operator Responsibilities

This service is stateless and intended for self-hosting. Operators deploying it are responsible for network isolation, TLS, authentication, rate limiting, and any user-facing privacy or terms notices.