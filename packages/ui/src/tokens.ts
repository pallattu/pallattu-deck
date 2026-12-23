import type { UiHostPaletteInput, UiTheme, UiThemeTokens } from './types.js';

export type { UiHostPaletteInput, UiTheme, UiThemeTokens } from './types.js';

export const UI_STYLE_ID = 'pallattu-ui-styles';

export const UI_TOKENS_LIGHT: Readonly<UiThemeTokens> = Object.freeze({
  bg: '#f8fafc',
  surface: '#ffffff',
  surfaceSubtle: '#f1f5f9',
  surfaceRaised: '#ffffff',
  surfaceOverlay: '#ffffff',
  border: '#cbd5e1',
  borderStrong: '#94a3b8',
  text: '#0f172a',
  textMuted: '#475569',
  accent: '#1d4ed8',
  accentSurface: '#eff6ff',
  accentText: '#1e40af',
  accentContrast: '#ffffff',
  focus: '#1d4ed8',
  successSurface: '#ecfdf5',
  successText: '#065f46',
  successBorder: '#059669',
  warningSurface: '#fffbeb',
  warningText: '#92400e',
  warningBorder: '#d97706',
  dangerSurface: '#fef2f2',
  dangerText: '#991b1b',
  dangerBorder: '#dc2626',
  infoSurface: '#eff6ff',
  infoText: '#1e40af',
  infoBorder: '#2563eb',
  radius: '8px',
  radiusSm: '6px',
  radiusLg: '12px',
  fontSans: "system-ui, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif",
  fontMono: "ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace",
  shadowSm: '0 1px 2px rgba(15, 23, 42, 0.06)',
  shadowMd: '0 4px 12px rgba(15, 23, 42, 0.08)',
  durationFast: '120ms',
  durationNormal: '200ms',
  easeStandard: 'cubic-bezier(0.2, 0, 0, 1)',
});

export const UI_TOKENS_DARK: Readonly<UiThemeTokens> = Object.freeze({
  bg: '#090d16',
  surface: '#0f172a',
  surfaceSubtle: '#1e293b',
  surfaceRaised: '#162033',
  surfaceOverlay: '#1e293b',
  border: '#334155',
  borderStrong: '#475569',
  text: '#f8fafc',
  textMuted: '#cbd5e1',
  accent: '#2563eb',
  accentSurface: '#172554',
  accentText: '#bfdbfe',
  accentContrast: '#ffffff',
  focus: '#60a5fa',
  successSurface: '#064e3b',
  successText: '#a7f3d0',
  successBorder: '#34d399',
  warningSurface: '#451a03',
  warningText: '#fde68a',
  warningBorder: '#fbbf24',
  dangerSurface: '#450a0a',
  dangerText: '#fecaca',
  dangerBorder: '#f87171',
  infoSurface: '#172554',
  infoText: '#bfdbfe',
  infoBorder: '#60a5fa',
  radius: '8px',
  radiusSm: '6px',
  radiusLg: '12px',
  fontSans: "system-ui, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif",
  fontMono: "ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace",
  shadowSm: '0 1px 2px rgba(0, 0, 0, 0.35)',
  shadowMd: '0 6px 16px rgba(0, 0, 0, 0.45)',
  durationFast: '120ms',
  durationNormal: '200ms',
  easeStandard: 'cubic-bezier(0.2, 0, 0, 1)',
});

export const UI_TOKEN_CSS_MAP: Readonly<Record<keyof UiThemeTokens, string>> = Object.freeze({
  bg: '--pd-bg',
  surface: '--pd-surface',
  surfaceSubtle: '--pd-surface-subtle',
  surfaceRaised: '--pd-surface-raised',
  surfaceOverlay: '--pd-surface-overlay',
  border: '--pd-border',
  borderStrong: '--pd-border-strong',
  text: '--pd-text',
  textMuted: '--pd-text-muted',
  accent: '--pd-accent',
  accentSurface: '--pd-accent-surface',
  accentText: '--pd-accent-text',
  accentContrast: '--pd-accent-contrast',
  focus: '--pd-focus',
  successSurface: '--pd-success-surface',
  successText: '--pd-success-text',
  successBorder: '--pd-success-border',
  warningSurface: '--pd-warning-surface',
  warningText: '--pd-warning-text',
  warningBorder: '--pd-warning-border',
  dangerSurface: '--pd-danger-surface',
  dangerText: '--pd-danger-text',
  dangerBorder: '--pd-danger-border',
  infoSurface: '--pd-info-surface',
  infoText: '--pd-info-text',
  infoBorder: '--pd-info-border',
  radius: '--pd-radius',
  radiusSm: '--pd-radius-sm',
  radiusLg: '--pd-radius-lg',
  fontSans: '--pd-font-sans',
  fontMono: '--pd-font-mono',
  shadowSm: '--pd-shadow-sm',
  shadowMd: '--pd-shadow-md',
  durationFast: '--pd-duration-fast',
  durationNormal: '--pd-duration-normal',
  easeStandard: '--pd-ease-standard',
});

