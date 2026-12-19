import assert from 'node:assert/strict';
import { setTimeout as sleep } from 'node:timers/promises';
import { checkFlow } from './check-flow.mjs';

const domain = 'https://mcp.pallattu.dev';
const live = process.argv.includes('--live');
const base = live ? domain : 'http://127.0.0.1:8787';
const deadline = Date.now() + (live ? 180000 : 60000);
while (true) {
  try {
    const health = await fetch(base + '/healthz', { signal: AbortSignal.timeout(5000) });
    assert.equal(health.status, 200);
    assert.equal(await health.text(), 'ok');
    break;
  } catch (error) {
    if (Date.now() >= deadline) throw error;
    await sleep(1000);
  }
}

assert.equal((await fetch(base + '/mcp')).status, 404);
assert.equal((await fetch(base + '/flow/extra')).status, 404);
assert.equal((await fetch(base + '/flow')).status, 405);
assert.equal((await fetch(base + '/flow', { method: 'POST', headers: { Origin: 'https://example.org' } })).status, 403);
await checkFlow(new URL('/flow', base), domain);
console.log('Verified routing, six Flow tools and widget at ' + base + '/flow');
