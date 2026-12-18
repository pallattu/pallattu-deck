#!/usr/bin/env node
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  buildChromiumManifest,
  buildFirefoxManifest,
  createZipBuffer,
  validateBrowserStoreZip,
  validateObsidianReleaseFiles,
  validateVsixArchive,
} from './lib/extension-release.mjs';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT = path.resolve(__dirname, '..');

function parseArgs(argv) {
  const opts = {
    outDir: path.join(ROOT, 'dist-extensions'),
    skipBuild: false,
    skipVsix: false,
    dryRun: true,
  };
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    if (arg === '--out-dir' && argv[i + 1]) {
      opts.outDir = path.resolve(ROOT, argv[++i]);
    } else if (arg === '--skip-build') {
      opts.skipBuild = true;
    } else if (arg === '--skip-vsix') {
      opts.skipVsix = true;
    } else if (arg === '--dry-run') {
      opts.dryRun = true;
    }
  }
  return opts;
}

function sha256(bytes) {
  return createHash('sha256').update(bytes).digest('hex');
}

function assertValid(label, result) {
  if (!result.valid) {
    throw new Error(`${label} validation failed:\n - ${result.errors.join('\n - ')}`);
  }
}

function runCommand(cmd, args, cwd = ROOT) {
  execFileSync(cmd, args, { cwd, stdio: 'inherit' });
}

