import { escapeHtml, parseUiSpec, renderAttrs, safeId } from './html.js';
import { renderUiIconSvg } from './icons.js';
import { injectUiStyles } from './tokens.js';
import type {
  UiColorPickerSpec,
  UiColorSwatchSpec,
  UiDirection,
  UiTheme,
  UiValidationIssue,
  UiValidationResult,
} from './types.js';

export type {
  UiColorPickerSpec,
  UiColorSwatchSpec,
  UiDirection,
  UiTheme,
  UiValidationIssue,
  UiValidationResult,
} from './types.js';

export interface UiColorChangeEvent {
  value: string;
  contrastWhite: number;
  contrastDark: number;
}

export interface ColorPickerOptions extends UiColorPickerSpec {
  onChange?: (event: UiColorChangeEvent) => void;
}

export interface ColorPickerHandle {
  getValue: () => string;
  setValue: (hex: string) => void;
  destroy: () => void;
}

export interface ColorPickerElementAttributes {
  label?: string;
  value?: string;
  theme?: UiTheme;
  dir?: UiDirection;
  config?: string;
}

const DEFAULT_SWATCHES: UiColorSwatchSpec[] = [
  { value: '#1d4ed8', label: 'Royal Blue' },
  { value: '#4338ca', label: 'Indigo' },
  { value: '#047857', label: 'Emerald' },
  { value: '#b45309', label: 'Amber' },
  { value: '#b91c1c', label: 'Crimson' },
  { value: '#0f172a', label: 'Slate Ink' },
];

let colorCounter = 0;

function isRecord(val: unknown): val is Record<string, unknown> {
  return Boolean(val) && typeof val === 'object' && !Array.isArray(val);
}

/**
 * Normalizes a 3-digit or 6-digit hex color string to lowercase `#rrggbb`, returning null if invalid.
 */
