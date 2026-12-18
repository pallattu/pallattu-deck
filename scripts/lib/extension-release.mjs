import zlib from 'node:zlib';
import ts from 'typescript';

const CRC_TABLE = (() => {
  const table = new Uint32Array(256);
  for (let i = 0; i < 256; i++) {
    let c = i;
    for (let k = 0; k < 8; k++) {
      c = (c & 1) !== 0 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    }
    table[i] = c >>> 0;
  }
  return table;
})();

export function crc32(data) {
  let crc = 0xffffffff;
  for (let i = 0; i < data.length; i++) {
    crc = CRC_TABLE[(crc ^ data[i]) & 0xff] ^ (crc >>> 8);
  }
  return (crc ^ 0xffffffff) >>> 0;
}

/**
 * Builds a deterministic standard PKZIP archive in memory using raw deflate (method 8)
 * when smaller than uncompressed bytes, or store (method 0).
 */
export function createZipBuffer(entries) {
  const encoder = new TextEncoder();
  const normalized = [...entries]
    .map((entry) => ({
      name: String(entry.name).replace(/\\/g, '/'),
      data: entry.data instanceof Uint8Array ? entry.data : Buffer.from(entry.data),
    }))
    .sort((a, b) => a.name.localeCompare(b.name));

  const localParts = [];
  const centralParts = [];
  let offset = 0;

  for (const entry of normalized) {
    const nameBytes = encoder.encode(entry.name);
    const checksum = crc32(entry.data);
    const deflated = zlib.deflateRawSync(entry.data);
    const useDeflate = deflated.length < entry.data.length;
    const method = useDeflate ? 8 : 0;
    const payload = useDeflate ? deflated : entry.data;

    const localHeader = Buffer.alloc(30 + nameBytes.length);
    localHeader.writeUInt32LE(0x04034b50, 0);
    localHeader.writeUInt16LE(20, 4); // version needed: 2.0
    localHeader.writeUInt16LE(0x0800, 6); // UTF-8 filename flag
    localHeader.writeUInt16LE(method, 8);
    localHeader.writeUInt16LE(0, 10); // mod time (deterministic epoch)
    localHeader.writeUInt16LE(0x5421, 12); // mod date (2022-01-01)
    localHeader.writeUInt32LE(checksum, 14);
    localHeader.writeUInt32LE(payload.length, 18);
    localHeader.writeUInt32LE(entry.data.length, 22);
    localHeader.writeUInt16LE(nameBytes.length, 26);
    localHeader.writeUInt16LE(0, 28);
    Buffer.from(nameBytes).copy(localHeader, 30);

    const centralHeader = Buffer.alloc(46 + nameBytes.length);
    centralHeader.writeUInt32LE(0x02014b50, 0);
    centralHeader.writeUInt16LE((3 << 8) | 20, 4); // version made by: UNIX, 2.0
    centralHeader.writeUInt16LE(20, 6); // version needed
    centralHeader.writeUInt16LE(0x0800, 8); // UTF-8 filename flag
    centralHeader.writeUInt16LE(method, 10);
    centralHeader.writeUInt16LE(0, 12);
    centralHeader.writeUInt16LE(0x5421, 14);
    centralHeader.writeUInt32LE(checksum, 16);
    centralHeader.writeUInt32LE(payload.length, 20);
    centralHeader.writeUInt32LE(entry.data.length, 24);
    centralHeader.writeUInt16LE(nameBytes.length, 28);
    centralHeader.writeUInt16LE(0, 30);
    centralHeader.writeUInt16LE(0, 32);
    centralHeader.writeUInt16LE(0, 34);
    centralHeader.writeUInt16LE(0, 36);
    centralHeader.writeUInt32LE((0o100644 << 16) >>> 0, 38);
    centralHeader.writeUInt32LE(offset, 42);
    Buffer.from(nameBytes).copy(centralHeader, 46);

    localParts.push(localHeader, payload);
    centralParts.push(centralHeader);
    offset += localHeader.length + payload.length;
  }

  const centralSize = centralParts.reduce((sum, part) => sum + part.length, 0);
  const eocd = Buffer.alloc(22);
  eocd.writeUInt32LE(0x06054b50, 0);
  eocd.writeUInt16LE(0, 4);
  eocd.writeUInt16LE(0, 6);
  eocd.writeUInt16LE(normalized.length, 8);
  eocd.writeUInt16LE(normalized.length, 10);
  eocd.writeUInt32LE(centralSize, 12);
  eocd.writeUInt32LE(offset, 16);
  eocd.writeUInt16LE(0, 20);

  return new Uint8Array(Buffer.concat([...localParts, ...centralParts, eocd]));
}

/**
 * Parses a ZIP or VSIX archive buffer, inflates entries, and verifies CRC32 checksums.
 */
