import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

const ROOT = resolve(__dirname, '../../..');

function extractImportedIdentifiers(code: string): string[] {
  const ids: string[] = [];
  const importRegex = /import\s+(?:type\s+)?\{([^}]+)\}\s+from\s+['"][^'"]+['"]/g;
  for (const match of code.matchAll(importRegex)) {
    const body = match[1] ?? '';
    for (const raw of body.split(',')) {
      const cleaned = raw.trim().replace(/^type\s+/, '');
      if (!cleaned) continue;
      const parts = cleaned.split(/\s+as\s+/);
      const localName = (parts[1] ?? parts[0] ?? '').trim();
      if (localName) ids.push(localName);
    }
  }
  return ids;
}

describe('docs portal copyable snippets (DOC01 / DOC03)', () => {
  it('has no duplicate imported identifiers in React snippets in examples/demo-code.ts', () => {
    const text = readFileSync(resolve(ROOT, 'examples/demo-code.ts'), 'utf8');
    const duplicates: string[] = [];
    for (const match of text.matchAll(/react:\s*`([\s\S]*?)`/g)) {
      const code = match[1] ?? '';
      const ids = extractImportedIdentifiers(code);
      const seen = new Set<string>();
      for (const id of ids) {
        if (seen.has(id)) {
          const line = text.slice(0, match.index ?? 0).split('\n').length;
          duplicates.push(`demo-code.ts:${line} duplicate "${id}"`);
        }
        seen.add(id);
      }
    }
    expect(duplicates).toEqual([]);
  });

  it('aliases colliding controller types and imports them from core packages in product-framework-docs.ts and ui-framework-docs.ts', () => {
    const productDocs = readFileSync(resolve(ROOT, 'examples/product-framework-docs.ts'), 'utf8');
    const uiDocs = readFileSync(resolve(ROOT, 'examples/ui-framework-docs.ts'), 'utf8');

    expect(productDocs).toContain('spec.reactView === spec.tsClass ? `${spec.tsClass}Instance` : spec.tsClass');
    expect(productDocs).not.toContain(
      "importStatement: `import { ${spec.reactView}, type ${spec.tsClass} } from '${spec.reactSubpath}';`"
    );

    expect(uiDocs).toContain('meta.reactView === meta.controller ? `${meta.controller}Instance` : meta.controller');
    expect(uiDocs).not.toContain(
      "import { ${meta.reactView}, type ${meta.controller} } from '@pallattu/react/ui';"
    );
    expect(uiDocs).toContain("import type { ${typeImport}, ${meta.optionsType} } from '${meta.subpath}';");
  });

  it('matches Start Here install commands to every framework choice (DOC02)', () => {
    const startHere = readFileSync(resolve(ROOT, 'examples/start-here.ts'), 'utf8');
    expect(startHere).toContain('INSTALL_COMMANDS: Record<QuickstartPkg, Record<QuickstartFw, string>>');
    expect(startHere).toContain('INSTALL_COMMANDS[quickstartPkg][quickstartFw]');
    for (const adapter of ['@pallattu/react react react-dom', '@pallattu/vue vue', '@pallattu/angular @angular/core', '@pallattu/svelte svelte']) {
      expect(startHere).toContain(adapter);
    }
  });
});
