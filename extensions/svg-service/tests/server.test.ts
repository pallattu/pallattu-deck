import { deflateRawSync } from 'node:zlib';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  PayloadError,
  createDiagramServer,
  decodeDiagramPayload,
  encodeDiagramPayload,
  handleDiagramRequest,
} from '../src/server.js';

function toBase64Url(buf: Buffer): string {
  return buf.toString('base64').replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, '');
}

describe('Pallattu Flow Stateless SVG Service', () => {
  it('encodes and decodes both zlib and raw deflate base64url payloads with size guards', () => {
    const sample = 'flow LR\ningest([Ingest]) --> store[(Warehouse)]';
    const encoded = encodeDiagramPayload(sample);
    expect(encoded).toMatch(/^[A-Za-z0-9_-]+$/);
    expect(decodeDiagramPayload(encoded)).toBe(sample);

    const rawEncoded = toBase64Url(deflateRawSync(Buffer.from(sample, 'utf8')));
    expect(decodeDiagramPayload(rawEncoded)).toBe(sample);

    expect(() => decodeDiagramPayload('')).toThrowError(PayloadError);
    expect(() => decodeDiagramPayload('not*valid*base64!')).toThrowError(/base64url/i);
    expect(() => decodeDiagramPayload('AAAA', 2, 1024)).toThrowError(/exceeds 2/i);

    const large = `flow LR\n${'a(Node) --> b(Next)\n'.repeat(200)}`;
    const largeEncoded = encodeDiagramPayload(large);
    expect(() => decodeDiagramPayload(largeEncoded, 65_536, 256)).toThrowError(/exceeds 256/i);
  });

  it('serves /healthz, GET /svg/:encoded with ETag 304, and gateway /pallattu-flow/svg routes', () => {
    const health = handleDiagramRequest({ method: 'GET', url: '/healthz' });
    expect(health.status).toBe(200);
    expect(JSON.parse(health.body)).toMatchObject({ status: 'ok', service: 'pallattu-flow-svg-service' });

    const sample = 'flow LR\napi(API Gateway) --> db[(Database)]';
    const encoded = encodeDiagramPayload(sample);

    const svgRes = handleDiagramRequest({
      method: 'GET',
      url: `/svg/${encoded}?theme=dark&padding=24&direction=TB`,
    });
    expect(svgRes.status).toBe(200);
    expect(svgRes.headers['Content-Type']).toContain('image/svg+xml');
    expect(svgRes.headers['Content-Security-Policy']).toContain('sandbox');
    expect(svgRes.headers['Cache-Control']).toContain('max-age=86400');
    expect(svgRes.body).toContain('<svg');
    expect(svgRes.body).toContain('API Gateway');

    const etag = svgRes.headers['ETag'];
    expect(etag).toBeTruthy();

    const notModified = handleDiagramRequest({
      method: 'GET',
      url: `/svg/${encoded}?theme=dark&padding=24&direction=TB`,
      headers: { 'if-none-match': etag },
    });
    expect(notModified.status).toBe(304);
    expect(notModified.body).toBe('');

    const gatewayGet = handleDiagramRequest({
      method: 'GET',
      url: `/pallattu-flow/svg/${encoded}`,
    });
    expect(gatewayGet.status).toBe(200);
    expect(gatewayGet.body).toContain('<svg');
  });

  it('handles POST /svg text/plain, POST gateway JSON, CORS, and error HTTP status codes', () => {
    const postText = handleDiagramRequest({
      method: 'POST',
      url: '/svg?theme=light',
      headers: { 'content-type': 'text/plain; charset=utf-8' },
      body: 'flow LR\na(Start) --> b(Done)',
    });
    expect(postText.status).toBe(200);
    expect(postText.body).toContain('<svg');
    expect(postText.headers['Cache-Control']).toBe('no-store');

    const gatewayJson = handleDiagramRequest(
      {
        method: 'POST',
        url: '/pallattu-flow/svg',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          diagram_source: 'sequence\nparticipant client "Client"\nparticipant api "API"\nclient -> api: POST /svg',
          diagram_options: { theme: 'dark', padding: 20 },
        }),
      },
      { corsOrigin: 'https://docs.example.test' }
    );
    expect(gatewayJson.status).toBe(200);
    expect(gatewayJson.headers['Access-Control-Allow-Origin']).toBe('https://docs.example.test');
    expect(gatewayJson.body).toContain('POST /svg');

    const invalidSyntax = handleDiagramRequest({
      method: 'POST',
      url: '/pallattu-flow/svg',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ diagram_source: 'not_a_diagram ???' }),
    });
    expect(invalidSyntax.status).toBe(400);
    expect(JSON.parse(invalidSyntax.body).code).toBeTruthy();

    const unsupportedType = handleDiagramRequest({
      method: 'POST',
      url: '/svg',
      headers: { 'content-type': 'application/xml' },
      body: '<xml/>',
    });
    expect(unsupportedType.status).toBe(415);

    const notFound = handleDiagramRequest({ method: 'GET', url: '/unknown' });
    expect(notFound.status).toBe(404);

    const wrongMethod = handleDiagramRequest({ method: 'DELETE', url: '/svg' });
    expect(wrongMethod.status).toBe(405);
    expect(wrongMethod.headers['Allow']).toBe('POST');
  });

  it('serves live HTTP requests on an ephemeral loopback port and enforces zero runtime deps', async () => {
    const pkgJson = JSON.parse(
      readFileSync(resolve(__dirname, '../package.json'), 'utf8')
    ) as { dependencies?: Record<string, string> };
    expect(pkgJson.dependencies).toEqual({});

    const server = createDiagramServer({ defaultTheme: 'light' });
    await new Promise<void>((resolvePromise) => server.listen(0, '127.0.0.1', resolvePromise));
    const addr = server.address();
    if (!addr || typeof addr === 'string') {
      throw new Error('Expected TCP address object.');
    }
    const baseUrl = `http://127.0.0.1:${addr.port}`;

    try {
      const encoded = encodeDiagramPayload('flow LR\na(Client) --> b(Edge)');
      const getRes = await fetch(`${baseUrl}/svg/${encoded}`);
      expect(getRes.status).toBe(200);
      expect(getRes.headers.get('content-type')).toContain('image/svg+xml');
      const getSvg = await getRes.text();
      expect(getSvg).toContain('<svg');
      expect(getSvg).toContain('Edge');

      const postRes = await fetch(`${baseUrl}/pallattu-flow/svg`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ diagram_source: 'flow TB\nx(One) --> y(Two)' }),
      });
      expect(postRes.status).toBe(200);
      const postSvg = await postRes.text();
      expect(postSvg).toContain('Two');
    } finally {
      await new Promise<void>((resolvePromise) => server.close(() => resolvePromise()));
    }
  });
});
