import assert from 'node:assert/strict';
import test from 'node:test';
import { createRouter } from '../../mcp-core/router.mjs';

const publicOrigin = 'https://mcp.pallattu.dev';
const post = path => new Request(publicOrigin + path, { method: 'POST', body: 'payload' });

test('only registered product paths dispatch to their own handlers', async () => {
  const route = createRouter({
    '/flow': async request => new Response(await request.text()),
    '/fixture': () => new Response('fixture'),
  });
  for (const path of ['/', '/mcp', '/flow/', '/flow/mcp', '/toString']) {
    assert.equal((await route(post(path), { publicOrigin })).status, 404);
  }
  assert.equal((await route(new Request('https://example.org/flow'), { publicOrigin })).status, 403);
  const response = await route(post('/flow?x=1'), { publicOrigin });
  assert.equal(response.headers.get('cache-control'), 'no-store');
  assert.equal(await response.text(), 'payload');
  assert.equal(await (await route(post('/fixture'), { publicOrigin })).text(), 'fixture');
});

test('rate limits use the product path and reject requests before tool execution', async () => {
  const route = createRouter({ '/flow': () => assert.fail('unexpected call') });
  const limiter = {
    async limit({ key }) {
      assert.equal(key, '/flow');
      return { success: false };
    },
  };
  const response = await route(post('/flow?x=2'), { publicOrigin, limiter });
  assert.equal(response.status, 429);
  assert.equal(response.headers.get('retry-after'), '60');
});
