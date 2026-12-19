import { createServer } from 'node:http';
import { Readable } from 'node:stream';
import { pathToFileURL } from 'node:url';
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js';
import { createRouter } from '../../mcp-core/router.mjs';
import { flowHandler, flowServer } from './flow.mjs';

export { flowServer };

export function httpServer({ widget, publicOrigin } = {}) {
  const origin = publicOrigin && new URL(publicOrigin);
  if (origin && (origin.protocol !== 'https:' || origin.origin !== publicOrigin)) {
    throw new Error('PUBLIC_ORIGIN must be an HTTPS origin without a path.');
  }
  const flow = flowHandler(widget);
  // Keep the original path for existing self-hosted clients.
  const route = createRouter({ '/flow': flow, '/mcp': flow });
  return createServer({ requestTimeout: 15000 }, async (req, res) => {
    const localOrigins = ['127.0.0.1', 'localhost', '[::1]'].map(host => 'http://' + host + ':' + req.socket.localPort);
    const base = origin && req.headers.host === origin.host ? publicOrigin
      : localOrigins.find(value => value === 'http://' + req.headers.host);
    if (!base && req.url !== '/healthz') {
      res.writeHead(403).end();
      return;
    }
    try {
      const headers = new Headers();
      for (const key of ['accept', 'content-length', 'content-type', 'origin', 'mcp-protocol-version', 'mcp-session-id', 'mcp-method', 'mcp-name']) {
        if (req.headers[key] !== undefined) headers.set(key, req.headers[key]);
      }
      const request = new Request((base ?? localOrigins[0]) + req.url, {
        method: req.method, headers,
        ...(req.method === 'POST' ? { body: Readable.toWeb(req), duplex: 'half' } : {}),
      });
      const response = await route(request, { localOrigins, publicOrigin });
      if (!req.complete || response.status === 413) res.shouldKeepAlive = false;
      const body = await response.text();
      res.writeHead(response.status, Object.fromEntries(response.headers));
      res.end(body);
    } catch (error) {
      if (!res.headersSent) res.writeHead(500).end('MCP request failed');
      console.error('MCP request failed', error.name);
    }
  });
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  if (process.argv.includes('--stdio')) {
    await flowServer().connect(new StdioServerTransport());
  } else {
    const publicOrigin = process.env.PUBLIC_ORIGIN;
    const widget = process.argv.includes('--widget')
      ? (await import('../../chatgpt-flow/resource.mjs')).flowWidget(publicOrigin)
      : undefined;
    httpServer({ widget, publicOrigin }).listen(Number(process.env.PORT ?? 8787), process.env.HOST ?? '127.0.0.1');
  }
}