export function normalizeHexColor(raw: string): string | null {
  const trimmed = raw.trim().replace(/^#/, '');
  if (/^[0-9a-fA-F]{3}$/.test(trimmed)) {
    const [r, g, b] = trimmed.split('');
    return `#${r}${r}${g}${g}${b}${b}`.toLowerCase();
  }
  if (/^[0-9a-fA-F]{6}$/.test(trimmed)) {
    return `#${trimmed}`.toLowerCase();
  }
  return null;
}

function relativeLuminance(hex: string): number {
  const norm = normalizeHexColor(hex);
  if (!norm) return 0;
  const r = Number.parseInt(norm.slice(1, 3), 16) / 255;
  const g = Number.parseInt(norm.slice(3, 5), 16) / 255;
  const b = Number.parseInt(norm.slice(5, 7), 16) / 255;
  const lin = (c: number): number => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
  return 0.2126 * lin(r) + 0.7152 * lin(g) + 0.0722 * lin(b);
}

/**
 * Computes WCAG 2.2 relative contrast ratio between two hex colors (1 to 21).
 */
export function computeColorContrastRatio(hexA: string, hexB: string): number {
  const lumA = relativeLuminance(hexA);
  const lumB = relativeLuminance(hexB);
  const lighter = Math.max(lumA, lumB);
  const darker = Math.min(lumA, lumB);
  return Number(((lighter + 0.05) / (darker + 0.05)).toFixed(2));
}

/**
 * Validates a color picker specification before rendering or mounting.
 */
export function validateColorPickerSpec(spec: UiColorPickerSpec): UiValidationResult {
  const issues: UiValidationIssue[] = [];
  if (!isRecord(spec)) {
    issues.push({ path: 'colorPicker', code: 'INVALID_OBJECT', message: 'ColorPicker spec must be an object.' });
    return { valid: false, issues };
  }
  if (typeof spec.label !== 'string' || !spec.label.trim()) {
    issues.push({ path: 'colorPicker.label', code: 'REQUIRED_STRING', message: 'ColorPicker label is required.' });
  }
  if (spec.value !== undefined && normalizeHexColor(spec.value) === null) {
    issues.push({ path: 'colorPicker.value', code: 'INVALID_COLOR', message: 'value must be a 3 or 6 digit hex color.' });
  }
  if (Array.isArray(spec.swatches)) {
    spec.swatches.forEach((s, idx) => {
      if (!isRecord(s) || normalizeHexColor(String(s.value ?? '')) === null) {
        issues.push({ path: `colorPicker.swatches[${idx}].value`, code: 'INVALID_COLOR', message: 'Invalid swatch hex color.' });
      }
      if (!isRecord(s) || typeof s.label !== 'string' || !s.label.trim()) {
        issues.push({ path: `colorPicker.swatches[${idx}].label`, code: 'REQUIRED_STRING', message: 'Swatch label is required.' });
      }
    });
  }
  if (spec.theme !== undefined && spec.theme !== 'light' && spec.theme !== 'dark') {
    issues.push({ path: 'colorPicker.theme', code: 'INVALID_ENUM', message: 'theme must be "light" or "dark".' });
  }
  if (spec.dir !== undefined && spec.dir !== 'ltr' && spec.dir !== 'rtl') {
    issues.push({ path: 'colorPicker.dir', code: 'INVALID_ENUM', message: 'dir must be "ltr" or "rtl".' });
  }
  return { valid: issues.length === 0, issues };
}

function contrastSummaryText(hex: string): string {
  const cw = computeColorContrastRatio(hex, '#ffffff');
  const cd = computeColorContrastRatio(hex, '#0f172a');
  const wBadge = cw >= 4.5 ? 'AA' : cw >= 3 ? 'Large' : 'Low';
  const dBadge = cd >= 4.5 ? 'AA' : cd >= 3 ? 'Large' : 'Low';
  return `vs #fff: ${cw}:1 (${wBadge}) · vs #0f172a: ${cd}:1 (${dBadge})`;
}

/**
 * Renders an accessible swatch + hex + native color picker with live WCAG contrast readout.
 */
export function renderColorPickerHtml(spec: UiColorPickerSpec): string {
  const baseId = safeId(spec.id) ?? `pui-color-${++colorCounter}`;
  const hexId = `${baseId}-hex`;
  const swatches = Array.isArray(spec.swatches) && spec.swatches.length > 0 ? spec.swatches : DEFAULT_SWATCHES;
  const activeHex = normalizeHexColor(spec.value ?? '') ?? '#1d4ed8';
  const showHex = spec.showHexInput !== false;
  const showNative = spec.showNativePicker !== false;
  const showContrast = spec.showContrast !== false;

  const swatchesHtml = swatches
    .map((sw) => {
      const norm = normalizeHexColor(sw.value) ?? '#1d4ed8';
      const checked = norm === activeHex;
      const checkColor = computeColorContrastRatio(norm, '#ffffff') >= 4.5 ? '#ffffff' : '#0f172a';
      return `<button${renderAttrs({
        type: 'button',
        class: 'pui-color-swatch',
        role: 'radio',
        'aria-checked': checked ? 'true' : 'false',
        'aria-label': `${sw.label} (${norm})`,
        disabled: spec.disabled ? true : undefined,
        style: `background:${norm};color:${checkColor};`,
        'data-pui-swatch': norm,
      })}>${checked ? renderUiIconSvg('check', 14) : ''}</button>`;
    })
    .join('');

  const nativeHtml = showNative
    ? `<input${renderAttrs({
        type: 'color',
        class: 'pui-color-native',
        value: activeHex,
        disabled: spec.disabled ? true : undefined,
        'aria-label': `${spec.label} native picker`,
        'data-pui-color-native': 'true',
      })} />`
    : '';

  const hexHtml = showHex
    ? `<input${renderAttrs({
        id: hexId,
        name: spec.name,
        type: 'text',
        class: 'pui-color-hex',
        value: activeHex,
        maxlength: '7',
        disabled: spec.disabled ? true : undefined,
        'aria-label': `${spec.label} hex code`,
        'data-pui-color-hex': 'true',
      })} />`
    : '';

  const contrastHtml = showContrast
    ? `<div class="pui-color-contrast" style="color:var(--pui-text-muted);" data-pui-color-contrast="true">${escapeHtml(
        contrastSummaryText(activeHex),
      )}</div>`
    : '';

  return (
    `<div${renderAttrs({
      id: baseId,
      class: 'pui-surface pui-color',
      'data-theme': spec.theme,
      dir: spec.dir,
      'data-pui-color': 'true',
    })}>` +
    `<span class="pui-color-label">${escapeHtml(spec.label)}</span>` +
    `<div class="pui-color-swatches" role="radiogroup" aria-label="${escapeHtml(spec.label)} swatches">${swatchesHtml}</div>` +
    `<div class="pui-color-controls">${nativeHtml}${hexHtml}${contrastHtml}</div>` +
    `<span class="pui-sr-only" aria-live="polite" data-pui-color-live="true"></span>` +
    `</div>`
  );
}

/**
 * Progressively enhances a rendered color picker with synchronized swatches, hex validation, and contrast feedback.
 */
export function enhanceColorPicker(
  root: HTMLElement,
  options?: { onChange?: (event: UiColorChangeEvent) => void },
): ColorPickerHandle {
  const wrap = root.matches('[data-pui-color]') ? root : root.querySelector<HTMLElement>('[data-pui-color]');
  const hexInput = wrap?.querySelector<HTMLInputElement>('[data-pui-color-hex]') ?? null;
  const nativeInput = wrap?.querySelector<HTMLInputElement>('[data-pui-color-native]') ?? null;
  const contrastEl = wrap?.querySelector<HTMLElement>('[data-pui-color-contrast]') ?? null;
  const liveEl = wrap?.querySelector<HTMLElement>('[data-pui-color-live]') ?? null;
  const swatchBtns = wrap ? Array.from(wrap.querySelectorAll<HTMLButtonElement>('[data-pui-swatch]')) : [];

  let current = normalizeHexColor(hexInput?.value ?? nativeInput?.value ?? '') ?? '#1d4ed8';

  const applyHex = (raw: string, notify: boolean): void => {
    const norm = normalizeHexColor(raw);
    if (!norm) return;
    current = norm;
    if (hexInput && hexInput.value !== norm) hexInput.value = norm;
    if (nativeInput && nativeInput.value !== norm) nativeInput.value = norm;
    swatchBtns.forEach((btn) => {
      const sw = btn.getAttribute('data-pui-swatch');
      const checked = sw === norm;
      btn.setAttribute('aria-checked', checked ? 'true' : 'false');
      btn.innerHTML = checked ? renderUiIconSvg('check', 14) : '';
    });
    if (contrastEl) contrastEl.textContent = contrastSummaryText(norm);
    if (liveEl) liveEl.textContent = `Selected color ${norm}`;
    if (notify) {
      options?.onChange?.({
        value: norm,
        contrastWhite: computeColorContrastRatio(norm, '#ffffff'),
        contrastDark: computeColorContrastRatio(norm, '#0f172a'),
      });
    }
  };

  const onSwatchClick = (ev: Event): void => {
    const btn = (ev.target as Element | null)?.closest<HTMLButtonElement>('[data-pui-swatch]');
    if (!btn || btn.disabled) return;
    const sw = btn.getAttribute('data-pui-swatch');
    if (sw) applyHex(sw, true);
  };

  const onHexInput = (): void => {
    if (!hexInput) return;
    const norm = normalizeHexColor(hexInput.value);
    if (norm) applyHex(norm, true);
  };

  const onNativeInput = (): void => {
    if (!nativeInput) return;
    applyHex(nativeInput.value, true);
  };

  wrap?.addEventListener('click', onSwatchClick);
  hexInput?.addEventListener('input', onHexInput);
  nativeInput?.addEventListener('input', onNativeInput);

  return {
    getValue: () => current,
    setValue: (hex) => applyHex(hex, true),
    destroy() {
      wrap?.removeEventListener('click', onSwatchClick);
      hexInput?.removeEventListener('input', onHexInput);
      nativeInput?.removeEventListener('input', onNativeInput);
    },
  };
}

/**
 * Interactive controller wrapping accessible swatch, hex, and contrast-aware color picking.
 */
export class ColorPicker {
  private container: HTMLElement;
  private options: ColorPickerOptions;
  private handle: ColorPickerHandle | null = null;

  constructor(container: HTMLElement | string, options: ColorPickerOptions) {
    const el = typeof container === 'string' ? document.querySelector<HTMLElement>(container) : container;
    if (!el) throw new Error('ColorPicker: container element not found.');
    this.container = el;
    this.options = { ...options };
    this.render();
  }

  private render(): void {
    this.handle?.destroy();
    if (typeof document !== 'undefined') injectUiStyles(this.container.getRootNode() as Document | ShadowRoot);
    this.container.innerHTML = renderColorPickerHtml(this.options);
    this.handle = enhanceColorPicker(this.container, { onChange: this.options.onChange });
  }

  getValue(): string {
    return this.handle ? this.handle.getValue() : this.options.value ?? '#1d4ed8';
  }

  setValue(hex: string): void {
    this.options.value = hex;
    this.handle?.setValue(hex);
  }

  update(nextOptions: Partial<ColorPickerOptions>): void {
    this.options = { ...this.options, ...nextOptions };
    this.render();
  }

  destroy(): void {
    this.handle?.destroy();
    this.handle = null;
    this.container.innerHTML = '';
  }
}

export class ColorPickerElement extends (typeof HTMLElement !== 'undefined' ? HTMLElement : class {} as typeof HTMLElement) {
  static get observedAttributes(): string[] {
    return ['label', 'value', 'theme', 'dir', 'config'];
  }
  private _ctrl: ColorPicker | null = null;
  private _opts: ColorPickerOptions | null = null;
  set options(next: ColorPickerOptions) {
    this._opts = next;
    if (this._ctrl) this._ctrl.update(next);
    else if (this.isConnected) this.mount();
  }
  get options(): ColorPickerOptions | null {
    return this._opts;
  }
  connectedCallback(): void {
    this.mount();
  }
  disconnectedCallback(): void {
    this._ctrl?.destroy();
    this._ctrl = null;
  }
  attributeChangedCallback(): void {
    if (this.isConnected) this.mount();
  }
  private mount(): void {
    const rawCfg = this.getAttribute('config');
    const cfg = rawCfg ? parseUiSpec<Partial<UiColorPickerSpec>>(rawCfg) : null;
    const opts: ColorPickerOptions = {
      ...(cfg ?? {}),
      ...(this._opts ?? {}),
      label: this._opts?.label ?? cfg?.label ?? this.getAttribute('label') ?? 'Color',
      ...(this.getAttribute('value') ? { value: this.getAttribute('value')! } : {}),
    };
    if (this._ctrl) this._ctrl.update(opts);
    else this._ctrl = new ColorPicker(this, opts);
  }
}

export function registerColorPickerElement(tagName = 'pallattu-color-picker'): void {
  if (typeof customElements === 'undefined' || customElements.get(tagName)) return;
  customElements.define(tagName, ColorPickerElement);
}

/** @deprecated Use `ColorPicker` instead. */
export { ColorPicker as PallattuColorPicker };
/** @deprecated Use `ColorPickerElement` instead. */
export { ColorPickerElement as PallattuColorPickerElement };
/** @deprecated Use `registerColorPickerElement` instead. */
export { registerColorPickerElement as registerPallattuColorPickerElement };
/** @deprecated Use `ColorPickerOptions` instead. */
export type PallattuColorPickerOptions = ColorPickerOptions;
/** @deprecated Use `ColorPickerHandle` instead. */
export type PallattuColorPickerHandle = ColorPickerHandle;
/** @deprecated Use `ColorPickerElementAttributes` instead. */
export type PallattuColorPickerElementAttributes = ColorPickerElementAttributes;
