import { UI_TOKENS_DARK, UI_TOKENS_LIGHT } from './tokens.js';
import type { UiThemeTokens } from './types.js';

export interface OklchColor {
  /** Perceptual lightness in [0, 1]. */
  l: number;
  /** Chroma (non-negative). */
  c: number;
  /** Hue angle in degrees [0, 360). */
  h: number;
}

export interface DeriveBrandPaletteOptions {
  /** Minimum WCAG contrast ratio for text and button foreground pairs. Defaults to 4.5. */
  minContrast?: number;
}

export interface DerivedBrandContrastSummary {
  lightAccentOnSurface: number;
  lightAccentContrastOnAccent: number;
  lightAccentTextOnSurface: number;
  lightAccentTextOnAccentSurface: number;
  darkAccentOnSurface: number;
  darkAccentContrastOnAccent: number;
  darkAccentTextOnSurface: number;
  darkAccentTextOnAccentSurface: number;
}

export interface DerivedBrandPalette {
  brandHex: string;
  light: Partial<UiThemeTokens>;
  dark: Partial<UiThemeTokens>;
  contrast: DerivedBrandContrastSummary;
}

const DEFAULT_BRAND_HEX = '#1d4ed8';

function clamp01(n: number): number {
  if (!Number.isFinite(n)) return 0;
  return n < 0 ? 0 : n > 1 ? 1 : n;
}

function srgbToLinear(channel: number): number {
  const s = clamp01(channel);
  return s <= 0.04045 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
}

function linearToSrgb(channel: number): number {
  const c = clamp01(channel);
  return c <= 0.0031308 ? c * 12.92 : 1.055 * c ** (1 / 2.4) - 0.055;
}

function rgbToHex(r: number, g: number, b: number): string {
  const toByte = (v: number): string =>
    Math.round(clamp01(v) * 255)
      .toString(16)
      .padStart(2, '0');
  return `#${toByte(r)}${toByte(g)}${toByte(b)}`;
}

