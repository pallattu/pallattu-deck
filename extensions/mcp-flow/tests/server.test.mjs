import assert from 'node:assert/strict';
import test from 'node:test';
import { once } from 'node:events';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { StreamableHTTPClientTransport } from '@modelcontextprotocol/sdk/client/streamableHttp.js';
import { StdioClientTransport } from '@modelcontextprotocol/sdk/client/stdio.js';
import { flowWidget } from '../../chatgpt-flow/resource.mjs';
import { httpServer } from '../src/server.mjs';

const source = 'flow LR\nA[API] --> B[(Store)]';
async function start(t) {
  const http = httpServer({ widget: flowWidget('https://example.org') });
  http.listen(0, '127.0.0.1');
  await once(http, 'listening');
  t.after(() => http.close());
  return new URL('http://127.0.0.1:' + http.address().port + '/mcp');
}

test('stateless HTTP supports discovery, interactive results and edits', async t => {
  const url = await start(t);
  const client = new Client({ name: 'check', version: '1' });
  t.after(() => client.close());
  await client.connect(new StreamableHTTPClientTransport(url));
  const { tools } = await client.listTools();
  assert.equal(tools.length, 6);
  const uri = tools.find(tool => tool.name === 'create_diagram')._meta.ui.resourceUri;
  const { contents } = await client.readResource({ uri });
  assert.equal(contents[0].mimeType, 'text/html;profile=mcp-app');
  assert.match(contents[0].text, /ui\/initialize/);
  assert.equal(contents[0]._meta.ui.domain, 'https://example.org');
  const call = (name, args = {}) => client.callTool({ name, arguments: { source, ...args } });
  const created = await call('create_diagram');
  assert.equal(created.structuredContent.source, source);
  const edited = await call('update_diagram', { before: 'API', after: 'Queue' });
  assert.match(edited.structuredContent.source, /Queue/);
  assert.equal((await call('update_diagram', { before: 'unknown', after: 'x' })).isError, true);
  assert.equal((await call('render_diagram')).structuredContent.source, source);
  assert.equal((await call('validate_diagram')).structuredContent.nodes, 2);
  assert.equal((await call('validate_diagram', { source: '{' })).isError, true);
  const converted = await call('convert_diagram', { format: 'json' });
  assert.equal(JSON.parse(converted.structuredContent.source).edges.length, 1);
  assert.match((await call('export_diagram', { format: 'svg' })).content[0].text, /<svg/);
  assert.equal((await call('export_diagram', { format: 'exe' })).isError, true);
});

test('HTTP rejects untrusted origins and oversized requests', async t => {
  const url = await start(t);
  assert.equal((await fetch(url)).status, 405);
  assert.equal((await fetch(url, { method: 'POST', headers: { origin: 'https://example.net' } })).status, 403);
  assert.equal((await fetch(url, { method: 'POST', body: 'x'.repeat(262145) })).status, 413);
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
