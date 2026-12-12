import { createHash } from 'node:crypto';
import {
  renderFlowBlockToSvg,
  type FlowBlockFormat,
  type RenderFlowBlockOptions,
} from '@pallattu/flow/markdown';
import type { FlowLayoutDirection } from '@pallattu/flow';
import { decodeDiagramPayload, PayloadError } from './codec.js';

export const SERVICE_NAME = 'pallattu-flow-svg-service';
export const SERVICE_VERSION = '1.4.0';
export const DEFAULT_MAX_SOURCE_BYTES = 65_536;
export const DEFAULT_MAX_ENCODED_BYTES = 65_536;

export interface DiagramHttpRequest {
  method: string;
  url: string;
  headers?: Record<string, string | string[] | undefined>;
  body?: string;
}

export interface DiagramHttpResponse {
  status: number;
  headers: Record<string, string>;
  body: string;
}

export interface DiagramServiceOptions {
  maxSourceBytes?: number;
  maxEncodedBytes?: number;
  corsOrigin?: string;
  defaultTheme?: 'light' | 'dark';
  defaultPadding?: number;
}

interface ParsedRenderQuery {
  theme: 'light' | 'dark';
  direction?: FlowLayoutDirection;
  padding: number;
  format?: FlowBlockFormat;
  autoLayout?: boolean;
}

function getHeaderValue(
  headers: Record<string, string | string[] | undefined> | undefined,
  name: string
): string | undefined {
  if (!headers) return undefined;
  const target = name.toLowerCase();
  for (const [k, v] of Object.entries(headers)) {
    if (k.toLowerCase() === target) {
      return Array.isArray(v) ? v.join(',') : v;
    }
  }
  return undefined;
}

function parseDirection(raw: unknown): FlowLayoutDirection | undefined {
  if (raw === 'LR' || raw === 'RL' || raw === 'TB' || raw === 'BT') return raw;
  return undefined;
}

function parsePadding(raw: unknown, fallback: number): number {
  const num = typeof raw === 'number' ? raw : typeof raw === 'string' ? Number(raw) : NaN;
  if (!Number.isFinite(num)) return fallback;
  return Math.max(16, Math.min(128, Math.round(num)));
}

function parseTheme(raw: unknown, fallback: 'light' | 'dark'): 'light' | 'dark' {
  return raw === 'dark' ? 'dark' : raw === 'light' ? 'light' : fallback;
}

function parseFormat(raw: unknown): FlowBlockFormat | undefined {
  if (raw === 'dsl' || raw === 'json' || raw === 'auto') return raw;
  if (raw === 'pallattu-flow-json' || raw === 'json') return 'json';
  if (raw === 'pallattu-flow' || raw === 'pflow') return 'dsl';
  return undefined;
}

function parseQueryOptions(url: URL, serviceOpts: DiagramServiceOptions): ParsedRenderQuery {
  const defaultTheme = serviceOpts.defaultTheme ?? 'light';
  const defaultPadding = serviceOpts.defaultPadding ?? 32;
  const theme = parseTheme(url.searchParams.get('theme'), defaultTheme);
  const direction = parseDirection(url.searchParams.get('direction'));
  const padding = parsePadding(url.searchParams.get('padding'), defaultPadding);
  const format = parseFormat(
    url.searchParams.get('format') ?? url.searchParams.get('language')
  );
  const autoLayoutParam = url.searchParams.get('autoLayout') ?? url.searchParams.get('auto_layout');
  const autoLayout = autoLayoutParam === 'false' || autoLayoutParam === '0' ? false : undefined;
  return { theme, direction, padding, format, autoLayout };
}

function withBaseHeaders(
  extra: Record<string, string>,
  corsOrigin?: string
): Record<string, string> {
  const headers: Record<string, string> = {
    'X-Content-Type-Options': 'nosniff',
    ...extra,
  };
  if (corsOrigin) {
    headers['Access-Control-Allow-Origin'] = corsOrigin;
    headers['Access-Control-Allow-Methods'] = 'GET, POST, OPTIONS';
    headers['Access-Control-Allow-Headers'] = 'Content-Type, Accept';
    headers['Vary'] = 'Origin';
  }
  return headers;
}

function jsonResponse(
  status: number,
  payload: Record<string, unknown>,
  corsOrigin?: string,
  extraHeaders: Record<string, string> = {}
): DiagramHttpResponse {
  return {
    status,
    headers: withBaseHeaders(
      {
        'Content-Type': 'application/json; charset=utf-8',
        'Cache-Control': 'no-store',
        ...extraHeaders,
      },
      corsOrigin
    ),
    body: JSON.stringify(payload),
  };
}

