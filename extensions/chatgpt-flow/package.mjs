import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { createZipBuffer } from '../../scripts/lib/extension-release.mjs';

function httpsUrl(name) {
  const value = process.env[name];
  if (!value) throw new Error('Set ' + name + ' before packaging.');
  const url = new URL(value);
  if (url.protocol !== 'https:' || url.username || url.password || url.search || url.hash) {
    throw new Error(name + ' must be an HTTPS URL without credentials, parameters or a fragment.');
  }
  return url;
}

const origin = httpsUrl('PUBLIC_ORIGIN');
if (origin.pathname !== '/') throw new Error('PUBLIC_ORIGIN must be an origin without a path.');
const manifest = JSON.parse(await readFile(new URL('./plugin.json', import.meta.url), 'utf8'));
const presentation = manifest.extensions['com.openai'].interface;
presentation.privacyPolicyURL = httpsUrl('PRIVACY_URL').href;
presentation.termsOfServiceURL = httpsUrl('TERMS_URL').href;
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
  { name: 'plugin.json', data: JSON.stringify(manifest, null, 2) },
  { name: 'mcp.json', data: JSON.stringify(mcp, null, 2) },
]));
