import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { UI_TOKENS_DARK, UI_TOKENS_LIGHT } from '@pallattu/ui/tokens';

const REPO_ROOT = resolve(__dirname, '../../..');

function readRepoFile(relPath: string): string {
  return readFileSync(resolve(REPO_ROOT, relPath), 'utf8');
}

function hexToRgb(hex: string): [number, number, number] {
  const clean = hex.replace('#', '');
  const full = clean.length === 3 ? clean.split('').map((ch) => ch + ch).join('') : clean;
  const num = Number.parseInt(full, 16);
  return [(num >> 16) & 255, (num >> 8) & 255, num & 255];
}

function relativeLuminance(hex: string): number {
  const [r, g, b] = hexToRgb(hex).map((channel) => {
    const s = channel / 255;
    return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
  }) as [number, number, number];
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

function contrastRatio(fgHex: string, bgHex: string): number {
  const l1 = relativeLuminance(fgHex);
  const l2 = relativeLuminance(bgHex);
  return (Math.max(l1, l2) + 0.05) / (Math.min(l1, l2) + 0.05);
}

function extractCssBlock(source: string, selectorStart: string): string {
  const start = source.indexOf(selectorStart);
  if (start === -1) {
    throw new Error(`Selector not found: ${selectorStart}`);
  }
  const openBrace = source.indexOf('{', start);
  const closeBrace = source.indexOf('}', openBrace);
  if (openBrace === -1 || closeBrace === -1) {
    throw new Error(`Unclosed block for selector: ${selectorStart}`);
  }
  return source.slice(openBrace + 1, closeBrace);
}

function extractCssVar(block: string, name: string): string | undefined {
  const escaped = name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const match = block.match(new RegExp(`${escaped}\\s*:\\s*([^;]+);`));
  return match?.[1]?.trim().toLowerCase();
}

function extractJsDarkVars(source: string): Record<string, string> {
  const match = source.match(/const DARK_THEME_VARS\s*:\s*Record<string,\s*string>\s*=\s*\{([^}]+)\}/);
  if (!match?.[1]) {
    throw new Error('DARK_THEME_VARS not found');
  }
  const out: Record<string, string> = {};
  for (const entry of match[1].matchAll(/'(--pd-[^']+)'\s*:\s*'([^']+)'/g)) {
    const key = entry[1];
    const val = entry[2];
    if (key && val) out[key] = val.toLowerCase();
  }
  return out;
}

const CANONICAL_LIGHT = {
  bg: '#f8fafc',
  surface: '#ffffff',
  surfaceSubtle: '#f1f5f9',
  surfaceRaised: '#ffffff',
  surfaceOverlay: '#ffffff',
  border: '#cbd5e1',
  text: '#0f172a',
  textMuted: '#475569',
  accent: '#1d4ed8',
  radius: '8px',
} as const;

const CANONICAL_DARK = {
  bg: '#090d16',
  surface: '#0f172a',
  surfaceSubtle: '#1e293b',
  surfaceRaised: '#162033',
  surfaceOverlay: '#1e293b',
  border: '#334155',
  text: '#f8fafc',
  textMuted: '#cbd5e1',
  accent: '#2563eb',
} as const;