/** Parses a 3- or 6-digit hex color into normalized [0, 1] sRGB channels. */
export function parseHexColor(hex: string): [number, number, number] | null {
  if (typeof hex !== 'string') return null;
  const trimmed = hex.trim().replace(/^#/, '');
  if (/^[0-9a-fA-F]{3}$/.test(trimmed)) {
    const r = Number.parseInt(trimmed[0]! + trimmed[0]!, 16) / 255;
    const g = Number.parseInt(trimmed[1]! + trimmed[1]!, 16) / 255;
    const b = Number.parseInt(trimmed[2]! + trimmed[2]!, 16) / 255;
    return [r, g, b];
  }
  if (/^[0-9a-fA-F]{6}$/.test(trimmed)) {
    const r = Number.parseInt(trimmed.slice(0, 2), 16) / 255;
    const g = Number.parseInt(trimmed.slice(2, 4), 16) / 255;
    const b = Number.parseInt(trimmed.slice(4, 6), 16) / 255;
    return [r, g, b];
  }
  return null;
}

/** Converts normalized sRGB channels [0, 1] to perceptual OKLCH. */
export function srgbToOklch(r: number, g: number, b: number): OklchColor {
  const lr = srgbToLinear(r);
  const lg = srgbToLinear(g);
  const lb = srgbToLinear(b);

  const l = 0.4122214708 * lr + 0.5363325363 * lg + 0.0514459929 * lb;
  const m = 0.2119034982 * lr + 0.6806995451 * lg + 0.1073969566 * lb;
  const s = 0.0883024619 * lr + 0.2817188376 * lg + 0.6299787005 * lb;

  const l_ = Math.cbrt(l);
  const m_ = Math.cbrt(m);
  const s_ = Math.cbrt(s);

  const okL = 0.2104542553 * l_ + 0.793617785 * m_ - 0.0040720468 * s_;
  const okA = 1.9779984951 * l_ - 2.428592205 * m_ + 0.4505937099 * s_;
  const okB = 0.0259040371 * l_ + 0.7827717662 * m_ - 0.808675766 * s_;

  const c = Math.sqrt(okA * okA + okB * okB);
  const hRaw = (Math.atan2(okB, okA) * 180) / Math.PI;
  const h = c < 1e-5 ? 0 : (hRaw + 360) % 360;

  return { l: okL, c, h };
}

function oklchToLinearRgb(l: number, c: number, h: number): [number, number, number] {
  const rad = (h * Math.PI) / 180;
  const okA = c * Math.cos(rad);
  const okB = c * Math.sin(rad);

  const l_ = l + 0.3963377774 * okA + 0.2158037573 * okB;
  const m_ = l - 0.1055613458 * okA - 0.0638541728 * okB;
  const s_ = l - 0.0894841775 * okA - 1.291485548 * okB;

  const l3 = l_ * l_ * l_;
  const m3 = m_ * m_ * m_;
  const s3 = s_ * s_ * s_;

  const lr = 4.0767416621 * l3 - 3.3077115913 * m3 + 0.2309699292 * s3;
  const lg = -1.2684380046 * l3 + 2.6097574011 * m3 - 0.3413193965 * s3;
  const lb = -0.0041960863 * l3 - 0.7034186147 * m3 + 1.707614701 * s3;

  return [lr, lg, lb];
}

function isInSrgbGamut(rgb: [number, number, number]): boolean {
  return (
    rgb[0] >= -1e-4 &&
    rgb[0] <= 1 + 1e-4 &&
    rgb[1] >= -1e-4 &&
    rgb[1] <= 1 + 1e-4 &&
    rgb[2] >= -1e-4 &&
    rgb[2] <= 1 + 1e-4
  );
}

/** Converts perceptual OKLCH to a gamut-mapped `#rrggbb` hex string. */
export function oklchToHex(l: number, c: number, h: number): string {
  const safeL = clamp01(l);
  const safeC = Math.max(0, Number.isFinite(c) ? c : 0);
  const safeH = Number.isFinite(h) ? ((h % 360) + 360) % 360 : 0;

  // Binary search chroma down to stay strictly inside the sRGB gamut while keeping lightness and hue steady.
  let linear = oklchToLinearRgb(safeL, safeC, safeH);
  if (!isInSrgbGamut(linear)) {
    let low = 0;
    let high = safeC;
    for (let i = 0; i < 16; i++) {
      const mid = (low + high) / 2;
      const probe = oklchToLinearRgb(safeL, mid, safeH);
      if (isInSrgbGamut(probe)) {
        low = mid;
      } else {
        high = mid;
      }
    }
    linear = oklchToLinearRgb(safeL, low, safeH);
  }

  return rgbToHex(linearToSrgb(linear[0]), linearToSrgb(linear[1]), linearToSrgb(linear[2]));
}

function relativeLuminanceHex(hex: string): number {
  const rgb = parseHexColor(hex);
  if (!rgb) return 0;
  return 0.2126 * srgbToLinear(rgb[0]) + 0.7152 * srgbToLinear(rgb[1]) + 0.0722 * srgbToLinear(rgb[2]);
}

/** Computes the WCAG 2.2 relative luminance contrast ratio between two hex colors. */
export function getContrastRatio(fgHex: string, bgHex: string): number {
  const l1 = relativeLuminanceHex(fgHex);
  const l2 = relativeLuminanceHex(bgHex);
  const lighter = Math.max(l1, l2);
  const darker = Math.min(l1, l2);
  return (lighter + 0.05) / (darker + 0.05);
}

function roundRatio(n: number): number {
  return Math.round(n * 100) / 100;
}

function adjustLightnessForContrast(
  base: OklchColor,
  backgrounds: string[],
  minContrast: number,
  direction: 'darker' | 'lighter',
  minL = 0.08,
  maxL = 0.96
): string {
  const meets = (hex: string): boolean => backgrounds.every((bg) => getContrastRatio(hex, bg) >= minContrast);
  let candidate = oklchToHex(Math.min(maxL, Math.max(minL, base.l)), base.c, base.h);
  if (meets(candidate)) return candidate;

  const step = direction === 'darker' ? -0.02 : 0.02;
  let l = Math.min(maxL, Math.max(minL, base.l));
  for (let i = 0; i < 48; i++) {
    l = Math.min(maxL, Math.max(minL, l + step));
    // Softly temper chroma near extreme lightness so hues remain pleasing
    const cScale = l < 0.22 || l > 0.85 ? 0.78 : 1;
    candidate = oklchToHex(l, base.c * cScale, base.h);
    if (meets(candidate)) return candidate;
    if (l <= minL || l >= maxL) break;
  }

  // Fallback to pure dark/light text if requested ratio cannot be met by chroma tint alone
  return direction === 'darker' ? oklchToHex(0.12, 0, base.h) : oklchToHex(0.95, 0, base.h);
}

/**
 * Derives WCAG-verified light and dark semantic brand tokens from a single hex color
 * using perceptual OKLCH lightness scaling and zero external dependencies.
 */
export function deriveBrandPalette(
  brandHex: string,
  options?: DeriveBrandPaletteOptions
): DerivedBrandPalette {
  const parsed = parseHexColor(brandHex) ?? parseHexColor(DEFAULT_BRAND_HEX)!;
  const normalizedBrand = rgbToHex(parsed[0], parsed[1], parsed[2]);
  const base = srgbToOklch(parsed[0], parsed[1], parsed[2]);
  const minContrast =
    typeof options?.minContrast === 'number' && Number.isFinite(options.minContrast) && options.minContrast > 1
      ? Math.min(21, options.minContrast)
      : 4.5;

  const lightSurface = UI_TOKENS_LIGHT.surface;
  const darkSurface = UI_TOKENS_DARK.surface;
  const tintChroma = Math.min(0.018, base.c * 0.14);

  const lightBg = oklchToHex(0.985, tintChroma * 0.45, base.h);
  const lightSubtle = oklchToHex(0.955, tintChroma * 0.7, base.h);
  const lightAccentSurface = oklchToHex(0.95, Math.min(0.045, base.c * 0.28), base.h);
  const lightAccent = adjustLightnessForContrast(
    base,
    ['#ffffff'],
    minContrast,
    'darker',
    0.16,
    0.65
  );
  const lightAccentText = adjustLightnessForContrast(
    base,
    [lightSurface, lightAccentSurface],
    minContrast,
    'darker',
    0.14,
    0.62
  );
  const lightAccentContrast = '#ffffff';

  const darkAccentSurface = oklchToHex(0.24, Math.min(0.07, base.c * 0.45), base.h);
  const darkAccent = adjustLightnessForContrast(
    { l: Math.max(0.42, Math.min(0.55, base.l)), c: base.c, h: base.h },
    ['#ffffff'],
    minContrast,
    'darker',
    0.18,
    0.62
  );
  const darkAccentText = adjustLightnessForContrast(
    { l: Math.max(0.76, base.l), c: Math.min(0.14, base.c * 0.8), h: base.h },
    [darkSurface, darkAccentSurface],
    minContrast,
    'lighter',
    0.65,
    0.96
  );
  const darkFocus = adjustLightnessForContrast(
    { l: Math.max(0.72, base.l), c: Math.min(0.18, base.c * 0.9), h: base.h },
    [darkSurface],
    3.5,
    'lighter',
    0.6,
    0.94
  );

  return {
    brandHex: normalizedBrand,
    light: {
      bg: lightBg,
      surface: lightSurface,
      surfaceSubtle: lightSubtle,
      accent: lightAccent,
      accentSurface: lightAccentSurface,
      accentText: lightAccentText,
      accentContrast: lightAccentContrast,
      focus: lightAccent,
      infoSurface: lightAccentSurface,
      infoText: lightAccentText,
      infoBorder: lightAccent,
    },
    dark: {
      accent: darkAccent,
      accentSurface: darkAccentSurface,
      accentText: darkAccentText,
      accentContrast: '#ffffff',
      focus: darkFocus,
      infoSurface: darkAccentSurface,
      infoText: darkAccentText,
      infoBorder: darkFocus,
    },
    contrast: {
      lightAccentOnSurface: roundRatio(getContrastRatio(lightAccent, lightSurface)),
      lightAccentContrastOnAccent: roundRatio(getContrastRatio(lightAccentContrast, lightAccent)),
      lightAccentTextOnSurface: roundRatio(getContrastRatio(lightAccentText, lightSurface)),
      lightAccentTextOnAccentSurface: roundRatio(getContrastRatio(lightAccentText, lightAccentSurface)),
      darkAccentOnSurface: roundRatio(getContrastRatio(darkAccent, darkSurface)),
      darkAccentContrastOnAccent: roundRatio(getContrastRatio('#ffffff', darkAccent)),
      darkAccentTextOnSurface: roundRatio(getContrastRatio(darkAccentText, darkSurface)),
      darkAccentTextOnAccentSurface: roundRatio(getContrastRatio(darkAccentText, darkAccentSurface)),
    },
  };
}
