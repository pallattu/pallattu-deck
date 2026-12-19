import assert from 'node:assert/strict';
import test from 'node:test';
import { once } from 'node:events';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { checkFlow } from './check-flow.mjs';
import { StdioClientTransport } from '@modelcontextprotocol/sdk/client/stdio.js';
import { flowWidget } from '../../chatgpt-flow/resource.mjs';
import { httpServer } from '../src/server.mjs';

const source = 'flow LR\nA[API] --> B[(Store)]';
async function start(t) {
  const http = httpServer({ widget: flowWidget('https://example.org') });
  http.listen(0, '127.0.0.1');
  await once(http, 'listening');
  t.after(() => http.close());
  return new URL('http://127.0.0.1:' + http.address().port + '/flow');
}

test('stateless HTTP supports discovery, interactive results and edits', async t => {
  const url = await start(t);
  await checkFlow(url, 'https://example.org');
  await checkFlow(new URL('/mcp', url), 'https://example.org');
});

test('HTTP rejects untrusted origins and oversized requests', async t => {
  const url = await start(t);
  assert.equal((await fetch(url)).status, 405);
  assert.equal((await fetch(url, { method: 'POST', headers: { origin: 'https://example.net' } })).status, 403);
  assert.equal((await fetch(url, { method: 'POST', body: 'x'.repeat(262145) })).status, 413);
  const body = new ReadableStream({
    start(controller) {
      controller.enqueue(new Uint8Array(262144));
      controller.enqueue(new Uint8Array(1));
      controller.close();
    },
  });
  assert.equal((await fetch(url, { method: 'POST', body, duplex: 'half' })).status, 413);
  assert.equal(await (await fetch(new URL('/healthz', url))).text(), 'ok');
});

test('stdio works without any ChatGPT resource', async t => {
  const client = new Client({ name: 'check', version: '1' });
  t.after(() => client.close());
  await client.connect(new StdioClientTransport({
    command: process.execPath, args: [new URL('../src/server.mjs', import.meta.url).pathname, '--stdio'],
  }));
  assert.ok((await client.listTools()).tools.every(tool => !tool._meta?.ui));
  const response = await client.callTool({ name: 'render_diagram', arguments: { source } });
  assert.equal(response.structuredContent.source, source);
});