const UNSAFE_CSS_RE = /[;{}<>]|url\s*\(|expression\s*\(|@import|[\r\n\u0000-\u001f\u007f]/i;
const UNSAFE_SELECTOR_RE = /[{};<>]|[\r\n\u0000-\u001f\u007f]/;

/**
 * Sanitizes a CSS property value so untrusted JSON theme overrides cannot inject rules or markup.
 */
export function sanitizeCssValue(value: unknown): string | null {
  if (typeof value !== 'string') return null;
  const trimmed = value.trim();
  if (!trimmed || trimmed.length > 256) return null;
  if (UNSAFE_CSS_RE.test(trimmed)) return null;
  return trimmed;
}

function sanitizeSelector(selector: string, fallback: string): string {
  const trimmed = selector.trim();
  if (!trimmed || trimmed.length > 160 || UNSAFE_SELECTOR_RE.test(trimmed)) {
    return fallback;
  }
  return trimmed;
}

function assignSanitized(
  target: Partial<UiThemeTokens>,
  key: keyof UiThemeTokens,
  raw: unknown,
): void {
  const clean = sanitizeCssValue(raw);
  if (clean !== null) {
    target[key] = clean;
  }
}

/**
 * Converts a host palette object into sanitized UiThemeTokens overrides.
 */
export function mapHostPaletteToTokens(
  palette: UiHostPaletteInput,
  baseTheme: UiTheme = 'light',
): Partial<UiThemeTokens> {
  if (!palette || typeof palette !== 'object') return {};
  const defaults = baseTheme === 'dark' ? UI_TOKENS_DARK : UI_TOKENS_LIGHT;
  const out: Partial<UiThemeTokens> = {};

  assignSanitized(out, 'bg', palette.canvas);
  assignSanitized(out, 'surface', palette.surface);
  assignSanitized(out, 'surfaceSubtle', palette.surfaceSubtle);
  assignSanitized(out, 'surfaceRaised', palette.surfaceRaised);
  assignSanitized(out, 'surfaceOverlay', palette.surfaceOverlay);
  assignSanitized(out, 'text', palette.text);
  assignSanitized(out, 'textMuted', palette.muted);
  assignSanitized(out, 'border', palette.border);
  assignSanitized(out, 'borderStrong', palette.inputBorder);
  assignSanitized(out, 'accent', palette.accent);
  assignSanitized(out, 'accentSurface', palette.accentSurface);
  assignSanitized(out, 'accentText', palette.accentText);
  assignSanitized(out, 'accentContrast', palette.accentContrast);
  assignSanitized(out, 'focus', palette.focus ?? palette.accent);
  assignSanitized(out, 'successSurface', palette.successSurface);
  assignSanitized(out, 'successText', palette.successText);
  assignSanitized(out, 'warningSurface', palette.warningSurface);
  assignSanitized(out, 'warningText', palette.warningText);
  assignSanitized(out, 'dangerSurface', palette.dangerSurface);
  assignSanitized(out, 'dangerText', palette.dangerText);
  assignSanitized(out, 'infoSurface', palette.infoSurface);
  assignSanitized(out, 'infoText', palette.infoText);
  assignSanitized(out, 'fontSans', palette.font);

  if (typeof palette.radius === 'number' && Number.isFinite(palette.radius) && palette.radius >= 0 && palette.radius <= 64) {
    const px = `${Math.round(palette.radius * 100) / 100}px`;
    out.radius = px;
    out.radiusSm = `${Math.max(2, Math.round(palette.radius * 0.6))}px`;
    out.radiusLg = `${Math.round(palette.radius * 1.4)}px`;
  } else if (typeof palette.radius === 'string') {
    assignSanitized(out, 'radius', palette.radius);
  }

  // Ensure focus falls back cleanly if accent was provided without focus.
  if (out.accent && !out.focus) {
    out.focus = defaults.focus;
  }

  return out;
}

function renderTokenBlock(tokens: Partial<UiThemeTokens>): string {
  const lines: string[] = [];
  for (const key of Object.keys(UI_TOKEN_CSS_MAP) as Array<keyof UiThemeTokens>) {
    const raw = tokens[key];
    const clean = sanitizeCssValue(raw);
    if (clean !== null) {
      lines.push(`  ${UI_TOKEN_CSS_MAP[key]}: ${clean};`);
    }
  }
  return lines.join('\n');
}

const UI_BASE_CSS = `
.pui-surface {
  --pui-bg: var(--pd-bg, ${UI_TOKENS_LIGHT.bg});
  --pui-surface: var(--pd-surface, ${UI_TOKENS_LIGHT.surface});
  --pui-surface-subtle: var(--pd-surface-subtle, ${UI_TOKENS_LIGHT.surfaceSubtle});
  --pui-surface-raised: var(--pd-surface-raised, ${UI_TOKENS_LIGHT.surfaceRaised});
  --pui-surface-overlay: var(--pd-surface-overlay, ${UI_TOKENS_LIGHT.surfaceOverlay});
  --pui-border: var(--pd-border, ${UI_TOKENS_LIGHT.border});
  --pui-border-strong: var(--pd-border-strong, ${UI_TOKENS_LIGHT.borderStrong});
  --pui-text: var(--pd-text, ${UI_TOKENS_LIGHT.text});
  --pui-text-muted: var(--pd-text-muted, ${UI_TOKENS_LIGHT.textMuted});
  --pui-accent: var(--pd-accent, ${UI_TOKENS_LIGHT.accent});
  --pui-accent-surface: var(--pd-accent-surface, ${UI_TOKENS_LIGHT.accentSurface});
  --pui-accent-text: var(--pd-accent-text, ${UI_TOKENS_LIGHT.accentText});
  --pui-accent-contrast: var(--pd-accent-contrast, ${UI_TOKENS_LIGHT.accentContrast});
  --pui-focus: var(--pd-focus, var(--pd-accent, ${UI_TOKENS_LIGHT.focus}));
  --pui-success-surface: var(--pd-success-surface, ${UI_TOKENS_LIGHT.successSurface});
  --pui-success-text: var(--pd-success-text, ${UI_TOKENS_LIGHT.successText});
  --pui-success-border: var(--pd-success-border, ${UI_TOKENS_LIGHT.successBorder});
  --pui-warning-surface: var(--pd-warning-surface, ${UI_TOKENS_LIGHT.warningSurface});
  --pui-warning-text: var(--pd-warning-text, ${UI_TOKENS_LIGHT.warningText});
  --pui-warning-border: var(--pd-warning-border, ${UI_TOKENS_LIGHT.warningBorder});
  --pui-danger-surface: var(--pd-danger-surface, ${UI_TOKENS_LIGHT.dangerSurface});
  --pui-danger-text: var(--pd-danger-text, ${UI_TOKENS_LIGHT.dangerText});
  --pui-danger-border: var(--pd-danger-border, ${UI_TOKENS_LIGHT.dangerBorder});
  --pui-info-surface: var(--pd-info-surface, ${UI_TOKENS_LIGHT.infoSurface});
  --pui-info-text: var(--pd-info-text, ${UI_TOKENS_LIGHT.infoText});
  --pui-info-border: var(--pd-info-border, ${UI_TOKENS_LIGHT.infoBorder});
  --pui-radius: var(--pd-radius, ${UI_TOKENS_LIGHT.radius});
  --pui-radius-sm: var(--pd-radius-sm, ${UI_TOKENS_LIGHT.radiusSm});
  --pui-radius-lg: var(--pd-radius-lg, ${UI_TOKENS_LIGHT.radiusLg});
  --pui-font-sans: var(--pd-font-sans, var(--pd-font-family, ${UI_TOKENS_LIGHT.fontSans}));
  --pui-font-mono: var(--pd-font-mono, ${UI_TOKENS_LIGHT.fontMono});
  --pui-shadow-sm: var(--pd-shadow-sm, ${UI_TOKENS_LIGHT.shadowSm});
  --pui-shadow-md: var(--pd-shadow-md, ${UI_TOKENS_LIGHT.shadowMd});
  --pui-duration-fast: var(--pd-duration-fast, ${UI_TOKENS_LIGHT.durationFast});
  --pui-duration-normal: var(--pd-duration-normal, ${UI_TOKENS_LIGHT.durationNormal});
  --pui-ease-standard: var(--pd-ease-standard, ${UI_TOKENS_LIGHT.easeStandard});
  box-sizing: border-box;
  font-family: var(--pui-font-sans);
  color: var(--pui-text);
  accent-color: var(--pui-accent);
  line-height: 1.5;
}
.pui-surface *,
.pui-surface *::before,
.pui-surface *::after {
  box-sizing: border-box;
}
[data-theme="dark"] .pui-surface:not([data-theme="light"]),
.dark .pui-surface:not([data-theme="light"]),
.pui-surface[data-theme="dark"] {
  color-scheme: dark;
  --pui-bg: var(--pd-bg, ${UI_TOKENS_DARK.bg});
  --pui-surface: var(--pd-surface, ${UI_TOKENS_DARK.surface});
  --pui-surface-subtle: var(--pd-surface-subtle, ${UI_TOKENS_DARK.surfaceSubtle});
  --pui-surface-raised: var(--pd-surface-raised, ${UI_TOKENS_DARK.surfaceRaised});
  --pui-surface-overlay: var(--pd-surface-overlay, ${UI_TOKENS_DARK.surfaceOverlay});
  --pui-border: var(--pd-border, ${UI_TOKENS_DARK.border});
  --pui-border-strong: var(--pd-border-strong, ${UI_TOKENS_DARK.borderStrong});
  --pui-text: var(--pd-text, ${UI_TOKENS_DARK.text});
  --pui-text-muted: var(--pd-text-muted, ${UI_TOKENS_DARK.textMuted});
  --pui-accent: var(--pd-accent, ${UI_TOKENS_DARK.accent});
  --pui-accent-surface: var(--pd-accent-surface, ${UI_TOKENS_DARK.accentSurface});
  --pui-accent-text: var(--pd-accent-text, ${UI_TOKENS_DARK.accentText});
  --pui-accent-contrast: var(--pd-accent-contrast, ${UI_TOKENS_DARK.accentContrast});
  --pui-focus: var(--pd-focus, var(--pd-accent, ${UI_TOKENS_DARK.focus}));
  --pui-font-sans: var(--pd-font-sans, var(--pd-font-family, ${UI_TOKENS_DARK.fontSans}));
  --pui-success-surface: var(--pd-success-surface, ${UI_TOKENS_DARK.successSurface});
  --pui-success-text: var(--pd-success-text, ${UI_TOKENS_DARK.successText});
  --pui-success-border: var(--pd-success-border, ${UI_TOKENS_DARK.successBorder});
  --pui-warning-surface: var(--pd-warning-surface, ${UI_TOKENS_DARK.warningSurface});
  --pui-warning-text: var(--pd-warning-text, ${UI_TOKENS_DARK.warningText});
  --pui-warning-border: var(--pd-warning-border, ${UI_TOKENS_DARK.warningBorder});
  --pui-danger-surface: var(--pd-danger-surface, ${UI_TOKENS_DARK.dangerSurface});
  --pui-danger-text: var(--pd-danger-text, ${UI_TOKENS_DARK.dangerText});
  --pui-danger-border: var(--pd-danger-border, ${UI_TOKENS_DARK.dangerBorder});
  --pui-info-surface: var(--pd-info-surface, ${UI_TOKENS_DARK.infoSurface});
  --pui-info-text: var(--pd-info-text, ${UI_TOKENS_DARK.infoText});
  --pui-info-border: var(--pd-info-border, ${UI_TOKENS_DARK.infoBorder});
  --pui-shadow-sm: var(--pd-shadow-sm, ${UI_TOKENS_DARK.shadowSm});
  --pui-shadow-md: var(--pd-shadow-md, ${UI_TOKENS_DARK.shadowMd});
  color: var(--pui-text);
  accent-color: var(--pui-accent);
}
:where(.pui-surface[data-theme="dark"]) {
  background: var(--pui-bg);
}
.pui-sr-only {
  position: absolute;
  width: 1px;
  height: 1px;
  padding: 0;
  margin: -1px;
  overflow: hidden;
  clip-path: inset(50%);
  white-space: nowrap;
  border: 0;
}
.pui-icon {
  display: inline-block;
  flex-shrink: 0;
  vertical-align: middle;
}
.pui-btn {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 6px;
  min-height: 36px;
  padding-block: 6px;
  padding-inline: 14px;
  border-radius: var(--pui-radius-sm);
  border: 1px solid var(--pui-border-strong);
  background: var(--pui-surface);
  color: var(--pui-text);
  font-family: var(--pui-font-sans);
  font-size: 13px;
  font-weight: 600;
  line-height: 1.25;
  text-decoration: none;
  cursor: pointer;
  transition:
    background-color var(--pui-duration-fast) var(--pui-ease-standard),
    border-color var(--pui-duration-fast) var(--pui-ease-standard);
}
.pui-btn:hover:not(:disabled):not([aria-disabled="true"]) {
  background: var(--pui-surface-subtle);
}
.pui-btn--primary {
  background: var(--pui-accent);
  border-color: var(--pui-accent);
  color: var(--pui-accent-contrast);
}
.pui-btn--primary:hover:not(:disabled):not([aria-disabled="true"]) {
  filter: brightness(0.95);
}
.pui-btn--ghost {
  background: transparent;
  border-color: transparent;
  color: var(--pui-accent-text);
}
.pui-btn--ghost:hover:not(:disabled):not([aria-disabled="true"]) {
  background: var(--pui-accent-surface);
}
.pui-btn--danger {
  background: var(--pui-danger-surface);
  border-color: var(--pui-danger-border);
  color: var(--pui-danger-text);
}
.pui-btn:disabled,
.pui-btn[aria-disabled="true"] {
  opacity: 0.55;
  cursor: not-allowed;
}
.pui-btn:focus-visible,
.pui-card-link:focus-visible,
.pui-stat-card--link:focus-visible {
  outline: 2px solid var(--pui-focus);
  outline-offset: 2px;
}
.pui-inline-form {
  display: inline-flex;
  margin: 0;
}
.pui-badge {
  --pui-tone-bg: var(--pui-surface-subtle);
  --pui-tone-fg: var(--pui-text);
  --pui-tone-border: var(--pui-border);
  display: inline-flex;
  align-items: center;
  gap: 5px;
  padding-block: 3px;
  padding-inline: 9px;
  border-radius: 999px;
  border: 1px solid var(--pui-tone-border);
  background: var(--pui-tone-bg);
  color: var(--pui-tone-fg);
  font-size: 12px;
  font-weight: 600;
  line-height: 1.3;
  white-space: nowrap;
}
.pui-badge--sm {
  padding-block: 2px;
  padding-inline: 7px;
  font-size: 11px;
}
.pui-badge--outline {
  background: var(--pui-surface);
}
.pui-badge--solid {
  background: var(--pui-tone-fg);
  border-color: var(--pui-tone-fg);
  color: var(--pui-surface);
}
.pui-badge-dot {
  width: 7px;
  height: 7px;
  border-radius: 999px;
  background: currentColor;
  flex-shrink: 0;
}
.pui-tone-neutral {
  --pui-tone-bg: var(--pui-surface-subtle);
  --pui-tone-fg: var(--pui-text);
  --pui-tone-border: var(--pui-border);
}
.pui-tone-accent {
  --pui-tone-bg: var(--pui-accent-surface);
  --pui-tone-fg: var(--pui-accent-text);
  --pui-tone-border: var(--pui-accent);
}
.pui-tone-info {
  --pui-tone-bg: var(--pui-info-surface);
  --pui-tone-fg: var(--pui-info-text);
  --pui-tone-border: var(--pui-info-border);
}
.pui-tone-success {
  --pui-tone-bg: var(--pui-success-surface);
  --pui-tone-fg: var(--pui-success-text);
  --pui-tone-border: var(--pui-success-border);
}
.pui-tone-warning {
  --pui-tone-bg: var(--pui-warning-surface);
  --pui-tone-fg: var(--pui-warning-text);
  --pui-tone-border: var(--pui-warning-border);
}
.pui-tone-danger {
  --pui-tone-bg: var(--pui-danger-surface);
  --pui-tone-fg: var(--pui-danger-text);
  --pui-tone-border: var(--pui-danger-border);
}
.pui-callout {
  --pui-tone-bg: var(--pui-surface-subtle);
  --pui-tone-fg: var(--pui-text);
  --pui-tone-border: var(--pui-border-strong);
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 12px;
  padding: 12px 14px;
  border-radius: var(--pui-radius);
  border: 1px solid var(--pui-tone-border);
  border-inline-start-width: 4px;
  background: var(--pui-tone-bg);
  color: var(--pui-tone-fg);
}
.pui-callout-main {
  display: flex;
  align-items: flex-start;
  gap: 10px;
  min-width: 0;
  flex: 1;
}
.pui-callout-icon {
  margin-top: 2px;
}
.pui-callout-content {
  min-width: 0;
  flex: 1;
}
.pui-callout-title {
  margin: 0 0 2px;
  font-size: 14px;
  font-weight: 700;
}
.pui-callout-body {
  margin: 0;
  font-size: 13px;
}
.pui-callout-action {
  flex-shrink: 0;
}
.pui-stat-strip {
  display: grid;
  grid-template-columns: repeat(var(--pui-cols, auto-fit), minmax(min(170px, 100%), 1fr));
  gap: 12px;
}
.pui-stat-card {
  display: flex;
  flex-direction: column;
  gap: 4px;
  padding: 14px 16px;
  border-radius: var(--pui-radius);
  border: 1px solid var(--pui-border);
  background: var(--pui-surface);
  color: var(--pui-text);
  text-decoration: none;
  box-shadow: var(--pui-shadow-sm);
}
.pui-stat-card--link:hover {
  border-color: var(--pui-accent);
}
.pui-stat-label {
  font-size: 12px;
  font-weight: 600;
  color: var(--pui-text-muted);
}
.pui-stat-value-row {
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  gap: 8px;
  flex-wrap: wrap;
}
.pui-stat-value {
  font-size: 24px;
  font-weight: 700;
  line-height: 1.2;
  font-variant-numeric: tabular-nums;
}
.pui-stat-delta {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  padding: 2px 7px;
  border-radius: 999px;
  background: var(--pui-tone-bg, var(--pui-surface-subtle));
  color: var(--pui-tone-fg, var(--pui-text));
  font-size: 12px;
  font-weight: 600;
}
.pui-stat-caption {
  font-size: 12px;
  color: var(--pui-text-muted);
}
.pui-empty-state {
  display: flex;
  flex-direction: column;
  align-items: center;
  text-align: center;
  gap: 10px;
  padding: 32px 20px;
  border-radius: var(--pui-radius);
  border: 1px dashed var(--pui-border-strong);
  background: var(--pui-surface);
  color: var(--pui-text);
}
.pui-empty-icon {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 44px;
  height: 44px;
  border-radius: 999px;
  background: var(--pui-surface-subtle);
  color: var(--pui-accent-text);
}
.pui-empty-title {
  margin: 0;
  font-size: 16px;
  font-weight: 700;
}
.pui-empty-desc {
  margin: 0;
  max-width: 46ch;
  font-size: 13px;
  color: var(--pui-text-muted);
}
.pui-empty-actions {
  display: flex;
  flex-wrap: wrap;
  justify-content: center;
  gap: 8px;
  margin-top: 4px;
}
.pui-card-grid {
  display: grid;
  grid-template-columns: repeat(var(--pui-cols, auto-fit), minmax(min(var(--pui-min-col, 260px), 100%), 1fr));
  gap: 14px;
}
.pui-card {
  display: flex;
  flex-direction: column;
  gap: 10px;
  padding: 16px;
  border-radius: var(--pui-radius);
  border: 1px solid var(--pui-border);
  border-top: 3px solid var(--pui-tone-border, var(--pui-border));
  background: var(--pui-surface-raised);
  color: var(--pui-text);
  box-shadow: var(--pui-shadow-sm);
}
.pui-card-header {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 10px;
}
.pui-card-title-group {
  min-width: 0;
  flex: 1;
}
.pui-card-title {
  margin: 0;
  font-size: 15px;
  font-weight: 700;
  line-height: 1.35;
}
.pui-card-link {
  color: inherit;
  text-decoration: none;
}
.pui-card-link:hover {
  color: var(--pui-accent-text);
  text-decoration: underline;
}
.pui-card-subtitle {
  margin: 2px 0 0;
  font-size: 12px;
  color: var(--pui-text-muted);
}
.pui-card-body {
  margin: 0;
  font-size: 13px;
  color: var(--pui-text);
}
.pui-card-meta {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(110px, 1fr));
  gap: 8px;
  margin: 0;
  padding-top: 8px;
  border-top: 1px solid var(--pui-border);
}
.pui-card-meta-item {
  display: flex;
  flex-direction: column;
  gap: 2px;
  min-width: 0;
}
.pui-card-meta-label {
  font-size: 11px;
  font-weight: 600;
  color: var(--pui-text-muted);
}
.pui-card-meta-value {
  margin: 0;
  font-size: 13px;
  font-weight: 600;
  color: var(--pui-tone-fg, var(--pui-text));
}
.pui-card-actions {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
  margin-top: auto;
  padding-top: 4px;
}
.pui-tabs {
  border: 1px solid var(--pui-border);
  border-radius: var(--pui-radius);
  background: var(--pui-surface);
  overflow: hidden;
  box-shadow: var(--pui-shadow-sm);
}
.pui-tablist {
  display: flex;
  align-items: stretch;
  overflow-x: auto;
  scrollbar-width: thin;
  border-bottom: 1px solid var(--pui-border);
  background: var(--pui-surface-subtle);
}
.pui-tab {
  flex: none;
  position: relative;
  display: inline-flex;
  align-items: center;
  gap: 6px;
  padding-block: 10px;
  padding-inline: 14px;
  border: 0;
  background: transparent;
  color: var(--pui-text-muted);
  font-family: var(--pui-font-sans);
  font-size: 13px;
  font-weight: 600;
  line-height: 1.3;
  cursor: pointer;
  white-space: nowrap;
  scroll-snap-align: start;
}
.pui-tab:hover:not(:disabled) {
  color: var(--pui-text);
  background: var(--pui-surface);
}
.pui-tab[aria-selected="true"] {
  color: var(--pui-accent-text);
  background: var(--pui-surface);
}
.pui-tab[aria-selected="true"]::after {
  content: "";
  position: absolute;
  inset-inline: 0;
  inset-block-end: 0;
  border-block-end: 3px solid var(--pui-accent);
}
.pui-tab:disabled {
  opacity: 0.5;
  cursor: not-allowed;
}
.pui-tab:focus-visible,
.pui-tabpanel:focus-visible,
.pui-accordion-summary:focus-visible,
.pui-step-trigger:focus-visible {
  outline: 2px solid var(--pui-focus);
  outline-offset: -2px;
}
.pui-tab-badge {
  padding-block: 1px;
  padding-inline: 6px;
  border-radius: 999px;
  background: var(--pui-accent-surface);
  color: var(--pui-accent-text);
  font-size: 11px;
  font-weight: 700;
}
.pui-tabpanels {
  display: grid;
}
.pui-tabpanel {
  grid-area: 1 / 1;
}
.pui-tabpanel-body {
  padding: 16px;
  background: var(--pui-surface);
  color: var(--pui-text);
  font-size: 13px;
}
.pui-accordion {
  display: flex;
  flex-direction: column;
  gap: 8px;
}
.pui-accordion-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  flex-wrap: wrap;
}
.pui-accordion-heading {
  margin: 0;
  font-size: 15px;
  font-weight: 700;
  color: var(--pui-text);
}
.pui-accordion-item {
  border: 1px solid var(--pui-border);
  border-radius: var(--pui-radius-sm);
  background: var(--pui-surface);
  color: var(--pui-text);
  overflow: hidden;
}
.pui-accordion-summary {
  list-style: none;
  display: flex;
  align-items: center;
  gap: 8px;
  padding-block: 11px;
  padding-inline: 14px;
  font-size: 14px;
  font-weight: 600;
  color: var(--pui-text);
  background: var(--pui-surface);
}
.pui-accordion-summary::-webkit-details-marker {
  display: none;
}
.pui-accordion-summary:where(:not([aria-disabled="true"])) {
  cursor: pointer;
}
.pui-accordion-summary:where(:not([aria-disabled="true"])):hover {
  background: var(--pui-surface-subtle);
}
.pui-accordion-summary[aria-disabled="true"] {
  opacity: 0.55;
  cursor: not-allowed;
}
.pui-accordion-chevron {
  flex-shrink: 0;
  transform: rotate(-90deg);
}
[dir="rtl"] .pui-accordion-chevron,
.pui-accordion[dir="rtl"] .pui-accordion-chevron {
  transform: rotate(90deg);
}
.pui-accordion-item[open] > .pui-accordion-summary .pui-accordion-chevron {
  transform: rotate(0deg);
}
.pui-accordion-body {
  padding-block: 0 12px;
  padding-inline: 14px;
  padding-inline-start: 38px;
  font-size: 13px;
  color: var(--pui-text-muted);
}
.pui-accordion-item::details-content {
  interpolate-size: allow-keywords;
  overflow: clip;
  contain: layout;
}
.pui-accordion-item:not([open])::details-content {
  block-size: 0;
}
.pui-stepper {
  padding: 12px 14px;
  border: 1px solid var(--pui-border);
  border-radius: var(--pui-radius);
  background: var(--pui-surface);
  color: var(--pui-text);
}
.pui-stepper-list {
  list-style: none;
  margin: 0;
  padding: 0;
  display: flex;
  flex-wrap: wrap;
  gap: 12px;
}
.pui-stepper--vertical .pui-stepper-list {
  flex-direction: column;
  gap: 10px;
}
.pui-step {
  flex: 1 1 150px;
  min-width: 0;
  display: flex;
  align-items: flex-start;
  gap: 8px;
  position: relative;
}
.pui-stepper--vertical .pui-step {
  flex: none;
}
.pui-step-trigger {
  display: inline-flex;
  align-items: flex-start;
  gap: 10px;
  width: 100%;
  padding: 4px;
  border: 0;
  border-radius: var(--pui-radius-sm);
  background: transparent;
  color: inherit;
  font-family: inherit;
  text-align: start;
  text-decoration: none;
}
button.pui-step-trigger,
a.pui-step-trigger {
  cursor: pointer;
}
button.pui-step-trigger:hover:not(:disabled),
a.pui-step-trigger:hover {
  background: var(--pui-surface-subtle);
}
button.pui-step-trigger:disabled {
  opacity: 0.6;
  cursor: not-allowed;
}
.pui-step-marker {
  width: 26px;
  height: 26px;
  border-radius: 999px;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  flex-shrink: 0;
  font-size: 12px;
  font-weight: 700;
  border: 1.5px solid var(--pui-border-strong);
  background: var(--pui-surface-subtle);
  color: var(--pui-text-muted);
}
.pui-step[data-step-status="completed"] .pui-step-marker {
  background: var(--pui-success-surface);
  border-color: var(--pui-success-border);
  color: var(--pui-success-text);
}
.pui-step[data-step-status="current"] .pui-step-marker {
  background: var(--pui-accent);
  border-color: var(--pui-accent);
  color: var(--pui-accent-contrast);
}
.pui-step[data-step-status="error"] .pui-step-marker {
  background: var(--pui-danger-surface);
  border-color: var(--pui-danger-border);
  color: var(--pui-danger-text);
}
.pui-step-text {
  display: flex;
  flex-direction: column;
  gap: 2px;
  min-width: 0;
}
.pui-step-label {
  font-size: 13px;
  font-weight: 600;
  color: var(--pui-text);
}
.pui-step[data-step-status="current"] .pui-step-label {
  color: var(--pui-accent-text);
  font-weight: 700;
}
.pui-step[data-step-status="error"] .pui-step-label {
  color: var(--pui-danger-text);
}
.pui-step-desc {
  font-size: 12px;
  color: var(--pui-text-muted);
}
dialog.pui-dialog {
  border: 1px solid var(--pui-border);
  border-radius: var(--pui-radius-lg);
  background: var(--pui-surface-overlay);
  color: var(--pui-text);
  box-shadow: var(--pui-shadow-md);
  padding: 0;
  width: min(520px, calc(100vw - 32px));
  max-width: calc(100vw - 32px);
  max-height: calc(100dvh - 32px);
  margin: auto;
}
dialog.pui-dialog[open] {
  display: flex;
  flex-direction: column;
}
dialog.pui-dialog:modal {
  overscroll-behavior: contain;
}
dialog.pui-dialog::backdrop {
  background: rgba(15, 23, 42, 0.56);
  overflow: hidden;
  overscroll-behavior: contain;
}
dialog.pui-dialog--drawer-end,
dialog.pui-dialog--drawer-start {
  width: min(420px, calc(100vw - 24px));
  max-width: calc(100vw - 24px);
  height: 100dvh;
  max-height: 100dvh;
  border-radius: 0;
}
dialog.pui-dialog--drawer-end {
  margin-block: 0;
  margin-inline: auto 0;
  border-inline-start: 1px solid var(--pui-border);
  border-inline-end: 0;
}
dialog.pui-dialog--drawer-start {
  margin-block: 0;
  margin-inline: 0 auto;
  border-inline-end: 1px solid var(--pui-border);
  border-inline-start: 0;
}
.pui-dialog-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  padding: 14px 16px;
  border-bottom: 1px solid var(--pui-border);
}
.pui-dialog-title {
  margin: 0;
  font-size: 16px;
  font-weight: 700;
  color: var(--pui-text);
}
.pui-dialog-close {
  min-height: 32px;
  min-width: 32px;
  padding: 4px;
}
.pui-dialog-body {
  padding: 16px;
  overflow-y: auto;
  flex: 1;
  font-size: 14px;
  color: var(--pui-text);
}
.pui-dialog-body p {
  margin: 0;
}
.pui-dialog-footer {
  display: flex;
  flex-wrap: wrap;
  justify-content: flex-end;
  gap: 8px;
  padding: 12px 16px;
  border-top: 1px solid var(--pui-border);
  background: var(--pui-surface-subtle);
}
.pui-menu-wrap {
  display: inline-flex;
  position: relative;
}
.pui-menu-popover {
  border: 1px solid var(--pui-border);
  border-radius: var(--pui-radius);
  background: var(--pui-surface-overlay);
  color: var(--pui-text);
  box-shadow: var(--pui-shadow-md);
  padding: 4px;
  min-width: 200px;
  max-width: min(320px, calc(100vw - 16px));
}
@supports (position-area: block-end) {
  .pui-menu-popover {
    inset: auto;
    margin: 4px 0 0;
    position-area: block-end span-inline-end;
    position-try-fallbacks: flip-block, flip-inline, flip-block flip-inline;
  }
}
@supports not (position-area: block-end) {
  .pui-menu-popover {
    position: fixed;
    inset: auto;
    margin: 0;
  }
}
@supports not selector(:popover-open) {
  .pui-menu-popover:not(.\:popover-open) {
    display: none;
  }
}
.pui-menu-popover[hidden] {
  display: none;
}
.pui-menu-list {
  display: flex;
  flex-direction: column;
  gap: 2px;
  --menu-icon-size: 1.1rem;
}
.pui-menu-item {
  display: flex;
  align-items: center;
  gap: 8px;
  width: 100%;
  min-height: 32px;
  padding-block: 6px;
  padding-inline: 10px;
  border: 0;
  border-radius: var(--pui-radius-sm);
  background: transparent;
  color: var(--pui-text);
  font-family: var(--pui-font-sans);
  font-size: 13px;
  font-weight: 500;
  text-align: start;
  text-decoration: none;
  cursor: pointer;
}
.pui-menu-item:hover:not(:disabled),
.pui-menu-item:focus-visible {
  background: var(--pui-surface-subtle);
  outline: 2px solid var(--pui-focus);
  outline-offset: -2px;
}
.pui-menu-item:disabled,
.pui-menu-item[aria-disabled="true"] {
  opacity: 0.5;
  cursor: not-allowed;
}
.pui-menu-item--danger {
  color: var(--pui-danger-text);
}
.pui-menu-item[role="menuitemcheckbox"]::before,
.pui-menu-item[role="menuitemradio"]::before {
  content: "";
  flex: none;
  inline-size: var(--menu-icon-size);
  text-align: center;
  font-weight: 700;
}
.pui-menu-item[aria-checked="true"]::before {
  content: "✓" / "";
  color: var(--pui-accent-text);
}
.pui-menu-shortcut {
  margin-inline-start: auto;
  font-size: 11px;
  color: var(--pui-text-muted);
}
.pui-menu-sep {
  border: 0;
  border-top: 1px solid var(--pui-border);
  margin: 4px 0;
  width: 100%;
}
.pui-toast-region {
  position: fixed;
  z-index: 9999;
  border: 0;
  background: transparent;
  padding: 0;
  margin: 0;
  overflow: visible;
  display: flex;
  flex-direction: column;
  gap: 8px;
  width: min(380px, calc(100vw - 24px));
  max-width: calc(100vw - 24px);
  pointer-events: none;
}
.pui-toast-region--top-end {
  inset-block-start: 16px;
  inset-inline-end: 16px;
  inset-block-end: auto;
  inset-inline-start: auto;
}
.pui-toast-region--bottom-end {
  inset-block-end: 16px;
  inset-inline-end: 16px;
  inset-block-start: auto;
  inset-inline-start: auto;
}
.pui-toast-region--bottom-center {
  inset-block-end: 16px;
  inset-inline-start: 50%;
  inset-block-start: auto;
  inset-inline-end: auto;
  transform: translateX(-50%);
}
.pui-toast-region:not(:has(.pui-toast)) {
  display: none;
}
.pui-toast {
  pointer-events: auto;
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 10px;
  padding: 12px 14px;
  border-radius: var(--pui-radius);
  border: 1px solid var(--pui-tone-border, var(--pui-border));
  border-inline-start-width: 4px;
  background: var(--pui-surface-overlay);
  color: var(--pui-text);
  box-shadow: var(--pui-shadow-md);
}
.pui-toast-main {
  display: flex;
  align-items: flex-start;
  gap: 10px;
  min-width: 0;
  flex: 1;
}
.pui-toast-icon {
  margin-top: 2px;
  color: var(--pui-tone-fg, var(--pui-text));
}
.pui-toast-content {
  min-width: 0;
  flex: 1;
}
.pui-toast-title {
  margin: 0 0 2px;
  font-size: 13px;
  font-weight: 700;
  color: var(--pui-text);
}
.pui-toast-msg {
  margin: 0;
  font-size: 13px;
  color: var(--pui-text-muted);
  overflow-wrap: anywhere;
}
.pui-toast-actions {
  display: flex;
  align-items: center;
  gap: 6px;
  margin-top: 8px;
  flex-wrap: wrap;
}
.pui-toast-close {
  min-height: 28px;
  min-width: 28px;
  padding: 3px;
  flex-shrink: 0;
}
.pui-kanban {
  display: flex;
  flex-direction: column;
  gap: 10px;
}
.pui-kanban--dragging,
.pui-kanban--dragging * {
  cursor: grabbing !important;
}
.pui-kanban-board {
  display: flex;
  align-items: flex-start;
  gap: 12px;
  overflow-x: auto;
  padding: 4px 2px 10px;
  scrollbar-width: thin;
}
.pui-kanban-col {
  flex: 1 0 260px;
  min-width: 240px;
  max-width: 340px;
  display: flex;
  flex-direction: column;
  gap: 8px;
  padding: 10px;
  border-radius: var(--pui-radius);
  border: 1px solid var(--pui-border);
  border-top: 3px solid var(--pui-tone-border, var(--pui-border-strong));
  background: var(--pui-surface-subtle);
  color: var(--pui-text);
}
.pui-kanban-col--collapsed {
  flex: 0 0 auto;
  min-width: 170px;
}
.pui-kanban-col--over {
  border-color: var(--pui-accent);
  background: var(--pui-accent-surface);
}
.pui-kanban-col-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
}
.pui-kanban-col-title-wrap {
  display: flex;
  align-items: center;
  gap: 6px;
  min-width: 0;
}
.pui-kanban-col-title {
  margin: 0;
  font-size: 13px;
  font-weight: 700;
  color: var(--pui-text);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.pui-kanban-col-count {
  display: inline-flex;
  align-items: center;
  padding: 1px 7px;
  border-radius: 999px;
  border: 1px solid var(--pui-border);
  background: var(--pui-surface);
  color: var(--pui-text);
  font-size: 11px;
  font-weight: 700;
  white-space: nowrap;
}
.pui-kanban-col--wip-exceeded .pui-kanban-col-count {
  background: var(--pui-danger-surface);
  border-color: var(--pui-danger-border);
  color: var(--pui-danger-text);
}
.pui-kanban-col-toggle {
  min-height: 26px;
  min-width: 26px;
  padding: 2px 6px;
  font-size: 11px;
}
.pui-kanban-list {
  display: flex;
  flex-direction: column;
  gap: 8px;
  min-height: 56px;
  position: relative;
}
.pui-kanban-list[hidden] {
  display: none;
}
.pui-kanban-empty-col {
  padding: 14px 10px;
  border-radius: var(--pui-radius-sm);
  border: 1px dashed var(--pui-border-strong);
  color: var(--pui-text-muted);
  font-size: 12px;
  text-align: center;
}
.pui-kanban-card {
  display: flex;
  flex-direction: column;
  gap: 6px;
  padding: 10px 12px;
  border-radius: var(--pui-radius-sm);
  border: 1px solid var(--pui-border);
  border-inline-start: 3px solid var(--pui-tone-border, var(--pui-border-strong));
  background: var(--pui-surface);
  color: var(--pui-text);
  box-shadow: var(--pui-shadow-sm);
  scroll-margin: 12px;
}
.pui-kanban-card--grabbed {
  outline: 2px solid var(--pui-focus);
  outline-offset: 1px;
  box-shadow: var(--pui-shadow-md);
}
.pui-kanban-card--dragging {
  position: relative;
  z-index: 20;
  opacity: 0.94;
  box-shadow: var(--pui-shadow-md);
  pointer-events: none;
}
.pui-kanban-card-top {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 6px;
}
.pui-kanban-card-title {
  margin: 0;
  font-size: 13px;
  font-weight: 700;
  line-height: 1.35;
  color: var(--pui-text);
}
.pui-kanban-card-link {
  color: inherit;
  text-decoration: none;
}
.pui-kanban-card-link:hover {
  color: var(--pui-accent-text);
  text-decoration: underline;
}
.pui-kanban-card-subtitle,
.pui-kanban-card-desc {
  margin: 0;
  font-size: 12px;
  color: var(--pui-text-muted);
}
.pui-kanban-handle {
  flex-shrink: 0;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 26px;
  height: 26px;
  padding: 0;
  border: 1px solid transparent;
  border-radius: var(--pui-radius-sm);
  background: transparent;
  color: var(--pui-text-muted);
  cursor: grab;
  touch-action: none;
  -webkit-user-select: none;
  user-select: none;
}
.pui-kanban-handle:hover,
.pui-kanban-handle:focus-visible {
  background: var(--pui-surface-subtle);
  border-color: var(--pui-border);
  color: var(--pui-text);
}
.pui-kanban-handle[aria-pressed="true"] {
  background: var(--pui-accent-surface);
  border-color: var(--pui-accent);
  color: var(--pui-accent-text);
}
.pui-kanban-handle:focus-visible,
.pui-kanban-move-btn:focus-visible,
.pui-kanban-card-link:focus-visible {
  outline: 2px solid var(--pui-focus);
  outline-offset: 2px;
}
.pui-kanban-tags {
  display: flex;
  flex-wrap: wrap;
  gap: 4px;
}
.pui-kanban-tag {
  padding: 1px 6px;
  border-radius: 999px;
  background: var(--pui-surface-subtle);
  border: 1px solid var(--pui-border);
  color: var(--pui-text-muted);
  font-size: 11px;
  font-weight: 600;
}
.pui-kanban-card-footer {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 6px;
  flex-wrap: wrap;
  margin-top: 2px;
  padding-top: 6px;
  border-top: 1px solid var(--pui-border);
}
.pui-kanban-assignee {
  font-size: 11px;
  font-weight: 600;
  color: var(--pui-text-muted);
}
.pui-kanban-card-actions {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  margin-inline-start: auto;
}
.pui-kanban-move-btn {
  min-height: 26px;
  padding-block: 2px;
  padding-inline: 7px;
  font-size: 11px;
}
.pui-kanban-hint {
  font-size: 11px;
  color: var(--pui-text-muted);
  display: none;
}
.pui-kanban-card:has(.pui-kanban-handle:focus-visible) .pui-kanban-hint,
.pui-kanban-card--grabbed .pui-kanban-hint {
  display: block;
}
@media (prefers-reduced-motion: no-preference) {
  .pui-accordion-chevron {
    transition: transform var(--pui-duration-normal) var(--pui-ease-standard);
  }
  .pui-accordion-item::details-content {
    transition:
      block-size var(--pui-duration-normal) var(--pui-ease-standard),
      content-visibility var(--pui-duration-normal) var(--pui-ease-standard),
      display var(--pui-duration-normal) var(--pui-ease-standard);
    transition-behavior: allow-discrete;
  }
  .pui-menu-popover {
    opacity: 0;
    transition:
      opacity var(--pui-duration-fast) var(--pui-ease-standard),
      display var(--pui-duration-fast) var(--pui-ease-standard),
      overlay var(--pui-duration-fast) var(--pui-ease-standard);
    transition-behavior: allow-discrete;
  }
  .pui-menu-popover:is(:popover-open, .\:popover-open) {
    opacity: 1;
    @starting-style {
      opacity: 0;
    }
  }
}
@media (prefers-reduced-motion: reduce) {
  .pui-surface {
    --pui-duration-fast: 0ms;
    --pui-duration-normal: 0ms;
  }
  .pui-surface,
  .pui-surface *,
  .pui-surface *::before,
  .pui-surface *::after {
    transition-duration: 0.01ms !important;
    animation-duration: 0.01ms !important;
  }
}

/* Calendar & Agenda */
.pui-calendar {
  display: flex;
  flex-direction: column;
  container-type: inline-size;
  container-name: pui-cal;
  gap: 12px;
  font-family: var(--pui-font-sans);
  color: var(--pui-text);
  background: var(--pui-surface);
  border: 1px solid var(--pui-border);
  border-radius: var(--pui-radius);
  padding: 14px;
}
.pui-cal-toolbar {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
}
.pui-cal-nav {
  display: inline-flex;
  align-items: center;
  gap: 6px;
}
.pui-cal-title {
  margin: 0;
  font-size: 16px;
  font-weight: 700;
  color: var(--pui-text);
  min-width: 140px;
}
.pui-cal-views {
  display: inline-flex;
  flex-wrap: wrap;
  gap: 4px;
  padding: 3px;
  border-radius: var(--pui-radius-sm);
  border: 1px solid var(--pui-border);
  background: var(--pui-surface-subtle);
}
.pui-cal-view-btn {
  appearance: none;
  border: 1px solid transparent;
  background: transparent;
  color: var(--pui-text);
  font: inherit;
  font-size: 12px;
  font-weight: 600;
  padding: 5px 10px;
  min-height: 28px;
  border-radius: calc(var(--pui-radius-sm) - 2px);
  cursor: pointer;
}
.pui-cal-view-btn:hover {
  color: var(--pui-text);
  background: var(--pui-surface);
}
.pui-cal-view-btn[aria-pressed="true"] {
  background: var(--pui-accent-surface);
  border-color: var(--pui-accent);
  color: var(--pui-accent-text);
}
.pui-cal-grid {
  display: grid;
  grid-template-columns: repeat(7, minmax(0, 1fr));
  border-top: 1px solid var(--pui-border);
  border-inline-start: 1px solid var(--pui-border);
  border-radius: var(--pui-radius-sm);
  overflow: hidden;
}
.pui-cal-weekdays,
.pui-cal-row {
  display: contents;
}
.pui-cal-weekday {
  padding: 7px 6px;
  font-size: 11px;
  font-weight: 700;
  text-transform: uppercase;
  letter-spacing: 0.03em;
  color: var(--pui-text);
  background: var(--pui-surface-subtle);
  border-inline-end: 1px solid var(--pui-border);
  border-bottom: 1px solid var(--pui-border);
  text-align: center;
}
.pui-cal-cell {
  min-height: 92px;
  padding: 6px;
  display: flex;
  flex-direction: column;
  gap: 4px;
  background: var(--pui-surface);
  border-inline-end: 1px solid var(--pui-border);
  border-bottom: 1px solid var(--pui-border);
  min-width: 0;
}
.pui-cal-cell--outside {
  background: var(--pui-surface-subtle);
}
.pui-cal-cell--selected {
  background: var(--pui-accent-surface);
  box-shadow: inset 0 0 0 2px var(--pui-accent);
}
.pui-cal-cell-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 4px;
}
.pui-cal-day-btn {
  appearance: none;
  border: 1px solid transparent;
  background: transparent;
  color: var(--pui-text);
  font: inherit;
  font-size: 12px;
  font-weight: 700;
  font-variant-numeric: tabular-nums;
  min-width: 26px;
  min-height: 26px;
  padding: 2px 6px;
  border-radius: 999px;
  cursor: pointer;
  display: inline-flex;
  align-items: center;
  justify-content: center;
}
.pui-cal-cell--outside .pui-cal-day-btn {
  color: var(--pui-text);
  font-weight: 500;
}
.pui-cal-cell--today .pui-cal-day-btn {
  background: var(--pui-accent);
  color: var(--pui-accent-contrast);
}
.pui-cal-day-btn:hover {
  border-color: var(--pui-border-strong);
}
.pui-cal-cell-count {
  font-size: 10px;
  font-weight: 600;
  color: var(--pui-text-muted);
}
.pui-cal-cell-events {
  display: flex;
  flex-direction: column;
  gap: 3px;
  min-width: 0;
}
.pui-cal-event {
  appearance: none;
  display: flex;
  align-items: center;
  gap: 4px;
  width: 100%;
  text-align: start;
  padding: 3px 6px;
  border-radius: calc(var(--pui-radius-sm) - 2px);
  border: 1px solid var(--pui-tone-border, var(--pui-border));
  border-inline-start-width: 3px;
  background: var(--pui-tone-surface, var(--pui-surface-subtle));
  color: var(--pui-tone-text, var(--pui-text));
  font: inherit;
  font-size: 11px;
  font-weight: 600;
  line-height: 1.3;
  cursor: pointer;
  text-decoration: none;
  overflow: hidden;
}
.pui-cal-event:hover {
  filter: brightness(0.97);
}
.pui-cal-event-title {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  min-width: 0;
}
.pui-cal-event-time {
  flex: 0 0 auto;
  font-variant-numeric: tabular-nums;
}
.pui-cal-more {
  font-size: 11px;
  font-weight: 600;
  color: var(--pui-text-muted);
  padding-inline: 4px;
}
.pui-cal-week {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(145px, 1fr));
  gap: 8px;
}
.pui-cal-week-col {
  display: flex;
  flex-direction: column;
  gap: 8px;
  padding: 10px;
  border: 1px solid var(--pui-border);
  border-radius: var(--pui-radius-sm);
  background: var(--pui-surface-subtle);
  min-width: 0;
}
.pui-cal-week-col--today {
  border-color: var(--pui-accent);
  background: var(--pui-accent-surface);
}
.pui-cal-week-col-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 6px;
}
.pui-cal-agenda,
.pui-cal-day-view {
  display: flex;
  flex-direction: column;
  gap: 10px;
}
.pui-cal-agenda-group {
  display: flex;
  flex-direction: column;
  gap: 6px;
  padding: 10px 12px;
  border: 1px solid var(--pui-border);
  border-radius: var(--pui-radius-sm);
  background: var(--pui-surface-subtle);
}
.pui-cal-agenda-date {
  margin: 0;
  font-size: 13px;
  font-weight: 700;
  color: var(--pui-text);
}
.pui-cal-agenda-list {
  display: flex;
  flex-direction: column;
  gap: 6px;
}
.pui-cal-agenda-card {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  padding: 8px 10px;
  border: 1px solid var(--pui-border);
  border-inline-start: 3px solid var(--pui-tone-border, var(--pui-border-strong));
  border-radius: calc(var(--pui-radius-sm) - 2px);
  background: var(--pui-surface);
  color: var(--pui-text);
}
.pui-cal-agenda-main {
  display: flex;
  flex-direction: column;
  gap: 2px;
  min-width: 0;
  flex: 1 1 200px;
}
.pui-cal-agenda-meta {
  font-size: 12px;
  color: var(--pui-text-muted);
}
.pui-cal-reschedule-btns {
  display: inline-flex;
  align-items: center;
  gap: 4px;
}
.pui-cal-empty {
  padding: 16px;
  border: 1px dashed var(--pui-border-strong);
  border-radius: var(--pui-radius-sm);
  text-align: center;
  color: var(--pui-text-muted);
  font-size: 13px;
}
@media (max-width: 640px) {
  .pui-cal-cell {
    min-height: 68px;
    padding: 4px;
  }
  .pui-cal-event-time {
    display: none;
  }
}
@container pui-cal (max-width: 640px) {
  .pui-cal-cell {
    min-height: 68px;
    padding: 4px;
  }
  .pui-cal-event-time {
    display: none;
  }
}

/* Timeline Feed */
.pui-timeline {
  display: flex;
  flex-direction: column;
  gap: 12px;
  font-family: var(--pui-font-sans);
  color: var(--pui-text);
}
.pui-timeline-filters {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
}
.pui-timeline-filter {
  appearance: none;
  border: 1px solid var(--pui-border);
  background: var(--pui-surface);
  color: var(--pui-text);
  font: inherit;
  font-size: 12px;
  font-weight: 600;
  padding: 5px 11px;
  min-height: 30px;
  border-radius: 999px;
  cursor: pointer;
}
.pui-timeline-filter:hover {
  background: var(--pui-surface-subtle);
  border-color: var(--pui-border-strong);
}
.pui-timeline-filter[aria-pressed="true"] {
  background: var(--pui-accent-surface);
  border-color: var(--pui-accent);
  color: var(--pui-accent-text);
}
.pui-timeline-group {
  display: flex;
  flex-direction: column;
  gap: 8px;
}
.pui-timeline-group-heading {
  margin: 0;
  font-size: 12px;
  font-weight: 700;
  text-transform: uppercase;
  letter-spacing: 0.04em;
  color: var(--pui-text);
}
.pui-timeline-list {
  list-style: none;
  margin: 0;
  padding: 0;
  display: flex;
  flex-direction: column;
  gap: 10px;
  position: relative;
}
.pui-timeline-item {
  display: flex;
  align-items: flex-start;
  gap: 10px;
  position: relative;
}
.pui-timeline-marker {
  flex: 0 0 auto;
  width: 28px;
  height: 28px;
  margin-top: 4px;
  border-radius: 999px;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  border: 1px solid var(--pui-tone-border, var(--pui-border-strong));
  background: var(--pui-tone-surface, var(--pui-surface-subtle));
  color: var(--pui-tone-text, var(--pui-text));
}
.pui-timeline-card {
  flex: 1 1 auto;
  min-width: 0;
  display: flex;
  flex-direction: column;
  gap: 6px;
  padding: 10px 12px;
  border-radius: var(--pui-radius-sm);
  border: 1px solid var(--pui-border);
  border-inline-start: 3px solid var(--pui-tone-border, var(--pui-border-strong));
  background: var(--pui-surface);
  color: var(--pui-text);
  box-shadow: var(--pui-shadow-sm);
}
.pui-timeline-card-head {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 6px;
}
.pui-timeline-title {
  margin: 0;
  font-size: 13px;
  font-weight: 700;
  color: var(--pui-text);
}
.pui-timeline-title-btn {
  appearance: none;
  border: 0;
  padding: 0;
  background: transparent;
  color: var(--pui-text);
  font: inherit;
  font-size: 13px;
  font-weight: 700;
  text-align: start;
  cursor: pointer;
  text-decoration: none;
}
.pui-timeline-title-btn:hover {
  text-decoration: underline;
  color: var(--pui-accent-text);
}
.pui-timeline-time {
  font-size: 12px;
  font-weight: 600;
  color: var(--pui-text);
  font-variant-numeric: tabular-nums;
}
.pui-timeline-desc {
  margin: 0;
  font-size: 13px;
  line-height: 1.45;
  color: var(--pui-text);
}
.pui-timeline-meta {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
  align-items: center;
}
.pui-timeline-kv {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  padding: 2px 7px;
  border-radius: 4px;
  border: 1px solid var(--pui-border);
  background: var(--pui-surface-subtle);
  color: var(--pui-text);
  font-size: 11px;
}

/* Command Palette */
.pui-command-dialog {
  width: min(600px, calc(100vw - 24px));
  max-height: min(76vh, 520px);
  margin: 10vh auto auto;
  padding: 0;
  border: 1px solid var(--pui-border-strong);
  border-radius: var(--pui-radius-lg);
  background: var(--pui-surface-overlay);
  color: var(--pui-text);
  box-shadow: var(--pui-shadow-md);
  flex-direction: column;
  overflow: hidden;
}
.pui-command-dialog[open] {
  display: flex;
}
.pui-command-dialog::backdrop {
  background: rgba(15, 23, 42, 0.56);
  backdrop-filter: blur(2px);
}
.pui-command-search {
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 12px 14px;
  border-bottom: 1px solid var(--pui-border);
  background: var(--pui-surface);
}
.pui-command-input {
  flex: 1 1 auto;
  min-width: 0;
  border: 0;
  background: transparent;
  color: var(--pui-text);
  font: inherit;
  font-size: 14px;
  padding: 4px 2px;
}
.pui-command-input::placeholder {
  color: var(--pui-text-muted);
}
.pui-command-list {
  flex: 1 1 auto;
  overflow-y: auto;
  padding: 8px;
  display: flex;
  flex-direction: column;
  gap: 4px;
}
.pui-command-group-label {
  padding: 6px 8px 2px;
  font-size: 11px;
  font-weight: 700;
  text-transform: uppercase;
  letter-spacing: 0.04em;
  color: var(--pui-text);
}
.pui-command-option {
  appearance: none;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  width: 100%;
  text-align: start;
  padding: 8px 10px;
  border-radius: var(--pui-radius-sm);
  border: 1px solid transparent;
  background: transparent;
  color: var(--pui-text);
  font: inherit;
  font-size: 13px;
  cursor: pointer;
  text-decoration: none;
}
.pui-command-option:hover:not(:disabled),
.pui-command-option[aria-selected="true"] {
  background: var(--pui-accent-surface);
  border-color: var(--pui-accent);
  color: var(--pui-accent-text);
}
.pui-command-option:disabled,
.pui-command-option[aria-disabled="true"] {
  opacity: 0.55;
  cursor: not-allowed;
}
.pui-command-option-main {
  display: flex;
  flex-direction: column;
  gap: 2px;
  min-width: 0;
}
.pui-command-option-label {
  font-weight: 600;
}
.pui-command-option-sub {
  font-size: 12px;
}
.pui-command-kbd {
  flex: 0 0 auto;
  padding: 2px 6px;
  border-radius: 4px;
  border: 1px solid var(--pui-border-strong);
  background: var(--pui-surface-subtle);
  color: var(--pui-text);
  font-family: var(--pui-font-mono);
  font-size: 11px;
  font-weight: 600;
}
.pui-command-empty {
  padding: 20px 12px;
  text-align: center;
  color: var(--pui-text);
  font-size: 13px;
}

/* Resizable Split-Pane */
.pui-split {
  display: grid;
  border: 1px solid var(--pui-border);
  border-radius: var(--pui-radius);
  background: var(--pui-surface);
  color: var(--pui-text);
  overflow: hidden;
  min-height: 200px;
}
.pui-split--horizontal {
  grid-template-columns: minmax(0, var(--pui-split-ratio, 50%)) 10px minmax(0, 1fr);
}
.pui-split--vertical {
  grid-template-rows: minmax(0, var(--pui-split-ratio, 50%)) 10px minmax(0, 1fr);
}
.pui-split-pane {
  display: flex;
  flex-direction: column;
  min-width: 0;
  min-height: 0;
  background: var(--pui-surface);
  color: var(--pui-text);
  overflow: auto;
}
.pui-split-pane-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  padding: 8px 12px;
  background: var(--pui-surface-subtle);
  border-bottom: 1px solid var(--pui-border);
  font-size: 12px;
  font-weight: 700;
  color: var(--pui-text);
}
.pui-split-pane-body {
  padding: 12px;
  font-size: 13px;
  line-height: 1.5;
  color: var(--pui-text);
}
.pui-split-handle {
  display: flex;
  align-items: center;
  justify-content: center;
  background: var(--pui-surface-subtle);
  border-inline: 1px solid var(--pui-border);
  color: var(--pui-text);
  touch-action: none;
  user-select: none;
  cursor: col-resize;
}
.pui-split--vertical > .pui-split-handle {
  border-inline: 0;
  border-block: 1px solid var(--pui-border);
  cursor: row-resize;
}
.pui-split-handle:hover,
.pui-split-handle:focus-visible {
  background: var(--pui-accent-surface);
  border-color: var(--pui-accent);
  color: var(--pui-accent-text);
  outline: 2px solid var(--pui-focus);
  outline-offset: -2px;
}
@media (max-width: 640px) {
  .pui-split--horizontal {
    grid-template-columns: minmax(0, 1fr);
    grid-template-rows: auto 10px auto;
  }
  .pui-split--horizontal > .pui-split-handle {
    border-inline: 0;
    border-block: 1px solid var(--pui-border);
    cursor: row-resize;
  }
}

/* Date & Date-Range Picker */
.pui-dp {
  position: relative;
  display: inline-flex;
  flex-direction: column;
  gap: 6px;
  font-family: var(--pui-font-sans);
  color: var(--pui-text);
  max-width: 100%;
}
.pui-dp-label {
  font-size: 12px;
  font-weight: 700;
  color: var(--pui-text);
}
.pui-dp-control {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  flex-wrap: wrap;
}
.pui-dp-trigger {
  min-width: 220px;
  justify-content: space-between;
}
.pui-dp-popover {
  margin-top: 4px;
  padding: 12px;
  border-radius: var(--pui-radius);
  border: 1px solid var(--pui-border-strong);
  background: var(--pui-surface);
  color: var(--pui-text);
  box-shadow: var(--pui-shadow-md);
  display: flex;
  flex-direction: column;
  gap: 10px;
  min-width: 290px;
  max-width: 340px;
  z-index: 30;
}
.pui-dp-popover[hidden] {
  display: none;
}
.pui-dp-presets {
  display: flex;
  flex-wrap: wrap;
  gap: 5px;
}
.pui-dp-preset {
  appearance: none;
  border: 1px solid var(--pui-border);
  background: var(--pui-surface-subtle);
  color: var(--pui-text);
  font: inherit;
  font-size: 11px;
  font-weight: 600;
  padding: 4px 8px;
  border-radius: 999px;
  cursor: pointer;
}
.pui-dp-preset:hover,
.pui-dp-preset[aria-pressed="true"] {
  background: var(--pui-accent-surface);
  border-color: var(--pui-accent);
  color: var(--pui-accent-text);
}
.pui-dp-nav {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
}
.pui-dp-month-title {
  font-size: 13px;
  font-weight: 700;
  color: var(--pui-text);
}
.pui-dp-grid {
  display: grid;
  grid-template-columns: repeat(7, minmax(0, 1fr));
  gap: 2px;
}
.pui-dp-row {
  display: contents;
}
.pui-dp-weekday {
  padding: 4px 2px;
  text-align: center;
  font-size: 11px;
  font-weight: 700;
  color: var(--pui-text);
}
.pui-dp-day {
  appearance: none;
  border: 1px solid transparent;
  background: transparent;
  color: var(--pui-text);
  font: inherit;
  font-size: 12px;
  font-weight: 600;
  min-height: 30px;
  border-radius: var(--pui-radius-sm);
  cursor: pointer;
}
.pui-dp-day--outside {
  font-weight: 400;
  background: var(--pui-surface-subtle);
}
.pui-dp-day--today {
  border-color: var(--pui-border-strong);
}
.pui-dp-day--in-range {
  background: var(--pui-accent-surface);
  color: var(--pui-accent-text);
}
.pui-dp-day--selected {
  background: var(--pui-accent);
  border-color: var(--pui-accent);
  color: var(--pui-accent-contrast);
}
.pui-dp-day:disabled {
  opacity: 0.45;
  cursor: not-allowed;
}

/* Virtualized Combobox & Multi-Select */
.pui-cb {
  display: flex;
  flex-direction: column;
  gap: 6px;
  font-family: var(--pui-font-sans);
  color: var(--pui-text);
  max-width: 100%;
}
.pui-cb-label {
  font-size: 12px;
  font-weight: 700;
  color: var(--pui-text);
}
.pui-cb-box {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 6px;
  padding: 6px 8px;
  border-radius: var(--pui-radius-sm);
  border: 1px solid var(--pui-border-strong);
  background: var(--pui-surface);
}
.pui-cb-chips {
  display: contents;
}
.pui-cb-chip {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  padding: 2px 7px;
  border-radius: 999px;
  border: 1px solid var(--pui-accent);
  background: var(--pui-accent-surface);
  color: var(--pui-accent-text);
  font-size: 12px;
  font-weight: 600;
}
.pui-cb-chip-remove {
  appearance: none;
  border: 0;
  background: transparent;
  color: inherit;
  font: inherit;
  font-weight: 700;
  cursor: pointer;
  padding: 0 2px;
  line-height: 1;
}
.pui-cb-input {
  flex: 1 1 140px;
  min-width: 100px;
  border: 0;
  background: transparent;
  color: var(--pui-text);
  font: inherit;
  font-size: 13px;
  padding: 3px 2px;
}
.pui-cb-input::placeholder {
  color: var(--pui-text-muted);
}
.pui-cb-listbox {
  border: 1px solid var(--pui-border-strong);
  border-radius: var(--pui-radius-sm);
  background: var(--pui-surface);
  box-shadow: var(--pui-shadow-md);
  overflow-y: auto;
  position: relative;
}
.pui-cb-listbox[hidden] {
  display: none;
}
.pui-cb-option {
  appearance: none;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  width: 100%;
  box-sizing: border-box;
  border: 0;
  border-bottom: 1px solid var(--pui-border);
  background: var(--pui-surface);
  color: var(--pui-text);
  font: inherit;
  font-size: 13px;
  text-align: start;
  padding: 0 10px;
  cursor: pointer;
}
.pui-cb-option--active,
.pui-cb-option:hover:not(:disabled) {
  background: var(--pui-surface-subtle);
}
.pui-cb-option[aria-selected="true"] {
  background: var(--pui-accent-surface);
  color: var(--pui-accent-text);
  font-weight: 700;
}
.pui-cb-option:disabled {
  opacity: 0.5;
  cursor: not-allowed;
}
.pui-cb-status {
  font-size: 11px;
  font-weight: 600;
  color: var(--pui-text);
}

/* Accessible Virtualized Tree Explorer */
.pui-tree {
  border: 1px solid var(--pui-border);
  border-radius: var(--pui-radius);
  background: var(--pui-surface);
  color: var(--pui-text);
  font-family: var(--pui-font-sans);
  overflow: hidden;
}
.pui-tree-viewport {
  overflow-y: auto;
  position: relative;
  padding: 4px 0;
}
.pui-tree-spacer {
  width: 100%;
  pointer-events: none;
}
.pui-tree-item {
  display: flex;
  align-items: center;
  gap: 6px;
  padding-inline-end: 10px;
  box-sizing: border-box;
  font-size: 13px;
  color: var(--pui-text);
  cursor: pointer;
  user-select: none;
}
.pui-tree-item:hover {
  background: var(--pui-surface-subtle);
}
.pui-tree-item[aria-selected="true"] {
  background: var(--pui-accent-surface);
  color: var(--pui-accent-text);
  font-weight: 700;
}
.pui-tree-toggle {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 20px;
  height: 20px;
  flex: 0 0 auto;
  font-size: 11px;
  color: var(--pui-text);
}
.pui-tree-label {
  flex: 1 1 auto;
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

/* --- New Primitives: Skeleton, Progress, Avatar, Switch, Description List, Code Snippet --- */
.pui-skeleton {
  display: flex;
  flex-direction: column;
  gap: 8px;
}
.pui-skeleton-line {
  height: 12px;
  border-radius: 6px;
  background: linear-gradient(90deg, var(--pui-surface-subtle) 25%, var(--pui-border) 50%, var(--pui-surface-subtle) 75%);
  background-size: 200% 100%;
  animation: pui-shimmer 1.5s infinite linear;
}
.pui-skeleton-line--title { height: 16px; width: 42%; }
.pui-skeleton-line--short { width: 65%; }
.pui-skeleton-card {
  border: 1px solid var(--pui-border);
  border-radius: var(--pui-radius);
  padding: 14px;
  display: flex;
  flex-direction: column;
  gap: 10px;
}
.pui-skeleton-chart {
  display: flex;
  align-items: flex-end;
  gap: 8px;
  height: 96px;
  padding: 12px;
  border: 1px solid var(--pui-border);
  border-radius: var(--pui-radius);
}
.pui-skeleton-bar {
  flex: 1 1 0;
  border-radius: 4px 4px 0 0;
  background: var(--pui-surface-subtle);
}
.pui-skeleton-table {
  display: flex;
  flex-direction: column;
  gap: 8px;
}
.pui-skeleton-row {
  display: grid;
  grid-template-columns: repeat(var(--pui-skel-cols, 4), minmax(0, 1fr));
  gap: 10px;
  padding: 8px 0;
  border-bottom: 1px solid var(--pui-surface-subtle);
}
@keyframes pui-shimmer {
  0% { background-position: 200% 0; }
  100% { background-position: -200% 0; }
}
@media (prefers-reduced-motion: reduce) {
  .pui-skeleton-line,
  .pui-progress-fill--indeterminate {
    animation: none !important;
  }
}

.pui-progress {
  display: flex;
  flex-direction: column;
  gap: 6px;
}
.pui-progress-header {
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: 8px;
  font-size: 0.875rem;
}
.pui-progress-label { font-weight: 600; color: var(--pui-text); }
.pui-progress-val { color: var(--pui-text-muted); font-variant-numeric: tabular-nums; }
.pui-progress-track {
  position: relative;
  height: 8px;
  width: 100%;
  border-radius: 999px;
  background: var(--pui-surface-subtle);
  border: 1px solid var(--pui-border);
  overflow: hidden;
}
.pui-progress-fill {
  height: 100%;
  border-radius: 999px;
  background: var(--pui-tone-accent, var(--pui-accent));
  transition: width 160ms ease;
}
.pui-progress-fill--indeterminate {
  width: 40%;
  animation: pui-progress-slide 1.2s infinite ease-in-out;
}
@keyframes pui-progress-slide {
  0% { transform: translateX(-100%); }
  100% { transform: translateX(300%); }
}
.pui-progress--circular {
  flex-direction: row;
  align-items: center;
  gap: 10px;
}
.pui-progress-ring {
  transform: rotate(-90deg);
}
.pui-progress-ring-bg { stroke: var(--pui-border); }
.pui-progress-ring-fg { stroke: var(--pui-tone-accent, var(--pui-accent)); transition: stroke-dashoffset 160ms ease; }

.pui-avatar {
  position: relative;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  border-radius: 999px;
  font-weight: 700;
  background: var(--pui-tone-bg, var(--pui-accent-surface));
  color: var(--pui-tone-fg, var(--pui-accent-text));
  border: 1px solid var(--pui-tone-border, var(--pui-border));
  overflow: visible;
  flex-shrink: 0;
  user-select: none;
}
.pui-avatar--sm { width: 28px; height: 28px; font-size: 0.75rem; }
.pui-avatar--md { width: 36px; height: 36px; font-size: 0.875rem; }
.pui-avatar--lg { width: 48px; height: 48px; font-size: 1rem; }
.pui-avatar-img {
  width: 100%;
  height: 100%;
  object-fit: cover;
  border-radius: 999px;
}
.pui-avatar-status {
  position: absolute;
  inset-block-end: -1px;
  inset-inline-end: -1px;
  width: 10px;
  height: 10px;
  border-radius: 999px;
  border: 2px solid var(--pui-surface);
  background: var(--pui-text-muted);
}
.pui-avatar-status--online { background: var(--pui-success-border); }
.pui-avatar-status--away { background: var(--pui-warning-border); }
.pui-avatar-status--busy { background: var(--pui-danger-border); }
.pui-avatar-group {
  display: inline-flex;
  align-items: center;
}
.pui-avatar-group > .pui-avatar + .pui-avatar,
.pui-avatar-group > .pui-avatar + .pui-avatar-overflow {
  margin-inline-start: -8px;
}
.pui-avatar-overflow {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  border-radius: 999px;
  padding: 0 6px;
  font-size: 0.75rem;
  font-weight: 700;
  background: var(--pui-surface-subtle);
  color: var(--pui-text);
  border: 2px solid var(--pui-surface);
  min-width: 28px;
  height: 28px;
}

.pui-switch {
  display: inline-flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 12px;
  padding: 4px 0;
  cursor: pointer;
}
.pui-switch--disabled { opacity: 0.6; cursor: not-allowed; }
.pui-switch-copy { display: flex; flex-direction: column; gap: 2px; }
.pui-switch-label { font-size: 0.92rem; font-weight: 600; color: var(--pui-text); }
.pui-switch-desc { font-size: 0.8rem; color: var(--pui-text-muted); }
.pui-switch-input {
  position: relative;
  appearance: none;
  -webkit-appearance: none;
  inline-size: 40px;
  block-size: 22px;
  flex-shrink: 0;
  margin: 2px 0 0;
  border-radius: 999px;
  border: 1px solid var(--pui-border-strong);
  background: var(--pui-surface-subtle);
  accent-color: var(--pui-accent);
  cursor: pointer;
  transition: background-color 140ms ease, border-color 140ms ease;
}
.pui-switch-input::after {
  content: '';
  position: absolute;
  inset-block-start: 2px;
  inset-inline-start: 2px;
  inline-size: 16px;
  block-size: 16px;
  border-radius: 999px;
  background: var(--pui-surface);
  box-shadow: 0 1px 2px rgba(15, 23, 42, 0.25);
  transition: transform 140ms ease;
}
.pui-switch-input:checked {
  background: var(--pui-accent);
  border-color: var(--pui-accent);
}
.pui-switch-input:checked::after {
  transform: translateX(18px);
}
[dir="rtl"] .pui-switch-input:checked::after,
.pui-switch-input:dir(rtl):checked::after {
  transform: translateX(-18px);
}
.pui-switch-input:focus-visible {
  outline: 2px solid var(--pui-focus);
  outline-offset: 2px;
}

.pui-dl {
  display: grid;
  grid-template-columns: repeat(var(--pui-dl-cols, 2), minmax(0, 1fr));
  gap: 8px 16px;
  margin: 0;
  padding: 12px;
  border: 1px solid var(--pui-border);
  border-radius: var(--pui-radius);
  background: var(--pui-surface);
}
.pui-dl--compact { padding: 8px 10px; gap: 6px 12px; }
.pui-dl-item {
  display: flex;
  flex-direction: column;
  gap: 2px;
  padding: 6px 8px;
  border-radius: var(--pui-radius-sm);
}
.pui-dl--striped .pui-dl-item:nth-child(odd) {
  background: var(--pui-surface-subtle);
}
.pui-dl-term { font-size: 0.78rem; font-weight: 600; color: var(--pui-text-muted); }
.pui-dl-desc { margin: 0; font-size: 0.92rem; font-weight: 500; color: var(--pui-text); }
.pui-dl-desc--mono { font-family: var(--pui-font-mono); font-size: 0.85rem; }

.pui-snippet {
  display: flex;
  flex-direction: column;
  border: 1px solid var(--pui-border);
  border-radius: var(--pui-radius-sm);
  background: var(--pui-surface-subtle);
  overflow: hidden;
}
.pui-snippet--inline {
  display: inline-flex;
  flex-direction: row;
  align-items: center;
  gap: 6px;
  padding: 2px 6px 2px 10px;
}
.pui-snippet-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  padding: 6px 10px;
  border-bottom: 1px solid var(--pui-border);
  background: var(--pui-surface);
}
.pui-snippet-label { font-size: 0.78rem; font-weight: 600; color: var(--pui-text-muted); }
.pui-snippet-pre {
  margin: 0;
  padding: 10px 12px;
  font-family: var(--pui-font-mono);
  font-size: 0.84rem;
  color: var(--pui-text);
  overflow-x: auto;
}
.pui-snippet-code { font-family: var(--pui-font-mono); font-size: 0.84rem; color: var(--pui-text); }

/* --- Popover & Tooltip --- */
.pui-popover-wrap,
.pui-tooltip-wrap {
  position: relative;
  display: inline-block;
}
.pui-popover-panel,
.pui-tooltip-bubble {
  border: 1px solid var(--pui-border);
  border-radius: var(--pui-radius-sm);
  background: var(--pui-surface-overlay);
  color: var(--pui-text);
  box-shadow: var(--pui-shadow-md);
  padding: 12px 14px;
  max-width: min(320px, 90vw);
  font-family: var(--pui-font-sans);
  font-size: 0.88rem;
  z-index: 60;
}
.pui-tooltip-bubble {
  padding: 7px 10px;
  font-size: 0.8125rem;
  max-width: min(260px, 85vw);
}
.pui-popover-title {
  margin: 0 0 4px;
  font-size: 0.92rem;
  font-weight: 700;
  color: var(--pui-text);
}
.pui-popover-body {
  margin: 0;
  color: var(--pui-text-muted);
  line-height: 1.45;
}
[popover].pui-popover-panel:not(:popover-open):not(.pui-popover-open),
[popover].pui-tooltip-bubble:not(:popover-open):not(.pui-popover-open) {
  display: none;
}
@supports (position-area: block-end) {
  [popover].pui-popover-panel[data-placement="bottom"],
  [popover].pui-tooltip-bubble[data-placement="bottom"] {
    inset: auto;
    margin: 6px 0 0;
    position-area: block-end span-inline-end;
    position-try-fallbacks: flip-block, flip-inline, flip-block flip-inline;
  }
  [popover].pui-popover-panel[data-placement="top"],
  [popover].pui-tooltip-bubble[data-placement="top"] {
    inset: auto;
    margin: 0 0 6px;
    position-area: block-start span-inline-end;
    position-try-fallbacks: flip-block, flip-inline, flip-block flip-inline;
  }
}

/* --- Segmented Control & Filter Chips --- */
.pui-segmented {
  display: inline-flex;
  align-items: center;
  gap: 2px;
  padding: 3px;
  border-radius: var(--pui-radius-sm);
  background: var(--pui-surface-subtle);
  border: 1px solid var(--pui-border);
}
.pui-segmented--full { display: flex; width: 100%; }
.pui-segmented--full .pui-seg-btn { flex: 1 1 0; justify-content: center; }
.pui-seg-btn {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  border: 1px solid transparent;
  border-radius: 6px;
  padding: 6px 12px;
  background: transparent;
  color: var(--pui-text-muted);
  font: inherit;
  font-size: 0.875rem;
  font-weight: 600;
  cursor: pointer;
}
.pui-segmented--sm .pui-seg-btn { padding: 4px 9px; font-size: 0.8rem; }
.pui-seg-btn[aria-checked="true"],
.pui-seg-btn[aria-pressed="true"] {
  background: var(--pui-surface);
  color: var(--pui-text);
  border-color: var(--pui-border);
  box-shadow: var(--pui-shadow-sm);
}
.pui-seg-btn:focus-visible { outline: 2px solid var(--pui-focus); outline-offset: 2px; }
.pui-seg-btn:disabled { opacity: 0.5; cursor: not-allowed; }
.pui-seg-badge {
  font-size: 0.72rem;
  padding: 1px 6px;
  border-radius: 999px;
  background: var(--pui-accent-surface);
  color: var(--pui-accent-text);
}

.pui-chips {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px;
}
.pui-chip {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  border-radius: 999px;
  border: 1px solid var(--pui-border);
  background: var(--pui-surface);
  color: var(--pui-text);
  padding: 2px 6px 2px 10px;
}
.pui-chip[data-selected="true"] {
  background: var(--pui-accent-surface);
  border-color: var(--pui-accent);
  color: var(--pui-accent-text);
}
.pui-chip-btn,
.pui-chip-remove {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  border: 0;
  background: transparent;
  color: inherit;
  font: inherit;
  font-size: 0.84rem;
  font-weight: 500;
  padding: 3px 4px;
  border-radius: 999px;
  cursor: pointer;
}
.pui-chip-remove { min-width: 24px; min-height: 24px; justify-content: center; }
.pui-chip-btn:focus-visible,
.pui-chip-remove:focus-visible { outline: 2px solid var(--pui-focus); outline-offset: 1px; }

/* --- Breadcrumbs & Pagination --- */
.pui-breadcrumbs-list {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 6px;
  list-style: none;
  margin: 0;
  padding: 0;
  font-size: 0.875rem;
}
.pui-breadcrumbs-item {
  display: inline-flex;
  align-items: center;
  gap: 6px;
}
.pui-breadcrumbs-link {
  color: var(--pui-accent-text);
  text-decoration: none;
  font-weight: 500;
}
.pui-breadcrumbs-link:hover { text-decoration: underline; }
.pui-breadcrumbs-link:focus-visible,
.pui-breadcrumbs-expand:focus-visible {
  outline: 2px solid var(--pui-focus);
  outline-offset: 2px;
  border-radius: 4px;
}
.pui-breadcrumbs-expand {
  border: 1px solid var(--pui-border);
  border-radius: 4px;
  background: var(--pui-surface-subtle);
  color: var(--pui-text);
  font: inherit;
  padding: 1px 6px;
  cursor: pointer;
}
.pui-breadcrumbs-current {
  font-weight: 600;
  color: var(--pui-text);
}
.pui-breadcrumbs-sep { color: var(--pui-text-muted); }

.pui-pagination {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  font-variant-numeric: tabular-nums;
}
.pui-pagination-list {
  display: flex;
  align-items: center;
  gap: 4px;
  list-style: none;
  margin: 0;
  padding: 0;
}
.pui-page-btn {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  min-width: 34px;
  min-height: 34px;
  padding: 0 9px;
  border-radius: var(--pui-radius-sm);
  border: 1px solid var(--pui-border);
  background: var(--pui-surface);
  color: var(--pui-text);
  font: inherit;
  font-size: 0.875rem;
  font-weight: 500;
  text-decoration: none;
  cursor: pointer;
}
.pui-page-btn[aria-current="page"] {
  background: var(--pui-accent-surface);
  border-color: var(--pui-accent);
  color: var(--pui-accent-text);
  font-weight: 700;
}
.pui-page-btn:disabled { opacity: 0.45; cursor: not-allowed; }
.pui-page-btn:focus-visible { outline: 2px solid var(--pui-focus); outline-offset: 2px; }
.pui-pagination-ellipsis { padding: 0 6px; color: var(--pui-text-muted); }
.pui-pagination-size {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  font-size: 0.84rem;
  color: var(--pui-text-muted);
}

/* --- Slider (Single & Dual-Thumb Range) --- */
.pui-slider {
  display: flex;
  flex-direction: column;
  gap: 8px;
}
.pui-slider-header {
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: 8px;
}
.pui-slider-label { font-size: 0.875rem; font-weight: 600; color: var(--pui-text); }
.pui-slider-value { font-size: 0.84rem; font-variant-numeric: tabular-nums; color: var(--pui-text-muted); }
.pui-slider-control {
  --pui-slider-track-color: var(--pui-border);
  --pui-slider-fill-color: var(--pui-accent);
  --pui-slider-thumb-color: var(--pui-accent);
  --pui-slider-direction: to right;
  --pui-slider-track-size: 6px;
  --pui-slider-thumb-size: 18px;
  position: relative;
  display: flex;
  align-items: center;
  min-height: 36px;
}
.pui-slider-control:dir(rtl),
[dir="rtl"] .pui-slider-control {
  --pui-slider-direction: to left;
}
.pui-slider-input {
  --control-value: 50;
  --attr-min: 0;
  --attr-max: 100;
  --slider-progress: calc((var(--control-value) - var(--attr-min)) / max(0.0001, (var(--attr-max) - var(--attr-min))) * 100%);
  appearance: none;
  -webkit-appearance: none;
  inline-size: 100%;
  block-size: 36px;
  margin: 0;
  padding: 0;
  border: 0;
  background: transparent;
  cursor: pointer;
}
.pui-slider-input:focus-visible { outline: 2px solid var(--pui-focus); outline-offset: 2px; border-radius: 6px; }
.pui-slider-input::-webkit-slider-runnable-track {
  block-size: var(--pui-slider-track-size);
  border-radius: 999px;
  background: linear-gradient(
    var(--pui-slider-direction),
    var(--pui-slider-fill-color) var(--slider-progress),
    var(--pui-slider-track-color) var(--slider-progress)
  );
}
.pui-slider-input::-webkit-slider-thumb {
  -webkit-appearance: none;
  appearance: none;
  inline-size: var(--pui-slider-thumb-size);
  block-size: var(--pui-slider-thumb-size);
  margin-block-start: calc((var(--pui-slider-track-size) - var(--pui-slider-thumb-size)) / 2);
  border-radius: 50%;
  border: 2px solid var(--pui-surface);
  background: var(--pui-slider-thumb-color);
  box-shadow: 0 1px 3px rgba(15, 23, 42, 0.3);
}
.pui-slider-input::-moz-range-track {
  block-size: var(--pui-slider-track-size);
  border: 0;
  border-radius: 999px;
  background: var(--pui-slider-track-color);
}
.pui-slider-input::-moz-range-progress {
  block-size: var(--pui-slider-track-size);
  border-radius: 999px;
  background: var(--pui-slider-fill-color);
}
.pui-slider-input::-moz-range-thumb {
  inline-size: var(--pui-slider-thumb-size);
  block-size: var(--pui-slider-thumb-size);
  border-radius: 50%;
  border: 2px solid var(--pui-surface);
  background: var(--pui-slider-thumb-color);
}
.pui-slider-control--range .pui-slider-range-bar {
  position: absolute;
  inset-inline-start: 0;
  inset-inline-end: 0;
  height: var(--pui-slider-track-size);
  border-radius: 999px;
  background: linear-gradient(
    var(--pui-slider-direction),
    var(--pui-slider-track-color) var(--pui-range-start, 0%),
    var(--pui-slider-fill-color) var(--pui-range-start, 0%),
    var(--pui-slider-fill-color) var(--pui-range-end, 100%),
    var(--pui-slider-track-color) var(--pui-range-end, 100%)
  );
  pointer-events: none;
}
.pui-slider-input--dual {
  position: absolute;
  inset-inline: 0;
  pointer-events: none;
}
.pui-slider-input--dual::-webkit-slider-runnable-track { background: transparent; }
.pui-slider-input--dual::-moz-range-track { background: transparent; }
.pui-slider-input--dual::-moz-range-progress { background: transparent; }
.pui-slider-input--dual::-webkit-slider-thumb { pointer-events: auto; position: relative; z-index: 2; }
.pui-slider-input--dual::-moz-range-thumb { pointer-events: auto; position: relative; z-index: 2; }
.pui-slider-ticks {
  display: flex;
  justify-content: space-between;
  font-size: 0.75rem;
  color: var(--pui-text-muted);
}

/* --- File Upload --- */
.pui-upload {
  display: flex;
  flex-direction: column;
  gap: 10px;
}
.pui-upload-dropzone {
  position: relative;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 6px;
  padding: 20px 16px;
  border: 2px dashed var(--pui-border-strong);
  border-radius: var(--pui-radius);
  background: var(--pui-surface-subtle);
  text-align: center;
  cursor: pointer;
}
.pui-upload-dropzone[data-dragover="true"] {
  border-color: var(--pui-accent);
  background: var(--pui-accent-surface);
}
.pui-upload-dropzone:focus-within {
  outline: 2px solid var(--pui-focus);
  outline-offset: 2px;
}
.pui-upload-title { font-weight: 600; color: var(--pui-text); }
.pui-upload-desc { font-size: 0.82rem; color: var(--pui-text-muted); }
.pui-upload-list {
  list-style: none;
  margin: 0;
  padding: 0;
  display: flex;
  flex-direction: column;
  gap: 8px;
}
.pui-upload-item {
  display: flex;
  flex-direction: column;
  gap: 6px;
  padding: 10px 12px;
  border: 1px solid var(--pui-border);
  border-radius: var(--pui-radius-sm);
  background: var(--pui-surface);
}
.pui-upload-item-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
}
.pui-upload-item-meta { display: flex; align-items: center; gap: 8px; min-width: 0; }
.pui-upload-item-name { font-weight: 600; font-size: 0.875rem; color: var(--pui-text); }
.pui-upload-item-size { font-size: 0.78rem; color: var(--pui-text-muted); }
.pui-upload-item-actions { display: inline-flex; align-items: center; gap: 6px; }
.pui-upload-error { font-size: 0.8rem; color: var(--pui-danger-text); }

/* --- App Shell & Collapsible Sidebar --- */
.pui-shell {
  position: relative;
  display: grid;
  grid-template-rows: auto 1fr;
  container-type: inline-size;
  container-name: pui-shell;
  min-height: var(--pui-shell-min-h, 420px);
  border: 1px solid var(--pui-border);
  border-radius: var(--pui-radius);
  background: var(--pui-bg);
  overflow: hidden;
}
.pui-shell-skip {
  position: absolute;
  inset-inline-start: -9999px;
  inset-block-start: 8px;
  padding: 8px 12px;
  border-radius: 6px;
  border: 2px solid var(--pui-accent);
  background: var(--pui-accent-surface);
  color: var(--pui-accent-text);
  font-weight: 600;
  z-index: 80;
}
.pui-shell-skip:focus { inset-inline-start: 8px; }
.pui-shell-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  padding: 10px 14px;
  background: var(--pui-surface);
  border-bottom: 1px solid var(--pui-border);
}
.pui-shell-brand-row { display: flex; align-items: center; gap: 10px; }
.pui-shell-brand { font-weight: 700; color: var(--pui-text); text-decoration: none; }
.pui-shell-subtitle { font-size: 0.82rem; color: var(--pui-text-muted); }
.pui-shell-body {
  display: grid;
  grid-template-columns: var(--pui-shell-sidebar-w, 240px) minmax(0, 1fr);
}
.pui-shell--collapsed .pui-shell-body {
  grid-template-columns: 64px minmax(0, 1fr);
}
.pui-shell-sidebar {
  display: flex;
  flex-direction: column;
  gap: 12px;
  padding: 12px 10px;
  background: var(--pui-surface);
  border-inline-end: 1px solid var(--pui-border);
  overflow-y: auto;
}
.pui-shell-group-btn {
  display: flex;
  align-items: center;
  justify-content: space-between;
  width: 100%;
  border: 0;
  background: transparent;
  padding: 4px 6px;
  font: inherit;
  font-size: 0.75rem;
  font-weight: 700;
  letter-spacing: 0.03em;
  text-transform: uppercase;
  color: var(--pui-text-muted);
  cursor: pointer;
}
.pui-shell--collapsed .pui-shell-group-label,
.pui-shell--collapsed .pui-shell-nav-text,
.pui-shell--collapsed .pui-shell-nav-badge { display: none; }
.pui-shell-nav-list { list-style: none; margin: 4px 0 0; padding: 0; display: flex; flex-direction: column; gap: 2px; }
.pui-shell-nav-link {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  width: 100%;
  border: 1px solid transparent;
  border-radius: var(--pui-radius-sm);
  padding: 7px 9px;
  background: transparent;
  color: var(--pui-text);
  font: inherit;
  font-size: 0.875rem;
  font-weight: 500;
  text-decoration: none;
  text-align: start;
  cursor: pointer;
}
.pui-shell-nav-link[aria-current="page"] {
  background: var(--pui-accent-surface);
  color: var(--pui-accent-text);
  border-color: var(--pui-border);
  font-weight: 600;
}
.pui-shell-nav-link:focus-visible,
.pui-shell-group-btn:focus-visible { outline: 2px solid var(--pui-focus); outline-offset: 1px; }
.pui-shell-main { padding: 16px; min-width: 0; overflow: auto; }
.pui-shell-mobile-btn { display: none; }
.pui-shell-backdrop {
  position: absolute;
  inset: 0;
  background: rgba(15, 23, 42, 0.45);
  z-index: 40;
}
@media (max-width: 720px) {
  .pui-shell-body,
  .pui-shell--collapsed .pui-shell-body { grid-template-columns: minmax(0, 1fr); }
  .pui-shell-mobile-btn { display: inline-flex; }
  .pui-shell-desktop-btn { display: none; }
  .pui-shell-sidebar {
    display: none;
    position: absolute;
    inset-block: 0;
    inset-inline-start: 0;
    width: min(260px, 85%);
    z-index: 50;
    box-shadow: var(--pui-shadow-md);
  }
  .pui-shell--mobile-open .pui-shell-sidebar { display: flex; }
}
@container pui-shell (max-width: 720px) {
  .pui-shell-body,
  .pui-shell--collapsed .pui-shell-body { grid-template-columns: minmax(0, 1fr); }
  .pui-shell-mobile-btn { display: inline-flex; }
  .pui-shell-desktop-btn { display: none; }
  .pui-shell-sidebar {
    display: none;
    position: absolute;
    inset-block: 0;
    inset-inline-start: 0;
    width: min(260px, 85%);
    z-index: 50;
    box-shadow: var(--pui-shadow-md);
  }
  .pui-shell--mobile-open .pui-shell-sidebar { display: flex; }
}

/* --- Kbd, Divider & Banner Primitives --- */
.pui-kbd-group {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  vertical-align: middle;
}
.pui-kbd {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  min-inline-size: 22px;
  padding: 2px 6px;
  border-radius: 5px;
  border: 1px solid var(--pui-border-strong);
  border-bottom-width: 2px;
  background: var(--pui-surface-subtle);
  color: var(--pui-text);
  font-family: var(--pui-font-mono);
  font-size: 0.78rem;
  font-weight: 600;
  line-height: 1.25;
}
.pui-kbd-group--sm .pui-kbd {
  min-inline-size: 18px;
  padding: 1px 5px;
  font-size: 0.72rem;
}
.pui-kbd-sep {
  font-size: 0.75rem;
  color: var(--pui-text-muted);
}

.pui-divider {
  display: flex;
  align-items: center;
  gap: 10px;
  width: 100%;
  margin: 8px 0;
  color: var(--pui-text-muted);
  font-size: 0.8rem;
  font-weight: 600;
}
.pui-divider::before,
.pui-divider::after {
  content: '';
  flex: 1 1 0;
  border-top: 1px solid var(--pui-border);
}
.pui-divider:empty::after { display: none; }
.pui-divider--start::before { flex: 0 0 16px; }
.pui-divider--end::after { flex: 0 0 16px; }
.pui-divider--vertical {
  display: inline-block;
  width: 1px;
  min-height: 1.25em;
  align-self: stretch;
  margin: 0 4px;
  background: var(--pui-border);
}
.pui-divider--vertical::before,
.pui-divider--vertical::after { display: none; }
.pui-divider-label {
  white-space: nowrap;
  color: var(--pui-text-muted);
}

.pui-banner {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 10px;
  padding: 10px 14px;
  border: 1px solid var(--pui-tone-border, var(--pui-border));
  border-radius: var(--pui-radius-sm);
  background: var(--pui-tone-bg, var(--pui-surface-subtle));
  color: var(--pui-tone-fg, var(--pui-text));
}
.pui-banner--sticky {
  position: sticky;
  top: 0;
  z-index: 30;
}
.pui-banner-icon { display: inline-flex; flex-shrink: 0; }
.pui-banner-body {
  flex: 1 1 200px;
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
  align-items: baseline;
  font-size: 0.88rem;
}
.pui-banner-title { font-weight: 700; }
.pui-banner-actions { display: inline-flex; align-items: center; gap: 6px; }
.pui-banner-dismiss { min-width: 28px; min-height: 28px; padding: 4px; }

/* --- Carousel --- */
.pui-carousel {
  display: flex;
  flex-direction: column;
  gap: 10px;
}
.pui-carousel-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
}
.pui-carousel-controls {
  display: inline-flex;
  align-items: center;
  gap: 6px;
}
.pui-carousel-track {
  display: flex;
  gap: 12px;
  overflow-x: auto;
  scroll-snap-type: x mandatory;
  overscroll-behavior-x: contain;
  touch-action: manipulation;
  padding-bottom: 4px;
  border-radius: var(--pui-radius);
}
.pui-carousel-track:focus-visible {
  outline: 2px solid var(--pui-focus);
  outline-offset: 2px;
}
@media (prefers-reduced-motion: no-preference) {
  .pui-carousel-track { scroll-behavior: smooth; }
}
.pui-carousel-slide {
  flex: 0 0 100%;
  scroll-snap-align: center;
  padding: 16px;
  border: 1px solid var(--pui-border);
  border-radius: var(--pui-radius);
  background: var(--pui-surface);
  display: flex;
  flex-direction: column;
  gap: 8px;
}
.pui-carousel-slide-top {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
}
.pui-carousel-slide-title { margin: 0; font-size: 1rem; font-weight: 700; color: var(--pui-text); }
.pui-carousel-slide-sub { margin: 0; font-size: 0.84rem; color: var(--pui-text-muted); }
.pui-carousel-slide-body { margin: 0; font-size: 0.9rem; color: var(--pui-text); }
.pui-carousel-markers {
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 6px;
}
.pui-carousel-marker {
  min-width: 24px;
  min-height: 24px;
  padding: 6px;
  border: 1px solid transparent;
  border-radius: 999px;
  background: transparent;
  cursor: pointer;
  display: inline-flex;
  align-items: center;
  justify-content: center;
}
.pui-carousel-marker::before {
  content: '';
  width: 10px;
  height: 10px;
  border-radius: 999px;
  border: 1.5px solid var(--pui-border-strong);
  background: var(--pui-surface-subtle);
  transition: width 140ms ease, background-color 140ms ease;
}
.pui-carousel-marker[aria-current="true"]::before {
  width: 20px;
  background: var(--pui-accent);
  border-color: var(--pui-accent);
}
.pui-carousel-marker:focus-visible { outline: 2px solid var(--pui-focus); outline-offset: 2px; }

/* --- Toolbar --- */
.pui-toolbar {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 6px;
  padding: 6px 8px;
  border: 1px solid var(--pui-border);
  border-radius: var(--pui-radius-sm);
  background: var(--pui-surface);
}
.pui-toolbar[aria-orientation="vertical"] {
  flex-direction: column;
  align-items: stretch;
  width: fit-content;
}
.pui-toolbar-group {
  display: inline-flex;
  align-items: center;
  gap: 4px;
}
.pui-toolbar[aria-orientation="vertical"] .pui-toolbar-group {
  flex-direction: column;
}
.pui-toolbar-sep {
  display: inline-block;
  width: 1px;
  min-height: 20px;
  background: var(--pui-border);
  border: 0 solid var(--pui-border);
  margin: 0 2px;
}
.pui-toolbar[aria-orientation="vertical"] .pui-toolbar-sep {
  width: 100%;
  min-height: 1px;
  height: 1px;
  margin: 2px 0;
}
.pui-toolbar-btn {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 6px;
  min-inline-size: 32px;
  min-block-size: 32px;
  padding: 4px 10px;
  border-radius: var(--pui-radius-sm);
  border: 1px solid transparent;
  background: transparent;
  color: var(--pui-text);
  font: inherit;
  font-size: 0.85rem;
  font-weight: 600;
  cursor: pointer;
}
@media (pointer: coarse) {
  .pui-toolbar-btn { min-inline-size: 40px; min-block-size: 40px; }
  .pui-btn,
  .pui-tab,
  .pui-accordion-summary,
  .pui-step-trigger,
  .pui-page-btn,
  .pui-cal-view-btn,
  .pui-cal-day-btn,
  .pui-dp-day,
  .pui-shell-nav-link,
  .pui-shell-group-btn,
  .pui-transfer-item {
    min-inline-size: 40px;
    min-block-size: 40px;
  }
  .pui-split-handle {
    min-inline-size: 24px;
    min-block-size: 24px;
  }
  .pui-slider-input::-webkit-slider-thumb {
    width: 28px;
    height: 28px;
  }
  .pui-slider-input::-moz-range-thumb {
    width: 28px;
    height: 28px;
  }
}
@media (hover: hover) {
  .pui-toolbar-btn:hover:not([aria-disabled="true"]) { background: var(--pui-surface-subtle); }
}
.pui-toolbar-btn[aria-pressed="true"] {
  background: var(--pui-accent-surface);
  color: var(--pui-accent-text);
  border-color: var(--pui-accent);
}
.pui-toolbar-btn[aria-disabled="true"] {
  opacity: 0.45;
  cursor: not-allowed;
}
.pui-toolbar-btn:focus-visible { outline: 2px solid var(--pui-focus); outline-offset: 2px; }
@media (forced-colors: active) {
  .pui-toolbar-btn[aria-pressed="true"] {
    outline: 2px solid Highlight;
    background: Highlight;
    color: HighlightText;
  }
  .pui-toolbar-sep { border-top: 1px solid ButtonText; border-left: 1px solid ButtonText; }
  .pui-btn--primary,
  .pui-tab[aria-selected="true"] {
    background: Highlight;
    color: HighlightText;
    border-color: Highlight;
  }
  .pui-badge,
  .pui-callout,
  .pui-card {
    border-color: CanvasText;
  }
  .pui-surface :focus-visible {
    outline: 2px solid Highlight;
    outline-offset: 2px;
  }
}

/* --- Context Menu Target & Surface --- */
.pui-ctx-card {
  position: relative;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  padding: 12px 14px;
  border: 1px solid var(--pui-border);
  border-radius: var(--pui-radius);
  background: var(--pui-surface);
}
.pui-ctx-copy { display: flex; flex-direction: column; gap: 2px; min-width: 0; }
.pui-ctx-title { font-weight: 600; font-size: 0.92rem; color: var(--pui-text); }
.pui-ctx-desc { font-size: 0.82rem; color: var(--pui-text-muted); }
.pui-ctx-anchor {
  position: fixed;
  inline-size: 0;
  block-size: 0;
  pointer-events: none;
}
.pui-ctx-trigger { min-inline-size: 28px; min-block-size: 28px; }

/* --- Star Rating (Meter + Native Range) --- */
.pui-rating-wrap {
  display: inline-flex;
  flex-direction: column;
  gap: 6px;
}
.pui-rating-label { font-size: 0.875rem; font-weight: 600; color: var(--pui-text); }
.pui-rating-row { display: inline-flex; align-items: center; gap: 10px; }
.pui-rating-output { font-size: 0.84rem; color: var(--pui-text-muted); font-variant-numeric: tabular-nums; }
.pui-rating {
  --pui-star-size: 2.25rem;
  --pui-star-filled: #d97706;
  --pui-star-empty: var(--pui-border-strong);
  --pui-star-icon: url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 24 24'%3E%3Cpath fill='%23000' d='M12 2.2l2.9 5.9 6.5.9-4.7 4.6 1.1 6.5L12 17l-5.8 3.1 1.1-6.5L2.6 9l6.5-.9z'/%3E%3C/svg%3E");
  --_dir: to right;
  --_edge: left;
  --_offset: 0px;
  --_display-value: var(--control-value, 0);
  --_stars-bg: linear-gradient(var(--_dir), var(--pui-star-filled) calc(var(--_offset) + var(--_display-value) * var(--pui-star-size)), var(--pui-star-empty) 0);
  --_stars-mask: var(--pui-star-icon) 0 0 / var(--pui-star-size) var(--pui-star-size) repeat-x;
  block-size: var(--pui-star-size);
}
[dir="rtl"] .pui-rating,
.pui-rating:dir(rtl) {
  --_dir: to left;
  --_edge: right;
}
meter.pui-rating {
  appearance: none;
  display: inline-block;
  inline-size: calc(var(--pui-star-size) * var(--max, 5));
  padding: 0;
  border: 0;
  background: var(--_stars-bg);
  -webkit-mask: var(--_stars-mask);
  mask: var(--_stars-mask);
  -webkit-mask-position: var(--_edge) 0 top 0;
  mask-position: var(--_edge) 0 top 0;
}
meter.pui-rating::-moz-meter-bar { appearance: none; border: 0; background: none; }
meter.pui-rating::-webkit-meter-bar,
meter.pui-rating::-webkit-meter-optimum-value,
meter.pui-rating::-webkit-meter-suboptimum-value,
meter.pui-rating::-webkit-meter-even-less-good-value {
  appearance: none;
  border: 0;
  background: none;
}
input[type="range"].pui-rating {
  --min: 0;
  --max: 5;
  --step: 1;
  --_offset: max(0px, calc((var(--step) - var(--min)) * var(--pui-star-size)));
  --_stars-bg: linear-gradient(var(--_dir), var(--pui-star-filled) calc(var(--_offset) + var(--_display-value) * var(--pui-star-size)), var(--pui-star-empty) 0);
  appearance: none;
  -webkit-appearance: none;
  inline-size: calc(var(--_offset) + var(--max) * var(--pui-star-size));
  margin: 0;
  padding: 0;
  border: 0;
  background: transparent;
  cursor: pointer;
}
input[type="range"].pui-rating:focus-visible {
  outline: 2px solid var(--pui-focus);
  outline-offset: 4px;
  border-radius: 6px;
}
input[type="range"].pui-rating::-webkit-slider-runnable-track {
  block-size: 100%;
  background: var(--_stars-bg);
  -webkit-mask: var(--_stars-mask);
  mask: var(--_stars-mask);
  -webkit-mask-position: var(--_edge) var(--_offset) top 0;
  mask-position: var(--_edge) var(--_offset) top 0;
  clip-path: inset(0 0 0 var(--_offset));
}
input[type="range"].pui-rating::-moz-range-track {
  block-size: 100%;
  background: var(--_stars-bg);
  mask: var(--_stars-mask);
  mask-position: var(--_edge) var(--_offset) top 0;
  clip-path: inset(0 0 0 var(--_offset));
}
input[type="range"].pui-rating::-webkit-slider-thumb {
  -webkit-appearance: none;
  appearance: none;
  inline-size: calc(var(--step) * var(--pui-star-size));
  block-size: 100%;
  border: 0;
  background: transparent;
  box-shadow: none;
}
input[type="range"].pui-rating::-moz-range-thumb {
  inline-size: calc(var(--step) * var(--pui-star-size));
  block-size: 100%;
  border: 0;
  background: transparent;
}
@media (forced-colors: active) {
  .pui-rating {
    forced-color-adjust: none;
    --pui-star-filled: Highlight;
    --pui-star-empty: CanvasText;
  }
}

/* --- SMS OTP Verification Input --- */
.pui-otp-form {
  display: flex;
  flex-direction: column;
  gap: 8px;
  max-width: 360px;
}
.pui-otp-label { font-size: 0.875rem; font-weight: 600; color: var(--pui-text); }
.pui-otp-hint { margin: 0; font-size: 0.8rem; color: var(--pui-text-muted); }
.pui-otp-row { display: flex; align-items: center; gap: 8px; flex-wrap: wrap; }
.pui-otp-input {
  flex: 1 1 160px;
  min-height: 44px;
  padding: 6px 12px;
  border-radius: var(--pui-radius-sm);
  border: 1px solid var(--pui-border-strong);
  background: var(--pui-surface);
  color: var(--pui-text);
  font-family: var(--pui-font-mono);
  font-size: 1.25rem;
  font-weight: 700;
  font-variant-numeric: tabular-nums;
  letter-spacing: 0.35em;
  text-align: center;
}
.pui-otp-input:focus-visible { outline: 2px solid var(--pui-focus); outline-offset: 2px; }

/* --- Color Swatch Picker --- */
.pui-color {
  display: flex;
  flex-direction: column;
  gap: 10px;
}
.pui-color-label { font-size: 0.875rem; font-weight: 600; color: var(--pui-text); }
.pui-color-swatches {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
}
.pui-color-swatch {
  position: relative;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 32px;
  height: 32px;
  border-radius: 999px;
  border: 2px solid var(--pui-border-strong);
  cursor: pointer;
  color: #ffffff;
}
.pui-color-swatch[aria-checked="true"] {
  outline: 2px solid var(--pui-focus);
  outline-offset: 2px;
}
.pui-color-controls {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px;
}
.pui-color-native {
  width: 40px;
  height: 34px;
  padding: 2px;
  border: 1px solid var(--pui-border-strong);
  border-radius: var(--pui-radius-sm);
  background: var(--pui-surface);
  cursor: pointer;
}
.pui-color-hex {
  width: 120px;
  min-height: 34px;
  padding: 4px 10px;
  border: 1px solid var(--pui-border-strong);
  border-radius: var(--pui-radius-sm);
  background: var(--pui-surface);
  color: var(--pui-text);
  font-family: var(--pui-font-mono);
  font-size: 0.875rem;
}
.pui-color-hex:focus-visible,
.pui-color-native:focus-visible,
.pui-color-swatch:focus-visible { outline: 2px solid var(--pui-focus); outline-offset: 2px; }
.pui-color-contrast {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
  font-size: 0.8rem;
}

/* --- Dual-List Transfer --- */
.pui-transfer {
  display: grid;
  grid-template-columns: minmax(0, 1fr) auto minmax(0, 1fr);
  gap: 12px;
  align-items: stretch;
}
@media (max-width: 680px) {
  .pui-transfer { grid-template-columns: minmax(0, 1fr); }
  .pui-transfer-actions { flex-direction: row !important; justify-content: center; }
}
.pui-transfer-pane {
  display: flex;
  flex-direction: column;
  border: 1px solid var(--pui-border);
  border-radius: var(--pui-radius);
  background: var(--pui-surface);
  overflow: hidden;
}
.pui-transfer-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  padding: 8px 12px;
  border-bottom: 1px solid var(--pui-border);
  background: var(--pui-surface-subtle);
}
.pui-transfer-title { font-size: 0.85rem; font-weight: 700; color: var(--pui-text); }
.pui-transfer-count { font-size: 0.78rem; color: var(--pui-text-muted); }
.pui-transfer-search {
  padding: 8px;
  border-bottom: 1px solid var(--pui-border);
}
.pui-transfer-list {
  list-style: none;
  margin: 0;
  padding: 6px;
  min-height: 180px;
  max-height: 240px;
  overflow-y: auto;
  display: flex;
  flex-direction: column;
  gap: 4px;
}
.pui-transfer-item {
  display: flex;
  align-items: flex-start;
  gap: 8px;
  padding: 6px 8px;
  border-radius: var(--pui-radius-sm);
  cursor: pointer;
}
.pui-transfer-item:hover { background: var(--pui-surface-subtle); }
.pui-transfer-item-label { font-size: 0.86rem; font-weight: 500; color: var(--pui-text); }
.pui-transfer-item-desc { display: block; font-size: 0.76rem; color: var(--pui-text-muted); }
.pui-transfer-actions {
  display: flex;
  flex-direction: column;
  justify-content: center;
  gap: 6px;
}
`;

/**
 * Emits CSS custom properties for light and dark themes, optionally including component styles.
 */
export function createThemeCss(options?: {
  selector?: string;
  darkSelector?: string;
  light?: Partial<UiThemeTokens>;
  dark?: Partial<UiThemeTokens>;
  includePrimitivesCss?: boolean;
}): string {
  const selector = sanitizeSelector(options?.selector ?? ':root', ':root');
  const darkSelector = sanitizeSelector(options?.darkSelector ?? '[data-theme="dark"]', '[data-theme="dark"]');

  const lightTokens: UiThemeTokens = { ...UI_TOKENS_LIGHT, ...options?.light };
  const darkTokens: UiThemeTokens = { ...UI_TOKENS_DARK, ...options?.dark };

  const chunks = [
    `${selector} {\n${renderTokenBlock(lightTokens)}\n}`,
    `${darkSelector} {\n${renderTokenBlock(darkTokens)}\n}`,
  ];

  if (options?.includePrimitivesCss) {
    chunks.push(UI_BASE_CSS.trim());
  }

  return chunks.join('\n\n');
}

/**
 * Returns the standalone base CSS for @pallattu/ui primitives.
 */
export function getUiBaseCss(): string {
  return UI_BASE_CSS.trim();
}

/**
 * Injects the @pallattu/ui base stylesheet once per document or ShadowRoot. Safe no-op during SSR.
 */
export function injectUiStyles(target?: Document | ShadowRoot): HTMLStyleElement | null {
  if (typeof document === 'undefined' && !target) return null;
  const root = target ?? document;
  if ('getElementById' in root && typeof root.getElementById === 'function') {
    const existing = root.getElementById(UI_STYLE_ID);
    if (existing) return existing as HTMLStyleElement;
  } else if ('querySelector' in root) {
    const existing = root.querySelector(`#${UI_STYLE_ID}`);
    if (existing) return existing as HTMLStyleElement;
  }

  const ownerDoc = 'createElement' in root ? root : root.ownerDocument;
  if (!ownerDoc) return null;
  const styleEl = ownerDoc.createElement('style');
  styleEl.id = UI_STYLE_ID;
  styleEl.textContent = UI_BASE_CSS;
  if ('head' in root && root.head) {
    root.head.appendChild(styleEl);
  } else {
    root.appendChild(styleEl);
  }
  return styleEl;
}
