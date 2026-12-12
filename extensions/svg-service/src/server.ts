import { createServer, type HttpServer, type IncomingMessage, type ServerResponse } from 'node:http';
import {
  DEFAULT_MAX_SOURCE_BYTES,
  handleDiagramRequest,
  type DiagramServiceOptions,
} from './handler.js';

export interface DiagramServerListenOptions extends DiagramServiceOptions {
  port?: number;
  host?: string;
}

export { encodeDiagramPayload, decodeDiagramPayload, PayloadError } from './codec.js';
export { handleDiagramRequest } from './handler.js';
export type { DiagramHttpRequest, DiagramHttpResponse, DiagramServiceOptions } from './handler.js';

function readRequestBody(req: IncomingMessage, maxBytes: number): Promise<string> {
  return new Promise((resolvePromise, rejectPromise) => {
    const chunks: Uint8Array[] = [];
    let totalBytes = 0;
    let settled = false;

    req.on('data', (chunk) => {
      if (settled) return;
      totalBytes += chunk.byteLength;
      if (totalBytes > maxBytes) {
        settled = true;
        rejectPromise(new Error('PAYLOAD_TOO_LARGE'));
        req.destroy();
        return;
      }
      chunks.push(chunk);
    });

    req.on('end', () => {
      if (settled) return;
      settled = true;
      resolvePromise(chunks.length === 0 ? '' : Buffer.concat(chunks).toString('utf8'));
    });

    req.on('error', (err) => {
      if (settled) return;
      settled = true;
      rejectPromise(err);
    });
  });
}

function writeJsonError(res: ServerResponse, status: number, code: string, error: string): void {
  if (res.headersSent || res.writableEnded) return;
  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store',
    'X-Content-Type-Options': 'nosniff',
  });
  res.end(JSON.stringify({ error, code }));
}

export function createDiagramServer(options: DiagramServiceOptions = {}): HttpServer {
  const maxBodyBytes = Math.max(options.maxSourceBytes ?? DEFAULT_MAX_SOURCE_BYTES, 128 * 1024);

  return createServer((req, res) => {
    const method = (req.method ?? 'GET').toUpperCase();
    const url = req.url ?? '/';

    const dispatch = (body: string): void => {
      const response = handleDiagramRequest(
        {
          method,
          url,
          headers: req.headers,
          body,
        },
        options
      );
      if (res.writableEnded) return;
      res.writeHead(response.status, response.headers);
      res.end(response.body);
    };

    if (method === 'GET' || method === 'HEAD' || method === 'OPTIONS') {
      dispatch('');
      return;
    }

    readRequestBody(req, maxBodyBytes)
      .then((body) => dispatch(body))
      .catch((err: unknown) => {
        const message = err instanceof Error ? err.message : String(err);
        if (message === 'PAYLOAD_TOO_LARGE') {
          writeJsonError(res, 413, 'PAYLOAD_TOO_LARGE', `Request body exceeds ${maxBodyBytes} bytes.`);
          return;
        }
        writeJsonError(res, 400, 'REQUEST_READ_ERROR', message);
      });
  });
}

export function startDiagramServer(options: DiagramServerListenOptions = {}): HttpServer {
  const port = options.port ?? Number(process.env.PORT ?? 8080);
  const host = options.host ?? process.env.HOST ?? '0.0.0.0';
  const server = createDiagramServer(options);
  server.listen(port, host);
  return server;
}

const isMainEntry =
  typeof process !== 'undefined' &&
  Array.isArray(process.argv) &&
  typeof process.argv[1] === 'string' &&
  import.meta.url.endsWith(process.argv[1].replace(/\\/g, '/'));

if (isMainEntry) {
  const maxSourceBytes = process.env.PALLATTU_MAX_SOURCE_BYTES
    ? Number(process.env.PALLATTU_MAX_SOURCE_BYTES)
    : undefined;
  const maxEncodedBytes = process.env.PALLATTU_MAX_ENCODED_BYTES
    ? Number(process.env.PALLATTU_MAX_ENCODED_BYTES)
    : undefined;
  const defaultTheme = process.env.PALLATTU_DEFAULT_THEME === 'dark' ? 'dark' : 'light';
  const server = startDiagramServer({
    ...(Number.isFinite(maxSourceBytes) ? { maxSourceBytes } : {}),
    ...(Number.isFinite(maxEncodedBytes) ? { maxEncodedBytes } : {}),
    ...(process.env.PALLATTU_CORS_ORIGIN ? { corsOrigin: process.env.PALLATTU_CORS_ORIGIN } : {}),
    defaultTheme,
  });
  process.on?.('SIGTERM', () => server.close(() => process.exit?.(0)));
  process.on?.('SIGINT', () => server.close(() => process.exit?.(0)));
}