function svgResponse(
  svg: string,
  cacheControl: string,
  corsOrigin?: string,
  etag?: string
): DiagramHttpResponse {
  const headers: Record<string, string> = {
    'Content-Type': 'image/svg+xml; charset=utf-8',
    'Content-Security-Policy': "sandbox; default-src 'none'; style-src 'unsafe-inline'",
    'Cache-Control': cacheControl,
  };
  if (etag) {
    headers['ETag'] = etag;
  }
  return {
    status: 200,
    headers: withBaseHeaders(headers, corsOrigin),
    body: svg,
  };
}

function renderDiagramOrError(
  source: string,
  renderOpts: RenderFlowBlockOptions,
  cacheControl: string,
  req: DiagramHttpRequest,
  serviceOpts: DiagramServiceOptions,
  computeEtag: boolean
): DiagramHttpResponse {
  try {
    const svg = renderFlowBlockToSvg(source, renderOpts);
    if (computeEtag) {
      const digest = createHash('sha256').update(svg).digest('hex').slice(0, 24);
      const etag = `"${digest}"`;
      const ifNoneMatch = getHeaderValue(req.headers, 'if-none-match');
      if (ifNoneMatch === etag) {
        return {
          status: 304,
          headers: withBaseHeaders(
            {
              'Cache-Control': cacheControl,
              ETag: etag,
            },
            serviceOpts.corsOrigin
          ),
          body: '',
        };
      }
      return svgResponse(svg, cacheControl, serviceOpts.corsOrigin, etag);
    }
    return svgResponse(svg, cacheControl, serviceOpts.corsOrigin);
  } catch (err) {
    const errObj = err as { code?: unknown; line?: unknown; column?: unknown } | null;
    const message = err instanceof Error ? err.message : String(err);
    const body: Record<string, unknown> = {
      error: message,
      code: typeof errObj?.code === 'string' ? errObj.code : 'INVALID_DIAGRAM',
    };
    if (typeof errObj?.line === 'number') body.line = errObj.line;
    if (typeof errObj?.column === 'number') body.column = errObj.column;
    return jsonResponse(400, body, serviceOpts.corsOrigin);
  }
}

