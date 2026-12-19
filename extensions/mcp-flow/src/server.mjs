import { createServer } from 'node:http';
import { pathToFileURL } from 'node:url';
import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { WebStandardStreamableHTTPServerTransport } from '@modelcontextprotocol/sdk/server/webStandardStreamableHttp.js';
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js';
import { registerFlowTools } from '../dist/tools.js';

export function flowServer(widget) {
  const server = new McpServer({ name: 'pallattu-flow', version: '0.1.0' });
  if (widget) {
    const { uri, mimeType } = widget;
    server.registerResource('Pallattu Flow', uri, { mimeType }, () => ({ contents: [widget] }));
  }
  registerFlowTools(server, widget?.uri);
  return server;
}

const maxRequest = 256 * 1024;

export function httpServer({ widget, publicOrigin } = {}) {
  const origin = publicOrigin && new URL(publicOrigin);
  if (origin && (origin.protocol !== 'https:' || origin.origin !== publicOrigin)) {
    throw new Error('PUBLIC_ORIGIN must be an HTTPS origin without a path.');
  }
  const http = createServer({ requestTimeout: 15000 }, async (req, res) => {
    const finish = (status, text = '') => {
      res.writeHead(status, { 'Content-Type': 'text/plain', 'Cache-Control': 'no-store' });
      res.end(text);
    };
    if (req.url === '/healthz' && req.method === 'GET') return finish(200, 'ok');
    if (req.url !== '/mcp') return finish(404);
    const local = ['127.0.0.1', 'localhost', '[::1]'].map(host => host + ':' + req.socket.localPort);
    if (!local.includes(req.headers.host) && (!origin || req.headers.host !== origin.host)) {
      return finish(403);
    }
    if (req.headers.origin && ![origin?.origin, 'https://chatgpt.com',
        ...local.map(host => 'http://' + host)].includes(req.headers.origin)) return finish(403);
    if (req.method !== 'POST') {
      res.setHeader('Allow', 'POST');
      return finish(405);
    }
    if (Number(req.headers['content-length']) > maxRequest) return finish(413);

    const server = flowServer(widget);
    try {
      const chunks = [];
      let size = 0;
      for await (const chunk of req.iterator({ destroyOnReturn: false })) {
        size += chunk.length;
        if (size > maxRequest) {
          res.setHeader('Connection', 'close');
          return finish(413);
        }
        chunks.push(chunk);
      }
      const transport = new WebStandardStreamableHTTPServerTransport({
        sessionIdGenerator: undefined, enableJsonResponse: true,
      });
      await server.connect(transport);
      const headers = new Headers();
      for (const key of ['accept', 'content-type', 'mcp-protocol-version', 'mcp-session-id', 'mcp-method', 'mcp-name']) {
        if (req.headers[key]) headers.set(key, req.headers[key]);
      }
      const response = await transport.handleRequest(new Request('http://localhost/mcp', {
        method: 'POST', headers, body: Buffer.concat(chunks),
      }));
      const body = await response.text();
      res.writeHead(response.status, { ...Object.fromEntries(response.headers), 'Cache-Control': 'no-store' });
      res.end(body);
    } catch (error) {
      if (!res.headersSent) finish(500, 'MCP request failed');
      console.error('MCP request failed', error.name);
    } finally {
      await server.close();
    }
  });
  return http;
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