export function listAndReadZipEntries(zipInput) {
  const buf = Buffer.isBuffer(zipInput) ? zipInput : Buffer.from(zipInput);
  if (buf.length < 22) {
    throw new Error('Archive is truncated (smaller than EOCD header).');
  }

  let eocdOffset = -1;
  const minOffset = Math.max(0, buf.length - 22 - 65535);
  for (let i = buf.length - 22; i >= minOffset; i--) {
    if (buf.readUInt32LE(i) === 0x06054b50) {
      eocdOffset = i;
      break;
    }
  }
  if (eocdOffset === -1) {
    throw new Error('Invalid ZIP archive: End of Central Directory signature not found.');
  }

  const totalEntries = buf.readUInt16LE(eocdOffset + 10);
  const centralSize = buf.readUInt32LE(eocdOffset + 12);
  const centralOffset = buf.readUInt32LE(eocdOffset + 16);
  if (centralOffset + centralSize > eocdOffset) {
    throw new Error('Invalid ZIP archive: central directory exceeds buffer bounds.');
  }

  const entries = new Map();
  let cursor = centralOffset;
  for (let idx = 0; idx < totalEntries; idx++) {
    if (cursor + 46 > buf.length || buf.readUInt32LE(cursor) !== 0x02014b50) {
      throw new Error(`Invalid central directory header at entry ${idx}.`);
    }
    const flags = buf.readUInt16LE(cursor + 8);
    const method = buf.readUInt16LE(cursor + 10);
    const expectedCrc = buf.readUInt32LE(cursor + 16);
    const compressedSize = buf.readUInt32LE(cursor + 20);
    const uncompressedSize = buf.readUInt32LE(cursor + 24);
    const nameLen = buf.readUInt16LE(cursor + 28);
    const extraLen = buf.readUInt16LE(cursor + 30);
    const commentLen = buf.readUInt16LE(cursor + 32);
    const localOffset = buf.readUInt32LE(cursor + 42);
    const name = buf.subarray(cursor + 46, cursor + 46 + nameLen).toString('utf8');
    cursor += 46 + nameLen + extraLen + commentLen;

    if (localOffset + 30 > buf.length || buf.readUInt32LE(localOffset) !== 0x04034b50) {
      throw new Error(`Invalid local file header for "${name}".`);
    }
    const localNameLen = buf.readUInt16LE(localOffset + 26);
    const localExtraLen = buf.readUInt16LE(localOffset + 28);
    const localName = buf.subarray(localOffset + 30, localOffset + 30 + localNameLen).toString('utf8');
    if (localName !== name) {
      throw new Error(`Filename mismatch between central ("${name}") and local ("${localName}") header.`);
    }
    const dataStart = localOffset + 30 + localNameLen + localExtraLen;
    if ((flags & 0x0008) !== 0 && compressedSize === 0 && uncompressedSize > 0) {
      throw new Error(`Unsupported data descriptor on entry "${name}".`);
    }
    const dataEnd = dataStart + compressedSize;
    if (dataEnd > centralOffset) {
      throw new Error(`Compressed payload out of bounds for "${name}".`);
    }
    const compressedSlice = buf.subarray(dataStart, dataEnd);
    let data;
    if (method === 0) {
      data = new Uint8Array(compressedSlice);
    } else if (method === 8) {
      data = new Uint8Array(zlib.inflateRawSync(compressedSlice));
    } else {
      throw new Error(`Unsupported ZIP compression method ${method} for "${name}".`);
    }

    if (data.length !== uncompressedSize) {
      throw new Error(`Size mismatch for "${name}": expected ${uncompressedSize}, got ${data.length}.`);
    }
    const actualCrc = crc32(data);
    if (actualCrc !== expectedCrc) {
      throw new Error(`CRC32 mismatch for "${name}": expected 0x${expectedCrc.toString(16)}, got 0x${actualCrc.toString(16)}.`);
    }
    entries.set(name, data);
  }

  return entries;
}

export function buildChromiumManifest(baseManifest) {
  const next = structuredClone(baseManifest);
  delete next.browser_specific_settings;
  next.minimum_chrome_version = '109';
  return next;
}

export function buildFirefoxManifest(baseManifest) {
  const next = structuredClone(baseManifest);
  delete next.minimum_chrome_version;
  next.browser_specific_settings = {
    gecko: {
      id: 'pallattu-flow@pallattu.dev',
      strict_min_version: '109.0',
      data_collection_permissions: {
        required: ['none'],
      },
    },
  };
  return next;
}