function main() {
  const opts = parseArgs(process.argv.slice(2));
  fs.rmSync(opts.outDir, { recursive: true, force: true });
  fs.mkdirSync(opts.outDir, { recursive: true });

  if (!opts.skipBuild) {
    console.log('1/4 Building and typechecking extension bundles...');
    runCommand('npm', ['run', 'build:extensions']);
    runCommand('npm', ['--prefix', 'extensions/vscode-flow', 'run', 'typecheck']);
    runCommand('npm', ['--prefix', 'extensions/obsidian-flow', 'run', 'typecheck']);
    runCommand('npm', ['--prefix', 'extensions/browser-flow', 'run', 'typecheck']);
  } else {
    console.log('1/4 Skipping extension builds (--skip-build).');
  }

  // 2. VS Code extension (.vsix)
  console.log('2/4 Packaging & validating VS Code Flow extension...');
  const vscodeDir = path.join(ROOT, 'extensions/vscode-flow');
  const vscodePkg = JSON.parse(fs.readFileSync(path.join(vscodeDir, 'package.json'), 'utf8'));
  const vscodeBundlePath = path.join(vscodeDir, 'dist/extension.cjs');
  if (!fs.existsSync(vscodeBundlePath)) {
    throw new Error(`Missing built VS Code bundle at ${vscodeBundlePath}`);
  }

  const vscodeOutDir = path.join(opts.outDir, 'vscode-flow');
  fs.mkdirSync(vscodeOutDir, { recursive: true });
  const vsixFilename = `${vscodePkg.name}-${vscodePkg.version}.vsix`;
  const vsixPath = path.join(vscodeOutDir, vsixFilename);

  let vscodeArtifact = null;
  if (!opts.skipVsix) {
    runCommand(
      'npx',
      ['--yes', '@vscode/vsce', 'package', '--no-dependencies', '--out', vsixPath],
      vscodeDir
    );
    const vsixBytes = fs.readFileSync(vsixPath);
    assertValid('VS Code VSIX', validateVsixArchive(vsixBytes, vscodePkg.version));
    vscodeArtifact = {
      path: path.relative(ROOT, vsixPath),
      version: vscodePkg.version,
      bytes: vsixBytes.length,
      sha256: sha256(vsixBytes),
    };
  } else {
    console.log('   Skipping vsce VSIX generation (--skip-vsix).');
  }

  // 3. Obsidian plugin release files (main.js, manifest.json, styles.css)
  console.log('3/4 Staging & validating Obsidian Flow plugin files...');
  const obsidianDir = path.join(ROOT, 'extensions/obsidian-flow');
  const obsidianManifestRaw = fs.readFileSync(path.join(obsidianDir, 'manifest.json'), 'utf8');
  const obsidianStylesRaw = fs.readFileSync(path.join(obsidianDir, 'styles.css'), 'utf8');
  const obsidianMainRaw = fs.readFileSync(path.join(obsidianDir, 'dist/main.js'), 'utf8');
  const obsidianPkg = JSON.parse(fs.readFileSync(path.join(obsidianDir, 'package.json'), 'utf8'));
  const obsidianVersions = JSON.parse(fs.readFileSync(path.join(obsidianDir, 'versions.json'), 'utf8'));
  const obsidianManifest = JSON.parse(obsidianManifestRaw);

  assertValid(
    'Obsidian release artifacts',
    validateObsidianReleaseFiles({
      mainJs: obsidianMainRaw,
      manifestJson: obsidianManifest,
      stylesCss: obsidianStylesRaw,
      packageJson: obsidianPkg,
      versionsJson: obsidianVersions,
    })
  );

  const obsidianOutDir = path.join(opts.outDir, 'obsidian-flow');
  fs.mkdirSync(obsidianOutDir, { recursive: true });
  const obsidianMainOut = path.join(obsidianOutDir, 'main.js');
  const obsidianManifestOut = path.join(obsidianOutDir, 'manifest.json');
  const obsidianStylesOut = path.join(obsidianOutDir, 'styles.css');
  fs.writeFileSync(obsidianMainOut, obsidianMainRaw);
  fs.writeFileSync(obsidianManifestOut, obsidianManifestRaw);
  fs.writeFileSync(obsidianStylesOut, obsidianStylesRaw);

  // 4. Separate Chromium and Firefox store packages for browser-flow
  console.log('4/4 Packaging & validating Chromium and Firefox store archives...');
  const browserDir = path.join(ROOT, 'extensions/browser-flow');
  const browserBaseManifest = JSON.parse(fs.readFileSync(path.join(browserDir, 'manifest.json'), 'utf8'));
  const browserVersion = browserBaseManifest.version;
  const contentJs = fs.readFileSync(path.join(browserDir, 'dist/content.js'));
  const browserCss = fs.readFileSync(path.join(browserDir, 'styles.css'));
  const browserLicense = fs.readFileSync(path.join(browserDir, 'LICENSE'));
  const browserIcon128 = fs.readFileSync(path.join(browserDir, 'icons/icon128.png'));

  const chromiumManifest = buildChromiumManifest(browserBaseManifest);
  const firefoxManifest = buildFirefoxManifest(browserBaseManifest);

  const browserOutDir = path.join(opts.outDir, 'browser-flow');
  fs.mkdirSync(browserOutDir, { recursive: true });

  const commonEntries = [
    { name: 'dist/content.js', data: contentJs },
    { name: 'styles.css', data: browserCss },
    { name: 'icons/icon128.png', data: browserIcon128 },
    { name: 'LICENSE', data: browserLicense },
  ];

  const chromiumZip = createZipBuffer([
    ...commonEntries,
    { name: 'manifest.json', data: Buffer.from(`${JSON.stringify(chromiumManifest, null, 2)}\n`) },
  ]);
  assertValid('Chromium store ZIP', validateBrowserStoreZip(chromiumZip, 'chromium'));
  const chromiumPath = path.join(browserOutDir, `pallattu-flow-browser-${browserVersion}-chromium.zip`);
  fs.writeFileSync(chromiumPath, chromiumZip);

  const firefoxZip = createZipBuffer([
    ...commonEntries,
    { name: 'manifest.json', data: Buffer.from(`${JSON.stringify(firefoxManifest, null, 2)}\n`) },
  ]);
  assertValid('Firefox store ZIP', validateBrowserStoreZip(firefoxZip, 'firefox'));
  const firefoxPath = path.join(browserOutDir, `pallattu-flow-browser-${browserVersion}-firefox.zip`);
  fs.writeFileSync(firefoxPath, firefoxZip);

  const releaseManifest = {
    schemaVersion: 1,
    dryRun: opts.dryRun,
    artifacts: {
      ...(vscodeArtifact ? { vscode: vscodeArtifact } : {}),
      obsidian: {
        version: obsidianManifest.version,
        files: [
          {
            path: path.relative(ROOT, obsidianMainOut),
            bytes: Buffer.byteLength(obsidianMainRaw),
            sha256: sha256(Buffer.from(obsidianMainRaw)),
          },
          {
            path: path.relative(ROOT, obsidianManifestOut),
            bytes: Buffer.byteLength(obsidianManifestRaw),
            sha256: sha256(Buffer.from(obsidianManifestRaw)),
          },
          {
            path: path.relative(ROOT, obsidianStylesOut),
            bytes: Buffer.byteLength(obsidianStylesRaw),
            sha256: sha256(Buffer.from(obsidianStylesRaw)),
          },
        ],
      },
      browser: {
        version: browserVersion,
        chromium: {
          path: path.relative(ROOT, chromiumPath),
          bytes: chromiumZip.length,
          sha256: sha256(chromiumZip),
        },
        firefox: {
          path: path.relative(ROOT, firefoxPath),
          bytes: firefoxZip.length,
          sha256: sha256(firefoxZip),
        },
      },
    },
  };

  const manifestOutPath = path.join(opts.outDir, 'release-manifest.json');
  fs.writeFileSync(manifestOutPath, `${JSON.stringify(releaseManifest, null, 2)}\n`);

  console.log('\nExtension release packaging verified:');
  if (vscodeArtifact) {
    console.log(` - VS Code VSIX:    ${vscodeArtifact.path} (${vscodeArtifact.bytes} bytes)`);
  }
  console.log(` - Obsidian files:  ${path.relative(ROOT, obsidianOutDir)}/{main.js,manifest.json,styles.css}`);
  console.log(` - Chromium store:  ${releaseManifest.artifacts.browser.chromium.path} (${chromiumZip.length} bytes)`);
  console.log(` - Firefox store:   ${releaseManifest.artifacts.browser.firefox.path} (${firefoxZip.length} bytes)`);
  console.log(` - Manifest JSON:   ${path.relative(ROOT, manifestOutPath)}`);
}

main();