export function handleDiagramRequest(
  req: DiagramHttpRequest,
  options: DiagramServiceOptions = {}
): DiagramHttpResponse {
  const maxSourceBytes = options.maxSourceBytes ?? DEFAULT_MAX_SOURCE_BYTES;
  const maxEncodedBytes = options.maxEncodedBytes ?? DEFAULT_MAX_ENCODED_BYTES;
  const method = req.method.toUpperCase();

  let url: URL;
  try {
    url = new URL(req.url || '/', 'http://localhost');
  } catch {
    return jsonResponse(400, { error: 'Malformed request URL.', code: 'INVALID_URL' }, options.corsOrigin);
  }

  const pathname = url.pathname;

  if (method === 'OPTIONS') {
    if (!options.corsOrigin) {
      return jsonResponse(405, { error: 'Method not allowed.', code: 'METHOD_NOT_ALLOWED' }, undefined, {
        Allow: 'GET, POST',
      });
    }
    return {
      status: 204,
      headers: withBaseHeaders({ 'Cache-Control': 'no-store' }, options.corsOrigin),
      body: '',
    };
  }

  if (pathname === '/healthz' || pathname === '/health') {
    if (method !== 'GET') {
      return jsonResponse(405, { error: 'Method not allowed.', code: 'METHOD_NOT_ALLOWED' }, options.corsOrigin, {
        Allow: 'GET',
      });
    }
    return jsonResponse(
      200,
      { status: 'ok', service: SERVICE_NAME, version: SERVICE_VERSION },
      options.corsOrigin
    );
  }

  // Stateless GET /svg/:encoded or /pallattu-flow/svg/:encoded
  const encodedPrefix = pathname.startsWith('/pallattu-flow/svg/')
    ? '/pallattu-flow/svg/'
    : pathname.startsWith('/svg/')
      ? '/svg/'
      : null;

  if (encodedPrefix !== null) {
    if (method !== 'GET') {
      return jsonResponse(405, { error: 'Method not allowed.', code: 'METHOD_NOT_ALLOWED' }, options.corsOrigin, {
        Allow: 'GET',
      });
    }
    const rawSegment = pathname.slice(encodedPrefix.length);
    if (!rawSegment || rawSegment.includes('/')) {
      return jsonResponse(
        400,
        { error: 'Expected a single encoded diagram segment.', code: 'INVALID_ROUTE_SEGMENT' },
        options.corsOrigin
      );
    }
    let decodedSource: string;
    try {
      decodedSource = decodeDiagramPayload(rawSegment, maxEncodedBytes, maxSourceBytes);
    } catch (err) {
      if (err instanceof PayloadError) {
        return jsonResponse(err.statusCode, { error: err.message, code: err.code }, options.corsOrigin);
      }
      return jsonResponse(400, { error: 'Failed to decode diagram payload.', code: 'INVALID_PAYLOAD' }, options.corsOrigin);
    }

    const query = parseQueryOptions(url, options);
    const renderOpts: RenderFlowBlockOptions = {
      theme: query.theme,
      padding: query.padding,
      ...(query.direction ? { direction: query.direction } : {}),
      ...(query.format ? { format: query.format } : {}),
      ...(query.autoLayout === false ? { autoLayout: false } : {}),
    };

    return renderDiagramOrError(
      decodedSource,
      renderOpts,
      'public, max-age=86400, immutable',
      req,
      options,
      true
    );
  }

  // POST /svg or POST /pallattu-flow/svg (direct text or gateway JSON payload)
  if (pathname === '/svg' || pathname === '/pallattu-flow/svg') {
    if (method !== 'POST') {
      return jsonResponse(405, { error: 'Method not allowed.', code: 'METHOD_NOT_ALLOWED' }, options.corsOrigin, {
        Allow: 'POST',
      });
    }
    const rawBody = req.body ?? '';
    if (Buffer.byteLength(rawBody, 'utf8') > maxSourceBytes) {
      return jsonResponse(
        413,
        { error: `Request body exceeds ${maxSourceBytes} bytes.`, code: 'PAYLOAD_TOO_LARGE' },
        options.corsOrigin
      );
    }

    const contentType = (getHeaderValue(req.headers, 'content-type') ?? '').split(';')[0]!.trim().toLowerCase();
    const query = parseQueryOptions(url, options);

    let diagramSource = rawBody;
    let renderOpts: RenderFlowBlockOptions = {
      theme: query.theme,
      padding: query.padding,
      ...(query.direction ? { direction: query.direction } : {}),
      ...(query.format ? { format: query.format } : {}),
      ...(query.autoLayout === false ? { autoLayout: false } : {}),
    };

    if (contentType === 'application/json') {
      let parsedBody: unknown;
      try {
        parsedBody = JSON.parse(rawBody);
      } catch {
        return jsonResponse(400, { error: 'Request body is not valid JSON.', code: 'INVALID_JSON' }, options.corsOrigin);
      }
      if (typeof parsedBody !== 'object' || parsedBody === null || Array.isArray(parsedBody)) {
        return jsonResponse(
          400,
          { error: 'JSON request body must be an object.', code: 'INVALID_JSON' },
          options.corsOrigin
        );
      }
      const record = parsedBody as Record<string, unknown>;
      const rawSource = record.diagram_source ?? record.source;
      if (typeof rawSource !== 'string' || !rawSource.trim()) {
        return jsonResponse(
          400,
          { error: 'JSON payload must include a non-empty diagram_source or source string.', code: 'MISSING_SOURCE' },
          options.corsOrigin
        );
      }
      if (Buffer.byteLength(rawSource, 'utf8') > maxSourceBytes) {
        return jsonResponse(
          413,
          { error: `Diagram source exceeds ${maxSourceBytes} bytes.`, code: 'PAYLOAD_TOO_LARGE' },
          options.corsOrigin
        );
      }
      diagramSource = rawSource;
      const bodyOpts =
        typeof record.diagram_options === 'object' && record.diagram_options !== null
          ? (record.diagram_options as Record<string, unknown>)
          : record;
      const theme = parseTheme(bodyOpts.theme, query.theme);
      const direction = parseDirection(bodyOpts.direction) ?? query.direction;
      const padding = parsePadding(bodyOpts.padding, query.padding);
      const format = parseFormat(bodyOpts.format ?? bodyOpts.language) ?? query.format;
      const autoLayout =
        bodyOpts.autoLayout === false || bodyOpts.auto_layout === false ? false : query.autoLayout;
      renderOpts = {
        theme,
        padding,
        ...(direction ? { direction } : {}),
        ...(format ? { format } : {}),
        ...(autoLayout === false ? { autoLayout: false } : {}),
      };
    } else if (contentType && contentType !== 'text/plain') {
      return jsonResponse(
        415,
        { error: `Unsupported Content-Type "${contentType}". Expected text/plain or application/json.`, code: 'UNSUPPORTED_MEDIA_TYPE' },
        options.corsOrigin
      );
    }

    if (!diagramSource.trim()) {
      return jsonResponse(
        400,
        { error: 'Diagram source must not be empty.', code: 'MISSING_SOURCE' },
        options.corsOrigin
      );
    }

    return renderDiagramOrError(diagramSource, renderOpts, 'no-store', req, options, false);
  }

  return jsonResponse(404, { error: `Unknown route: ${pathname}`, code: 'NOT_FOUND' }, options.corsOrigin);
}
