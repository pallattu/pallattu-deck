import { describe, expect, it } from 'vitest';
import {
  UI_STYLE_ID,
  UI_TOKENS_DARK,
  UI_TOKENS_LIGHT,
  UI_TOKEN_CSS_MAP,
  createThemeCss,
  getUiBaseCss,
  injectUiStyles,
  mapHostPaletteToTokens,
  sanitizeCssValue,
} from '../src/tokens.js';

function hexToRgb(hex: string): [number, number, number] {
  const clean = hex.replace('#', '');
  const full = clean.length === 3
    ? clean.split('').map((ch) => ch + ch).join('')
    : clean;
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
  const lighter = Math.max(l1, l2);
  const darker = Math.min(l1, l2);
  return (lighter + 0.05) / (darker + 0.05);
}

describe('@pallattu/ui design tokens and theme CSS', () => {
  it('meets WCAG 2.2 AA (>= 4.5:1) contrast on all text/surface pairs in light and dark themes', () => {
    for (const [name, tokens] of [
      ['light', UI_TOKENS_LIGHT],
      ['dark', UI_TOKENS_DARK],
    ] as const) {
      const pairs: Array<[string, string, string]> = [
        ['text on surface', tokens.text, tokens.surface],
        ['text on bg', tokens.text, tokens.bg],
        ['text on surfaceSubtle', tokens.text, tokens.surfaceSubtle],
        ['text on surfaceRaised', tokens.text, tokens.surfaceRaised],
        ['text on surfaceOverlay', tokens.text, tokens.surfaceOverlay],
        ['textMuted on surface', tokens.textMuted, tokens.surface],
        ['textMuted on bg', tokens.textMuted, tokens.bg],
        ['textMuted on surfaceSubtle', tokens.textMuted, tokens.surfaceSubtle],
        ['textMuted on surfaceRaised', tokens.textMuted, tokens.surfaceRaised],
        ['textMuted on surfaceOverlay', tokens.textMuted, tokens.surfaceOverlay],
        ['accentText on accentSurface', tokens.accentText, tokens.accentSurface],
        ['accentText on surface', tokens.accentText, tokens.surface],
        ['accentContrast on accent', tokens.accentContrast, tokens.accent],
        ['successText on successSurface', tokens.successText, tokens.successSurface],
        ['successText on surface', tokens.successText, tokens.surface],
        ['warningText on warningSurface', tokens.warningText, tokens.warningSurface],
        ['warningText on surface', tokens.warningText, tokens.surface],
        ['dangerText on dangerSurface', tokens.dangerText, tokens.dangerSurface],
        ['dangerText on surface', tokens.dangerText, tokens.surface],
        ['infoText on infoSurface', tokens.infoText, tokens.infoSurface],
        ['infoText on surface', tokens.infoText, tokens.surface],
      ];

      for (const [pairLabel, fg, bg] of pairs) {
        const ratio = contrastRatio(fg, bg);
        expect(ratio, `${name}: ${pairLabel} (${fg} on ${bg})`).toBeGreaterThanOrEqual(4.5);
      }
    }
  });

  it('sanitizes CSS values and maps host palettes safely', () => {
    expect(sanitizeCssValue('#5234bc')).toBe('#5234bc');
    expect(sanitizeCssValue('16px')).toBe('16px');
    expect(sanitizeCssValue('red; } body { display: none')).toBeNull();
    expect(sanitizeCssValue('url(javascript:alert(1))')).toBeNull();
    expect(sanitizeCssValue('<style>alert(1)</style>')).toBeNull();
    expect(sanitizeCssValue('@import "https://evil.example/a.css"')).toBeNull();

    const mapped = mapHostPaletteToTokens({
      canvas: '#f8f7fb',
      surface: '#ffffff',
      text: '#211b34',
      muted: '#595568',
      accent: '#5234bc',
      radius: 16,
      dangerText: 'red; } * { color: red',
    });

    expect(mapped.bg).toBe('#f8f7fb');
    expect(mapped.surface).toBe('#ffffff');
    expect(mapped.textMuted).toBe('#595568');
    expect(mapped.accent).toBe('#5234bc');
    expect(mapped.focus).toBe('#5234bc');
    expect(mapped.radius).toBe('16px');
    expect(mapped.radiusSm).toBe('10px');
    expect(mapped.radiusLg).toBe('22px');
    expect(mapped.dangerText).toBeUndefined();
  });

  it('generates scoped theme CSS and keeps injectUiStyles SSR-safe', () => {
    const css = createThemeCss({
      selector: '.app-root',
      darkSelector: '.app-root[data-theme="dark"]',
      light: { accent: '#5234bc' },
      includePrimitivesCss: true,
    });

    expect(css).toContain('.app-root {');
    expect(css).toContain(`${UI_TOKEN_CSS_MAP.accent}: #5234bc;`);
    expect(css).toContain('.app-root[data-theme="dark"] {');
    expect(css).toContain('.pui-callout');
    expect(getUiBaseCss()).toContain('.pui-card-grid');

    // Malicious selector falls back safely
    const safeCss = createThemeCss({ selector: ':root { } body { display: none' });
    expect(safeCss.startsWith(':root {')).toBe(true);
    expect(safeCss).not.toContain('display: none');

    // Node SSR environment has no document
    expect(UI_STYLE_ID).toBe('pallattu-ui-styles');
    expect(injectUiStyles()).toBeNull();
  });

  it('includes container queries for embedded AppShell and Calendar (UX4.1)', () => {
    const css = getUiBaseCss();
    expect(css).toContain('container-name: pui-shell;');
    expect(css).toContain('@container pui-shell (max-width: 720px)');
    expect(css).toContain('container-name: pui-cal;');
    expect(css).toContain('@container pui-cal (max-width: 640px)');
  });

  it('expands interactive touch targets under @media (pointer: coarse) (UX4.2)', () => {
    const css = getUiBaseCss();
    expect(css).toContain('@media (pointer: coarse)');
    expect(css).toContain('.pui-btn');
    expect(css).toContain('.pui-page-btn');
    expect(css).toContain('.pui-dp-day');
    expect(css).toContain('min-block-size: 40px;');
  });

  it('includes @media (forced-colors: active) rules for core primitives (UX1.4)', () => {
    const css = getUiBaseCss();
    expect(css).toContain('@media (forced-colors: active)');
    expect(css).toContain('.pui-btn--primary');
    expect(css).toContain('.pui-tab[aria-selected="true"]');
    expect(css).toContain('.pui-surface :focus-visible');
  });

  it('defines canonical motion tokens and unified reduced-motion rules (UX3.5)', () => {
    expect(UI_TOKENS_LIGHT.durationFast).toBe('120ms');
    expect(UI_TOKENS_LIGHT.durationNormal).toBe('200ms');
    expect(UI_TOKENS_LIGHT.easeStandard).toBe('cubic-bezier(0.2, 0, 0, 1)');
    expect(UI_TOKENS_DARK.durationFast).toBe('120ms');
    const css = getUiBaseCss();
    expect(css).toContain('--pui-duration-fast: var(--pd-duration-fast, 120ms);');
    expect(css).toContain('--pui-duration-normal: var(--pd-duration-normal, 200ms);');
    expect(css).toContain('--pui-ease-standard: var(--pd-ease-standard, cubic-bezier(0.2, 0, 0, 1));');
    expect(css).toContain('--pui-duration-fast: 0ms;');
  });
});