describe('Workspace --pd-* design token parity (UX1.1)', () => {
  it('aligns UI kit token objects to canonical light and dark defaults', () => {
    for (const [key, expected] of Object.entries(CANONICAL_LIGHT)) {
      expect(UI_TOKENS_LIGHT[key as keyof typeof UI_TOKENS_LIGHT].toLowerCase(), `light.${key}`).toBe(expected);
    }
    for (const [key, expected] of Object.entries(CANONICAL_DARK)) {
      expect(UI_TOKENS_DARK[key as keyof typeof UI_TOKENS_DARK].toLowerCase(), `dark.${key}`).toBe(expected);
    }
  });

  it('aligns deck stylesheet, demo styles, and web component dark palettes', () => {
    const deckCss = readRepoFile('packages/deck/src/styles/pallattu-deck.css');
    const deckLight = extractCssBlock(deckCss, '.pd-root {');
    const deckDark = extractCssBlock(deckCss, '.pd-root[data-theme="dark"] {');

    expect(extractCssVar(deckLight, '--pd-bg')).toBe(CANONICAL_LIGHT.bg);
    expect(extractCssVar(deckLight, '--pd-surface')).toBe(CANONICAL_LIGHT.surface);
    expect(extractCssVar(deckLight, '--pd-surface-subtle')).toBe(CANONICAL_LIGHT.surfaceSubtle);
    expect(extractCssVar(deckLight, '--pd-surface-raised')).toBe(CANONICAL_LIGHT.surfaceRaised);
    expect(extractCssVar(deckLight, '--pd-surface-overlay')).toBe(CANONICAL_LIGHT.surfaceOverlay);
    expect(extractCssVar(deckLight, '--pd-border')).toBe(CANONICAL_LIGHT.border);
    expect(extractCssVar(deckLight, '--pd-text')).toBe(CANONICAL_LIGHT.text);
    expect(extractCssVar(deckLight, '--pd-text-muted')).toBe(CANONICAL_LIGHT.textMuted);
    expect(extractCssVar(deckLight, '--pd-accent')).toBe(CANONICAL_LIGHT.accent);
    expect(extractCssVar(deckLight, '--pd-radius')).toBe(CANONICAL_LIGHT.radius);

    expect(extractCssVar(deckDark, '--pd-bg')).toBe(CANONICAL_DARK.bg);
    expect(extractCssVar(deckDark, '--pd-surface')).toBe(CANONICAL_DARK.surface);
    expect(extractCssVar(deckDark, '--pd-surface-subtle')).toBe(CANONICAL_DARK.surfaceSubtle);
    expect(extractCssVar(deckDark, '--pd-surface-raised')).toBe(CANONICAL_DARK.surfaceRaised);
    expect(extractCssVar(deckDark, '--pd-surface-overlay')).toBe(CANONICAL_DARK.surfaceOverlay);
    expect(extractCssVar(deckDark, '--pd-border')).toBe(CANONICAL_DARK.border);
    expect(extractCssVar(deckDark, '--pd-text')).toBe(CANONICAL_DARK.text);
    expect(extractCssVar(deckDark, '--pd-text-muted')).toBe(CANONICAL_DARK.textMuted);
    expect(extractCssVar(deckDark, '--pd-accent')).toBe(CANONICAL_DARK.accent);

    const demoCss = readRepoFile('examples/styles.css');
    const demoLight = extractCssBlock(demoCss, ':root {');
    const demoDark = extractCssBlock(demoCss, 'body.dark {');

    expect(extractCssVar(demoLight, '--pd-bg')).toBe(CANONICAL_LIGHT.bg);
    expect(extractCssVar(demoLight, '--pd-surface')).toBe(CANONICAL_LIGHT.surface);
    expect(extractCssVar(demoLight, '--pd-surface-subtle')).toBe(CANONICAL_LIGHT.surfaceSubtle);
    expect(extractCssVar(demoLight, '--pd-surface-raised')).toBe(CANONICAL_LIGHT.surfaceRaised);
    expect(extractCssVar(demoLight, '--pd-surface-overlay')).toBe(CANONICAL_LIGHT.surfaceOverlay);
    expect(extractCssVar(demoLight, '--pd-border')).toBe(CANONICAL_LIGHT.border);
    expect(extractCssVar(demoLight, '--pd-text')).toBe(CANONICAL_LIGHT.text);
    expect(extractCssVar(demoLight, '--pd-text-muted')).toBe(CANONICAL_LIGHT.textMuted);
    expect(extractCssVar(demoLight, '--pd-accent')).toBe(CANONICAL_LIGHT.accent);
    expect(extractCssVar(demoLight, '--pd-radius')).toBe(CANONICAL_LIGHT.radius);

    expect(extractCssVar(demoDark, '--pd-bg')).toBe(CANONICAL_DARK.bg);
    expect(extractCssVar(demoDark, '--pd-surface')).toBe(CANONICAL_DARK.surface);
    expect(extractCssVar(demoDark, '--pd-surface-subtle')).toBe(CANONICAL_DARK.surfaceSubtle);
    expect(extractCssVar(demoDark, '--pd-surface-raised')).toBe(CANONICAL_DARK.surfaceRaised);
    expect(extractCssVar(demoDark, '--pd-surface-overlay')).toBe(CANONICAL_DARK.surfaceOverlay);
    expect(extractCssVar(demoDark, '--pd-border')).toBe(CANONICAL_DARK.border);
    expect(extractCssVar(demoDark, '--pd-text')).toBe(CANONICAL_DARK.text);
    expect(extractCssVar(demoDark, '--pd-text-muted')).toBe(CANONICAL_DARK.textMuted);
    expect(extractCssVar(demoDark, '--pd-accent')).toBe(CANONICAL_DARK.accent);

    for (const file of [
      'packages/charts/src/web-component.ts',
      'packages/table/src/web-component.ts',
    ]) {
      const darkVars = extractJsDarkVars(readRepoFile(file));
      expect(darkVars['--pd-bg'], file).toBe(CANONICAL_DARK.bg);
      expect(darkVars['--pd-surface'], file).toBe(CANONICAL_DARK.surface);
      expect(darkVars['--pd-surface-subtle'], file).toBe(CANONICAL_DARK.surfaceSubtle);
      expect(darkVars['--pd-surface-raised'], file).toBe(CANONICAL_DARK.surfaceRaised);
      expect(darkVars['--pd-surface-overlay'], file).toBe(CANONICAL_DARK.surfaceOverlay);
      expect(darkVars['--pd-border'], file).toBe(CANONICAL_DARK.border);
      expect(darkVars['--pd-text'], file).toBe(CANONICAL_DARK.text);
      expect(darkVars['--pd-text-muted'], file).toBe(CANONICAL_DARK.textMuted);
      expect(darkVars['--pd-accent'], file).toBe(CANONICAL_DARK.accent);
    }
  });

  it('aligns fallback tokens across standalone ui-styles modules', () => {
    const packages = [
      ['packages/flow/src/ui-styles.ts', '.pf-root {'],
      ['packages/forms/src/ui-styles.ts', '.pfm-root {'],
      ['packages/ingest/src/ui-styles.ts', '.pi-root {'],
      ['packages/query/src/ui-styles.ts', '.pq-root {'],
      ['packages/schedule/src/ui-styles.ts', '.ps-root {'],
      ['packages/diff/src/ui-styles.ts', '.pdiff-root {'],
    ] as const;

    for (const [file, selector] of packages) {
      const src = readRepoFile(file);
      const light = extractCssBlock(src, selector);
      expect(light, `${file} surface-subtle`).toContain(`var(--pd-surface-subtle, ${CANONICAL_LIGHT.surfaceSubtle})`);
      expect(light, `${file} border`).toContain(`var(--pd-border, ${CANONICAL_LIGHT.border})`);
      expect(light, `${file} text`).toContain(`var(--pd-text, ${CANONICAL_LIGHT.text})`);
      expect(light, `${file} text-muted`).toContain(`var(--pd-text-muted, ${CANONICAL_LIGHT.textMuted})`);
      expect(light, `${file} accent`).toContain(`var(--pd-accent, ${CANONICAL_LIGHT.accent})`);
      expect(light, `${file} radius`).toContain(`var(--pd-radius, ${CANONICAL_LIGHT.radius})`);
      expect(light, `${file} font-family`).toContain('var(--pd-font-family,');
    }

    const exportCss = readRepoFile('packages/export/src/ui-styles.ts');
    expect(exportCss).toContain(`var(--pd-surface-subtle, ${CANONICAL_LIGHT.surfaceSubtle})`);
    expect(exportCss).toContain(`var(--pd-accent, ${CANONICAL_LIGHT.accent})`);
    expect(exportCss).toContain(`var(--pd-radius, ${CANONICAL_LIGHT.radius})`);
    expect(exportCss).toContain('var(--pd-font-family,');
  });

  it('meets WCAG 2.2 AA (>= 4.5:1) contrast for canonical light and dark pairs', () => {
    for (const [mode, t] of [
      ['light', CANONICAL_LIGHT],
      ['dark', CANONICAL_DARK],
    ] as const) {
      expect(contrastRatio(t.text, t.bg), `${mode} text/bg`).toBeGreaterThanOrEqual(4.5);
      expect(contrastRatio(t.text, t.surface), `${mode} text/surface`).toBeGreaterThanOrEqual(4.5);
      expect(contrastRatio(t.text, t.surfaceSubtle), `${mode} text/surfaceSubtle`).toBeGreaterThanOrEqual(4.5);
      expect(contrastRatio(t.text, t.surfaceRaised), `${mode} text/surfaceRaised`).toBeGreaterThanOrEqual(4.5);
      expect(contrastRatio(t.text, t.surfaceOverlay), `${mode} text/surfaceOverlay`).toBeGreaterThanOrEqual(4.5);
      expect(contrastRatio(t.textMuted, t.bg), `${mode} muted/bg`).toBeGreaterThanOrEqual(4.5);
      expect(contrastRatio(t.textMuted, t.surface), `${mode} muted/surface`).toBeGreaterThanOrEqual(4.5);
      expect(contrastRatio(t.textMuted, t.surfaceSubtle), `${mode} muted/surfaceSubtle`).toBeGreaterThanOrEqual(4.5);
      expect(contrastRatio(t.textMuted, t.surfaceRaised), `${mode} muted/surfaceRaised`).toBeGreaterThanOrEqual(4.5);
      expect(contrastRatio(t.textMuted, t.surfaceOverlay), `${mode} muted/surfaceOverlay`).toBeGreaterThanOrEqual(4.5);
      expect(contrastRatio('#ffffff', t.accent), `${mode} white/accent`).toBeGreaterThanOrEqual(4.5);
    }
  });

  it('keeps canonical motion tokens aligned across UI, Deck, and Demo (UX3.5)', () => {
    expect(UI_TOKENS_LIGHT.durationFast).toBe('120ms');
    expect(UI_TOKENS_LIGHT.durationNormal).toBe('200ms');
    expect(UI_TOKENS_LIGHT.easeStandard).toBe('cubic-bezier(0.2, 0, 0, 1)');
    expect(UI_TOKENS_DARK.durationFast).toBe('120ms');

    const deckCss = readRepoFile('packages/deck/src/styles/pallattu-deck.css');
    const demoCss = readRepoFile('examples/styles.css');
    for (const src of [deckCss, demoCss]) {
      expect(src).toContain('--pd-duration-fast: 120ms;');
      expect(src).toContain('--pd-duration-normal: 200ms;');
      expect(src).toContain('--pd-ease-standard: cubic-bezier(0.2, 0, 0, 1);');
      expect(src).toContain('@media (prefers-reduced-motion: reduce)');
    }
  });
});
