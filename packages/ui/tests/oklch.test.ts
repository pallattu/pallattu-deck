import { describe, expect, it } from 'vitest';
import {
  deriveBrandPalette,
  getContrastRatio,
  oklchToHex,
  parseHexColor,
  srgbToOklch,
} from '../src/oklch.js';

describe('@pallattu/ui perceptual OKLCH palette derivation (UX1.4)', () => {
  it('parses 3- and 6-digit hex colors and round-trips sRGB <-> OKLCH accurately', () => {
    expect(parseHexColor('#fff')).toEqual([1, 1, 1]);
    expect(parseHexColor('#000000')).toEqual([0, 0, 0]);
    expect(parseHexColor('not-a-color')).toBeNull();

    for (const hex of ['#1d4ed8', '#eab308', '#06b6d4', '#4c1d95', '#dc2626', '#475569']) {
      const rgb = parseHexColor(hex)!;
      const oklch = srgbToOklch(rgb[0], rgb[1], rgb[2]);
      const roundTripped = oklchToHex(oklch.l, oklch.c, oklch.h);
      expect(getContrastRatio(hex, roundTripped)).toBeLessThan(1.06);
    }
  });

  it('derives WCAG AA (>= 4.5:1) light and dark brand tokens across extreme hues', () => {
    for (const brand of ['#eab308', '#06b6d4', '#4c1d95', '#dc2626', '#475569', '#22c55e']) {
      const derived = deriveBrandPalette(brand);
      expect(derived.light.accent).toMatch(/^#[0-9a-f]{6}$/);
      expect(derived.dark.accent).toMatch(/^#[0-9a-f]{6}$/);

      expect(derived.contrast.lightAccentContrastOnAccent, `${brand} light btn`).toBeGreaterThanOrEqual(4.5);
      expect(derived.contrast.lightAccentTextOnSurface, `${brand} light text/surface`).toBeGreaterThanOrEqual(4.5);
      expect(derived.contrast.lightAccentTextOnAccentSurface, `${brand} light text/tint`).toBeGreaterThanOrEqual(4.5);
      expect(derived.contrast.darkAccentContrastOnAccent, `${brand} dark btn`).toBeGreaterThanOrEqual(4.5);
      expect(derived.contrast.darkAccentTextOnSurface, `${brand} dark text/surface`).toBeGreaterThanOrEqual(4.5);
      expect(derived.contrast.darkAccentTextOnAccentSurface, `${brand} dark text/tint`).toBeGreaterThanOrEqual(4.5);
    }
  });

  it('falls back cleanly when given an invalid brand hex string', () => {
    const fallback = deriveBrandPalette('invalid');
    expect(fallback.brandHex).toBe('#1d4ed8');
    expect(fallback.contrast.lightAccentContrastOnAccent).toBeGreaterThanOrEqual(4.5);
    expect(fallback.contrast.darkAccentTextOnSurface).toBeGreaterThanOrEqual(4.5);
  });
});
