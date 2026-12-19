import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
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

const product = base + '/pallattu-flow/';
for (const path of ['', 'privacy', 'terms', 'support']) {
  const response = await fetch(product + path);
  assert.equal(response.status, 200);
  assert.match(response.headers.get('content-type'), /^text\/html/);
  const page = await response.text();
  assert.match(page, /Jacob George/);
  assert.match(page, /opensource@pallattu\.dev/);
}
const recording = await fetch(product + 'review.mp4');
assert.equal(recording.status, 200);
assert.match(recording.headers.get('content-type'), /^video\/mp4/);
assert.equal(await recording.blob().then(blob => blob.slice(4, 8).text()), 'ftyp');
console.log('Verified all four listing pages and the review recording.');

const challengePath = '/.well-known/openai-apps-challenge';
const proof = await readFile(new URL('../../mcp-worker/public' + challengePath, import.meta.url), 'utf8');
assert.match(proof, /^[A-Za-z0-9_-]+$/);
const challenge = await fetch(base + challengePath, { redirect: 'error' });
assert.equal(challenge.status, 200);
assert.match(challenge.headers.get('content-type'), /^text\/plain/);
assert.equal(await challenge.text(), proof);
console.log('Verified the public OpenAI domain challenge.');