export function validateBrowserStoreZip(zipBuffer, target) {
  const errors = [];
  let entries;
  try {
    entries = listAndReadZipEntries(zipBuffer);
  } catch (err) {
    return { valid: false, errors: [err instanceof Error ? err.message : String(err)] };
  }

  const forbiddenPatterns = [/\.map$/i, /^src\//, /^tests\//, /^node_modules\//, /^package\.json$/, /^tsconfig\.json$/, /^vite\.config\.ts$/];
  for (const name of entries.keys()) {
    if (forbiddenPatterns.some((re) => re.test(name))) {
      errors.push(`Forbidden file in ${target} archive: ${name}`);
    }
  }

  const manifestBytes = entries.get('manifest.json');
  if (!manifestBytes) {
    errors.push(`Missing manifest.json in ${target} archive.`);
    return { valid: false, errors };
  }

  let manifest;
  try {
    manifest = JSON.parse(Buffer.from(manifestBytes).toString('utf8'));
  } catch (err) {
    errors.push(`Invalid manifest.json JSON in ${target} archive: ${err instanceof Error ? err.message : String(err)}`);
    return { valid: false, errors };
  }

  if (manifest.manifest_version !== 3) {
    errors.push(`Expected manifest_version 3 for ${target}, got ${String(manifest.manifest_version)}.`);
  }
  for (const key of ['name', 'version', 'description']) {
    if (typeof manifest[key] !== 'string' || manifest[key].trim().length === 0) {
      errors.push(`Manifest "${key}" must be a non-empty string for ${target}.`);
    }
  }
  if (!Array.isArray(manifest.permissions) || manifest.permissions.length > 0) {
    errors.push(`Expected zero permissions ([]) in ${target} manifest.`);
  }
  const licenseBytes = entries.get('LICENSE');
  if (!licenseBytes || licenseBytes.length === 0) {
    errors.push(`Missing LICENSE in ${target} archive.`);
  }

  const icon128Path = manifest.icons?.['128'];
  if (typeof icon128Path !== 'string' || !entries.get(icon128Path)?.length) {
    errors.push(`Missing 128x128 icon asset "${String(icon128Path ?? 'icons.128')}" in ${target} archive.`);
  }

  const scripts = Array.isArray(manifest.content_scripts) ? manifest.content_scripts : [];
  if (scripts.length === 0) {
    errors.push(`Expected at least one content_scripts entry in ${target} manifest.`);
  }
  for (const cs of scripts) {
    for (const file of [...(cs.js ?? []), ...(cs.css ?? [])]) {
      const payload = entries.get(file);
      if (!payload || payload.length === 0) {
        errors.push(`Missing content_script asset "${file}" in ${target} archive.`);
      }
    }
  }

  if (target === 'chromium') {
    if (typeof manifest.minimum_chrome_version !== 'string' || !manifest.minimum_chrome_version) {
      errors.push('Chromium store archive must define minimum_chrome_version.');
    }
    if ('browser_specific_settings' in manifest) {
      errors.push('Chromium store archive must not include Firefox browser_specific_settings.');
    }
  } else if (target === 'firefox') {
    if ('minimum_chrome_version' in manifest) {
      errors.push('Firefox store archive must not include Chromium minimum_chrome_version.');
    }
    const gecko = manifest.browser_specific_settings?.gecko;
    if (!gecko || typeof gecko.id !== 'string' || !gecko.id.includes('@')) {
      errors.push('Firefox store archive must define browser_specific_settings.gecko.id.');
    }
    if (typeof gecko?.strict_min_version !== 'string' || !gecko.strict_min_version) {
      errors.push('Firefox store archive must define browser_specific_settings.gecko.strict_min_version.');
    }
    const requiredPerms = gecko?.data_collection_permissions?.required;
    if (!Array.isArray(requiredPerms) || !requiredPerms.includes('none')) {
      errors.push('Firefox store archive must declare browser_specific_settings.gecko.data_collection_permissions.required = ["none"].');
    }
  } else {
    errors.push(`Unknown browser target: ${String(target)}`);
  }

  return { valid: errors.length === 0, errors };
}

export function findUnresolvedPallattuImports(source) {
  const sf = ts.createSourceFile('bundle.js', source, ts.ScriptTarget.Latest, false, ts.ScriptKind.JS);
  const unresolved = [];
  const visit = (node) => {
    if (
      (ts.isImportDeclaration(node) || ts.isExportDeclaration(node)) &&
      node.moduleSpecifier &&
      ts.isStringLiteral(node.moduleSpecifier) &&
      node.moduleSpecifier.text.startsWith('@pallattu/')
    ) {
      unresolved.push(node.moduleSpecifier.text);
    } else if (
      ts.isCallExpression(node) &&
      node.arguments.length > 0 &&
      ts.isStringLiteralLike(node.arguments[0])
    ) {
      const callee = node.expression;
      const isRequire = ts.isIdentifier(callee) && callee.text === 'require';
      const isDynamicImport = callee.kind === ts.SyntaxKind.ImportKeyword;
      if ((isRequire || isDynamicImport) && node.arguments[0].text.startsWith('@pallattu/')) {
        unresolved.push(node.arguments[0].text);
      }
    }
    ts.forEachChild(node, visit);
  };
  visit(sf);
  return unresolved;
}

export function validateObsidianReleaseFiles({
  mainJs,
  manifestJson,
  stylesCss,
  packageJson,
  versionsJson,
}) {
  const errors = [];
  for (const key of ['id', 'name', 'version', 'minAppVersion', 'description', 'author']) {
    if (typeof manifestJson?.[key] !== 'string' || manifestJson[key].trim().length === 0) {
      errors.push(`Obsidian manifest.json missing non-empty "${key}".`);
    }
  }
  if (manifestJson?.version !== packageJson?.version) {
    errors.push(
      `Obsidian manifest version (${String(manifestJson?.version)}) does not match package.json (${String(packageJson?.version)}).`
    );
  }
  if (!versionsJson || versionsJson[manifestJson?.version] !== manifestJson?.minAppVersion) {
    errors.push(
      `Obsidian versions.json must map "${String(manifestJson?.version)}" to "${String(manifestJson?.minAppVersion)}".`
    );
  }
  if (typeof mainJs !== 'string' || mainJs.trim().length === 0) {
    errors.push('Obsidian main.js must be non-empty.');
  } else {
    const unresolved = findUnresolvedPallattuImports(mainJs);
    if (unresolved.length > 0) {
      errors.push(`Obsidian main.js contains unresolved @pallattu/* imports (${unresolved.join(', ')}).`);
    }
    if (!/module\.exports|exports\./.test(mainJs)) {
      errors.push('Obsidian main.js does not appear to export CommonJS plugin bindings.');
    }
  }
  if (typeof stylesCss !== 'string' || stylesCss.trim().length === 0) {
    errors.push('Obsidian styles.css must be non-empty.');
  }
  return { valid: errors.length === 0, errors };
}

export function validateVsixArchive(vsixBuffer, expectedVersion) {
  const errors = [];
  let entries;
  try {
    entries = listAndReadZipEntries(vsixBuffer);
  } catch (err) {
    return { valid: false, errors: [err instanceof Error ? err.message : String(err)] };
  }

  const lowerEntries = new Map();
  for (const [name, data] of entries.entries()) {
    lowerEntries.set(name.toLowerCase(), data);
  }

  const requiredFiles = [
    ['extension/package.json'],
    ['extension/dist/extension.cjs'],
    ['extension/media/icon.png'],
    ['extension/media/preview.css'],
    ['extension/syntaxes/pallattu-flow.tmLanguage.json'],
    ['extension/readme.md'],
    ['extension/changelog.md'],
    ['extension/license.txt', 'extension/license'],
  ];
  for (const alternatives of requiredFiles) {
    const matched = alternatives.some((candidate) => {
      const data = lowerEntries.get(candidate.toLowerCase());
      return data && data.length > 0;
    });
    if (!matched) {
      errors.push(`Missing or empty VSIX entry: ${alternatives[0]}`);
    }
  }

  for (const name of entries.keys()) {
    if (/\.map$/i.test(name) || /^extension\/(?:src|tests)\//.test(name)) {
      errors.push(`Forbidden development file leaked into VSIX: ${name}`);
    }
  }

  const pkgBytes = entries.get('extension/package.json');
  if (pkgBytes) {
    try {
      const pkg = JSON.parse(Buffer.from(pkgBytes).toString('utf8'));
      if (pkg.publisher !== 'Pallattu') {
        errors.push(`VSIX publisher must be "Pallattu", got "${String(pkg.publisher)}".`);
      }
      if (pkg.name !== 'pallattu-flow-markdown') {
        errors.push(`VSIX package name must be "pallattu-flow-markdown", got "${String(pkg.name)}".`);
      }
      if (expectedVersion && pkg.version !== expectedVersion) {
        errors.push(`VSIX version ${String(pkg.version)} does not match expected ${expectedVersion}.`);
      }
      if (pkg.icon !== 'media/icon.png') {
        errors.push(`VSIX icon must be "media/icon.png", got "${String(pkg.icon)}".`);
      }
      if (pkg.main !== './dist/extension.cjs') {
        errors.push(`VSIX main must be "./dist/extension.cjs", got "${String(pkg.main)}".`);
      }
      if (pkg.dependencies && Object.keys(pkg.dependencies).length > 0) {
        errors.push('VSIX dependencies must be empty for offline bundled packaging.');
      }
    } catch (err) {
      errors.push(`Invalid extension/package.json in VSIX: ${err instanceof Error ? err.message : String(err)}`);
    }
  }

  return { valid: errors.length === 0, errors };
}
