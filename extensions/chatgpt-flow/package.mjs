import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { createZipBuffer } from '../../scripts/lib/extension-release.mjs';

function httpsUrl(name, fallback) {
  const value = process.env[name] ?? fallback;
  if (!value) throw new Error('Set ' + name + ' before packaging.');
  const url = new URL(value);
  if (url.protocol !== 'https:' || url.username || url.password || url.search || url.hash) {
    throw new Error(name + ' must be an HTTPS URL without credentials, parameters or a fragment.');
  }
  return url;
}

const origin = httpsUrl('PUBLIC_ORIGIN', 'https://mcp.pallattu.dev');
if (origin.pathname !== '/') throw new Error('PUBLIC_ORIGIN must be an origin without a path.');
const manifest = JSON.parse(await readFile(new URL('./plugin.json', import.meta.url), 'utf8'));
const presentation = manifest.extensions['com.openai'].interface;
const page = path => new URL('/pallattu-flow/' + path, origin).href;
manifest.homepage = presentation.websiteURL = page('');
presentation.supportURL = httpsUrl('SUPPORT_URL', page('support')).href;
presentation.privacyPolicyURL = httpsUrl('PRIVACY_URL', page('privacy')).href;
presentation.termsOfServiceURL = httpsUrl('TERMS_URL', page('terms')).href;
const review = JSON.parse(await readFile(new URL('./review.json', import.meta.url), 'utf8'));
review.demo_recording_url = httpsUrl('DEMO_URL', page('review.mp4')).href;
manifest.extensions['com.openai'].review = review;
const icon = await readFile(new URL('../browser-flow/icons/icon128.png', import.meta.url));
const mcp = {
  $schema: 'https://agent-plugins.org/schemas/1.0.0/mcp.schema.json',
  mcpServers: {
    'pallattu-flow': {
      type: 'streamable-http',
      url: new URL('/flow', origin).href,
      extensions: { 'com.openai': { auth: { type: 'none' } } },
    },
  },
};
const dir = new URL('../../dist-extensions/', import.meta.url);
await mkdir(dir, { recursive: true });
await writeFile(new URL('pallattu-flow-plugin.zip', dir), createZipBuffer([
  { name: 'assets/flow.png', data: icon },
  { name: 'plugin.json', data: JSON.stringify(manifest, null, 2) },
  { name: 'mcp.json', data: JSON.stringify(mcp, null, 2) },
]));
