import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { InMemoryTransport } from '@modelcontextprotocol/sdk/inMemory.js';
import { flowServer } from '../src/flow.mjs';

const { test_cases: cases } = JSON.parse(readFileSync(new URL('../../chatgpt-flow/review.json', import.meta.url)));
const source = scenario => scenario.prompt.split('\n').slice(1).join('\n');

test('review scenarios cover all Flow tools and reject invalid requests', async t => {
  const server = flowServer();
  const client = new Client({ name: 'review', version: '1' });
  const [browser, service] = InMemoryTransport.createLinkedPair();
  t.after(async () => { await client.close(); await server.close(); });
  await Promise.all([client.connect(browser), server.connect(service)]);
  const call = (name, scenario, options = {}) =>
    client.callTool({ name, arguments: { source: source(scenario), ...options } });
  assert.equal(cases.positive.length, 5);
  assert.equal(cases.negative.length, 3);
  const tools = cases.positive.flatMap(item => item.tools_triggered.split(', '));
  assert.deepEqual(tools.sort(), (await client.listTools()).tools.map(tool => tool.name).sort());
  const [, edit, show, convert, save] = cases.positive;
  const created = await call('create_diagram', edit);
  assert.equal(created.structuredContent.source, source(edit));
  const updated = await call('update_diagram', edit, { before: 'Queue', after: 'Dispatch' });
  assert.equal(updated.structuredContent.source, source(convert));
  assert.equal((await call('render_diagram', show)).structuredContent.source, source(show));
  const counts = (await call('validate_diagram', convert)).structuredContent;
  assert.deepEqual([counts.nodes, counts.edges], [3, 2]);
  const json = JSON.parse((await call('convert_diagram', convert, { format: 'json' })).structuredContent.source);
  assert.deepEqual(json.nodes.map(node => node.label), ['Store', 'Dispatch', 'Warehouse']);
  assert.equal(json.edges.length, 2);
  const svg = await call('export_diagram', save, { format: 'svg' });
  assert.equal(svg.structuredContent.filename, 'diagram.svg');
  assert.match(svg.content[0].text, /<svg/);
  const [invalid, ambiguous, unsupported] = cases.negative;
  assert.equal((await call('validate_diagram', invalid)).isError, true);
  assert.equal((await call('update_diagram', ambiguous, { before: 'Queue', after: 'Dispatch' })).isError, true);
  assert.equal((await call('export_diagram', unsupported, { format: 'exe' })).isError, true);
});
