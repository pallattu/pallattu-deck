import assert from 'node:assert/strict';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { StreamableHTTPClientTransport } from '@modelcontextprotocol/sdk/client/streamableHttp.js';

const source = 'flow LR\nA[API] --> B[(Store)]';

export async function checkFlow(url, domain) {
  const client = new Client({ name: 'check', version: '1' });
  try {
    await client.connect(new StreamableHTTPClientTransport(url));
    const { tools } = await client.listTools();
    assert.equal(tools.length, 6);
    const uri = tools.find(tool => tool.name === 'create_diagram')._meta.ui.resourceUri;
    const { contents } = await client.readResource({ uri });
    assert.equal(contents[0].mimeType, 'text/html;profile=mcp-app');
    assert.match(contents[0].text, /ui\/initialize/);
    assert.equal(contents[0]._meta.ui.domain, domain);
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
  } finally {
    await client.close();
  }
}
