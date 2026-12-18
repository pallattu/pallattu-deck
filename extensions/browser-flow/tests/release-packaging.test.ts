import { describe, expect, it } from 'vitest';
import {
  buildChromiumManifest,
  buildFirefoxManifest,
  createZipBuffer,
  listAndReadZipEntries,
  validateBrowserStoreZip,
  validateObsidianReleaseFiles,
  validateVsixArchive,
} from '../../../scripts/lib/extension-release.mjs';

const BASE_BROWSER_MANIFEST = {
  manifest_version: 3,
  name: 'Pallattu Flow Markdown Renderer',
  version: '1.4.0',
  description: 'Renders fenced diagrams.',
  author: 'Pallattu',
  homepage_url: 'https://deck.pallattu.dev',
  icons: { '128': 'icons/icon128.png' },
  permissions: [],
  content_scripts: [
    {
      matches: ['https://github.com/*'],
      js: ['dist/content.js'],
      css: ['styles.css'],
      run_at: 'document_idle',
    },
  ],
};

describe('extension release packaging and validation', () => {
  it('round-trips ZIP archives cleanly and rejects CRC32 corruption', () => {
    const zip = createZipBuffer([
      { name: 'hello.txt', data: Buffer.from('Hello Pallattu Flow!\n'.repeat(10)) },
      { name: 'tiny.bin', data: new Uint8Array([1, 2, 3]) },
    ]);
    const entries = listAndReadZipEntries(zip);
    expect(Buffer.from(entries.get('tiny.bin')!).toString('hex')).toBe('010203');
    expect(Buffer.from(entries.get('hello.txt')!).toString('utf8')).toContain('Pallattu Flow!');

    const corruptedPayload = new Uint8Array(zip);
    corruptedPayload[41] ^= 0xff;
    expect(() => listAndReadZipEntries(corruptedPayload)).toThrow();

    const corruptedName = new Uint8Array(zip);
    corruptedName[32] ^= 0xff;
    expect(() => listAndReadZipEntries(corruptedName)).toThrow();
  });

  it('builds and validates separate Chromium and Firefox store archives', () => {
    const common = [
      { name: 'dist/content.js', data: Buffer.from('console.log("flow");') },
      { name: 'styles.css', data: Buffer.from('.pf-ext-box { display: block; }') },
      { name: 'icons/icon128.png', data: new Uint8Array([137, 80, 78, 71]) },
      { name: 'LICENSE', data: Buffer.from('MIT License') },
    ];

    const chromiumManifest = buildChromiumManifest(BASE_BROWSER_MANIFEST);
    expect(chromiumManifest.minimum_chrome_version).toBe('109');
    expect('browser_specific_settings' in chromiumManifest).toBe(false);

    const firefoxManifest = buildFirefoxManifest(BASE_BROWSER_MANIFEST);
    expect('minimum_chrome_version' in firefoxManifest).toBe(false);
    expect(firefoxManifest.browser_specific_settings.gecko.id).toBe('pallattu-flow@pallattu.dev');

    const chromiumZip = createZipBuffer([
      ...common,
      { name: 'manifest.json', data: Buffer.from(JSON.stringify(chromiumManifest)) },
    ]);
    const firefoxZip = createZipBuffer([
      ...common,
      { name: 'manifest.json', data: Buffer.from(JSON.stringify(firefoxManifest)) },
    ]);

    expect(validateBrowserStoreZip(chromiumZip, 'chromium')).toEqual({ valid: true, errors: [] });
    expect(validateBrowserStoreZip(firefoxZip, 'firefox')).toEqual({ valid: true, errors: [] });

    // Cross-target validation rejects mismatched browser fields and leaked files
    expect(validateBrowserStoreZip(chromiumZip, 'firefox').valid).toBe(false);
    expect(validateBrowserStoreZip(firefoxZip, 'chromium').valid).toBe(false);

    const leaked = createZipBuffer([
      ...common,
      { name: 'manifest.json', data: Buffer.from(JSON.stringify(chromiumManifest)) },
      { name: 'dist/content.js.map', data: Buffer.from('{}') },
    ]);
    expect(validateBrowserStoreZip(leaked, 'chromium').valid).toBe(false);
  });

  it('validates Obsidian release artifacts and rejects version mismatch or unresolved imports', () => {
    const valid = validateObsidianReleaseFiles({
      mainJs:
        '"use strict"; const msg = `Register with: import { registerFlowRenderers } from \'@pallattu/flow\';`; module.exports = class PallattuPlugin { info() { return msg; } };',
      manifestJson: {
        id: 'pallattu-flow',
        name: 'Pallattu Flow',
        version: '1.5.0',
        minAppVersion: '1.4.0',
        description: 'Diagrams in Obsidian',
        author: 'Jacob George',
      },
      stylesCss: '.pf-obsidian { display: block; }',
      packageJson: { version: '1.5.0' },
      versionsJson: { '1.5.0': '1.4.0' },
    });
    expect(valid).toEqual({ valid: true, errors: [] });

    const esmInvalid = validateObsidianReleaseFiles({
      mainJs: 'import { Flow } from "@pallattu/flow"; module.exports = Flow;',
      manifestJson: {
        id: 'pallattu-flow',
        name: 'Pallattu Flow',
        version: '1.5.0',
        minAppVersion: '1.4.0',
        description: 'Diagrams in Obsidian',
        author: 'Jacob George',
      },
      stylesCss: '.pf-obsidian { display: block; }',
      packageJson: { version: '1.5.0' },
      versionsJson: { '1.5.0': '1.4.0' },
    });
    expect(esmInvalid.valid).toBe(false);
    expect(esmInvalid.errors.some((e) => e.includes('unresolved @pallattu/* imports'))).toBe(true);

    const invalid = validateObsidianReleaseFiles({
      mainJs: 'const x = require("@pallattu/flow/markdown");',
      manifestJson: {
        id: 'pallattu-flow',
        name: 'Pallattu Flow',
        version: '1.5.0',
        minAppVersion: '1.4.0',
        description: 'Diagrams in Obsidian',
        author: 'Jacob George',
      },
      stylesCss: '',
      packageJson: { version: '1.6.0' },
      versionsJson: { '1.5.0': '1.3.0' },
    });
    expect(invalid.valid).toBe(false);
    expect(invalid.errors.length).toBeGreaterThanOrEqual(4);
  });

  it('validates VSIX archive structure and publisher metadata', () => {
    const basePkg = {
      name: 'pallattu-flow-markdown',
      publisher: 'Pallattu',
      version: '1.5.0',
      icon: 'media/icon.png',
      main: './dist/extension.cjs',
      dependencies: {},
    };
    const okVsix = createZipBuffer([
      { name: 'extension/package.json', data: Buffer.from(JSON.stringify(basePkg)) },
      { name: 'extension/dist/extension.cjs', data: Buffer.from('exports.activate = () => {};') },
      { name: 'extension/media/icon.png', data: new Uint8Array([137, 80, 78, 71]) },
      { name: 'extension/media/preview.css', data: Buffer.from('svg {}') },
      { name: 'extension/syntaxes/pallattu-flow.tmLanguage.json', data: Buffer.from('{}') },
      { name: 'extension/README.md', data: Buffer.from('# Pallattu') },
      { name: 'extension/CHANGELOG.md', data: Buffer.from('# Changes') },
      { name: 'extension/LICENSE', data: Buffer.from('MIT') },
    ]);
    expect(validateVsixArchive(okVsix, '1.5.0')).toEqual({ valid: true, errors: [] });

    const badVsix = createZipBuffer([
      {
        name: 'extension/package.json',
        data: Buffer.from(JSON.stringify({ ...basePkg, publisher: 'WrongPublisher' })),
      },
      { name: 'extension/src/extension.ts', data: Buffer.from('leak') },
    ]);
    const res = validateVsixArchive(badVsix, '1.5.0');
    expect(res.valid).toBe(false);
    expect(res.errors.some((e) => e.includes('WrongPublisher'))).toBe(true);
    expect(res.errors.some((e) => e.includes('extension/src/extension.ts'))).toBe(true);
  });
});
