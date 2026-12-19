import { escapeHtml, parseUiSpec, renderAttrs, safeId } from './html.js';
import { injectUiStyles } from './tokens.js';
import type {
  UiDirection,
  UiRatingSpec,
  UiTheme,
  UiValidationIssue,
  UiValidationResult,
} from './types.js';

export type {
  UiDirection,
  UiRatingSpec,
  UiTheme,
  UiValidationIssue,
  UiValidationResult,
} from './types.js';

export interface UiRatingChangeEvent {
  value: number;
  max: number;
}

export interface RatingOptions extends UiRatingSpec {
  onChange?: (event: UiRatingChangeEvent) => void;
}

export interface RatingHandle {
  getValue: () => number;
  setValue: (value: number) => void;
  destroy: () => void;
}

export interface RatingElementAttributes {
  label?: string;
  value?: number | string;
  max?: number | string;
  step?: '0.5' | '1' | number;
  'read-only'?: boolean | string;
  theme?: UiTheme;
  dir?: UiDirection;
  config?: string;
}

let ratingCounter = 0;

function isRecord(val: unknown): val is Record<string, unknown> {
  return Boolean(val) && typeof val === 'object' && !Array.isArray(val);
}

/**
 * Validates a star rating specification before rendering or mounting.
 */
export function validateRatingSpec(spec: UiRatingSpec): UiValidationResult {
  const issues: UiValidationIssue[] = [];
  if (!isRecord(spec)) {
    issues.push({ path: 'rating', code: 'INVALID_OBJECT', message: 'Rating spec must be an object.' });
    return { valid: false, issues };
  }
  if (typeof spec.label !== 'string' || !spec.label.trim()) {
    issues.push({ path: 'rating.label', code: 'REQUIRED_STRING', message: 'Rating label is required.' });
  }
  if (spec.max !== undefined && (typeof spec.max !== 'number' || !Number.isInteger(spec.max) || spec.max < 1 || spec.max > 10)) {
    issues.push({ path: 'rating.max', code: 'INVALID_NUMBER', message: 'max must be an integer between 1 and 10.' });
  }
  if (spec.step !== undefined && spec.step !== 0.5 && spec.step !== 1) {
    issues.push({ path: 'rating.step', code: 'INVALID_ENUM', message: 'step must be 0.5 or 1.' });
  }
  if (spec.value !== undefined && (typeof spec.value !== 'number' || !Number.isFinite(spec.value) || spec.value < 0)) {
    issues.push({ path: 'rating.value', code: 'INVALID_NUMBER', message: 'value must be a non-negative number.' });
  }
  if (spec.theme !== undefined && spec.theme !== 'light' && spec.theme !== 'dark') {
    issues.push({ path: 'rating.theme', code: 'INVALID_ENUM', message: 'theme must be "light" or "dark".' });
  }
  if (spec.dir !== undefined && spec.dir !== 'ltr' && spec.dir !== 'rtl') {
    issues.push({ path: 'rating.dir', code: 'INVALID_ENUM', message: 'dir must be "ltr" or "rtl".' });
  }
  return { valid: issues.length === 0, issues };
}

/**
 * Formats an accessible valuetext string for a star rating.
 */
export function formatRatingText(value: number, max: number, uneditedAverage?: number): string {
  if (uneditedAverage !== undefined && Number.isFinite(uneditedAverage)) {
    return `Not rated, average ${uneditedAverage} out of ${max} stars`;
  }
  return `${value} out of ${max} stars`;
}

/**
 * Renders an accessible half-star rating as a read-only <meter> or interactive <input type="range">.
 */
export function renderRatingHtml(spec: UiRatingSpec): string {
  const baseId = safeId(spec.id) ?? `pui-rating-${++ratingCounter}`;
  const inputId = `${baseId}-control`;
  const labelId = `${baseId}-label`;
  const max = typeof spec.max === 'number' && spec.max >= 1 ? Math.round(spec.max) : 5;
  const step = spec.step === 0.5 ? 0.5 : 1;
  const value = Math.max(0, Math.min(max, typeof spec.value === 'number' ? spec.value : 0));
  const showValue = spec.showValue !== false;

  if (spec.readOnly) {
    const text = formatRatingText(value, max);
    return (
      `<div${renderAttrs({
        id: baseId,
        class: 'pui-surface pui-rating-wrap',
        'data-theme': spec.theme,
        dir: spec.dir,
        'data-pui-rating': 'true',
      })}>` +
      `<span id="${labelId}" class="pui-rating-label">${escapeHtml(spec.label)} (${escapeHtml(text)})</span>` +
      `<meter${renderAttrs({
        id: inputId,
        class: 'pui-rating',
        min: '0',
        max: String(max),
        value: String(value),
        'aria-labelledby': labelId,
        'aria-valuetext': text,
        style: `--max:${max};--control-value:${value};`,
      })}>${escapeHtml(text)}</meter></div>`
    );
  }

  const displayAvg = value === 0 && typeof spec.average === 'number' ? spec.average : undefined;
  const initialVisual = displayAvg ?? value;
  const valueText =
    displayAvg !== undefined
      ? formatRatingText(0, max, displayAvg)
      : value === 0
        ? 'Not rated'
        : formatRatingText(value, max);

  const outputHtml = showValue
    ? `<output for="${inputId}" class="pui-rating-output" aria-hidden="true" data-pui-rating-output="true">${escapeHtml(
        value === 0 ? (displayAvg !== undefined ? `Avg ${displayAvg}/${max}` : `0/${max}`) : `${value}/${max}`,
      )}</output>`
    : '';

  return (
    `<div${renderAttrs({
      id: baseId,
      class: 'pui-surface pui-rating-wrap',
      'data-theme': spec.theme,
      dir: spec.dir,
      'data-pui-rating': 'true',
    })}>` +
    `<label for="${inputId}" class="pui-rating-label">${escapeHtml(spec.label)}</label>` +
    `<div class="pui-rating-row">` +
    `<input${renderAttrs({
      id: inputId,
      name: spec.name,
      type: 'range',
      class: 'pui-rating',
      min: '0',
      max: String(max),
      step: String(step),
      value: String(value),
      disabled: spec.disabled ? true : undefined,
      'aria-valuetext': valueText,
      style: `--min:0;--max:${max};--step:${step};--control-value:${initialVisual};`,
      'data-pui-rating-input': 'true',
    })} />` +
    `${outputHtml}</div></div>`
  );
}

/**
 * Progressively enhances a star rating input with synchronized --control-value, aria-valuetext, and hover preview.
 */
export function enhanceRating(
  root: HTMLElement,
  options?: { onChange?: (event: UiRatingChangeEvent) => void },
): RatingHandle {
  const wrap = root.matches('[data-pui-rating]') ? root : root.querySelector<HTMLElement>('[data-pui-rating]');
  const input = wrap?.querySelector<HTMLInputElement>('[data-pui-rating-input]') ?? null;
  const meter = wrap?.querySelector<HTMLMeterElement>('meter.pui-rating') ?? null;
  const output = wrap?.querySelector<HTMLElement>('[data-pui-rating-output]') ?? null;
  const max = Number(input?.max ?? meter?.max ?? 5) || 5;

  const syncFromInput = (notify: boolean): void => {
    if (!input) return;
    const val = Number(input.value) || 0;
    input.style.setProperty('--control-value', String(val));
    input.setAttribute('aria-valuetext', formatRatingText(val, max));
    if (output) output.textContent = `${val}/${max}`;
    if (notify) options?.onChange?.({ value: val, max });
  };

  const clearPreview = (): void => {
    input?.style.removeProperty('--control-value');
    if (input) input.style.setProperty('--control-value', input.value);
  };

  const onInput = (): void => {
    syncFromInput(true);
  };

  const onPointerMove = (ev: PointerEvent): void => {
    if (!input || input.disabled || ev.pointerType === 'touch') return;
    const rect = input.getBoundingClientRect();
    if (rect.width <= 0) return;
    const isRtl = typeof getComputedStyle === 'function' ? getComputedStyle(input).direction === 'rtl' : false;
    const rawRatio = isRtl ? (rect.right - ev.clientX) / rect.width : (ev.clientX - rect.left) / rect.width;
    const step = Number(input.step) || 1;
    const clampedRatio = Math.max(0, Math.min(1, rawRatio));
    const snapped = Math.round((clampedRatio * max) / step) * step;
    input.style.setProperty('--control-value', String(Math.max(0, Math.min(max, snapped))));
  };

  input?.addEventListener('input', onInput);
  input?.addEventListener('pointermove', onPointerMove);
  input?.addEventListener('pointerleave', clearPreview);
  input?.addEventListener('blur', clearPreview);

  return {
    getValue: () => Number(input?.value ?? meter?.value ?? 0) || 0,
    setValue(nextVal: number) {
      if (!input || input.disabled) return;
      input.value = String(Math.max(0, Math.min(max, nextVal)));
      syncFromInput(true);
    },
    destroy() {
      input?.removeEventListener('input', onInput);
      input?.removeEventListener('pointermove', onPointerMove);
      input?.removeEventListener('pointerleave', clearPreview);
      input?.removeEventListener('blur', clearPreview);
    },
  };
}

/**
 * Interactive controller wrapping read-only <meter> and editable <input type="range"> star ratings.
 */
export class Rating {
  private container: HTMLElement;
  private options: RatingOptions;
  private handle: RatingHandle | null = null;

  constructor(container: HTMLElement | string, options: RatingOptions) {
    const el = typeof container === 'string' ? document.querySelector<HTMLElement>(container) : container;
    if (!el) throw new Error('Rating: container element not found.');
    this.container = el;
    this.options = { ...options };
    this.render();
  }

  private render(): void {
    this.handle?.destroy();
    if (typeof document !== 'undefined') injectUiStyles(this.container.getRootNode() as Document | ShadowRoot);
    this.container.innerHTML = renderRatingHtml(this.options);
    this.handle = enhanceRating(this.container, { onChange: this.options.onChange });
  }

  getValue(): number {
    return this.handle ? this.handle.getValue() : this.options.value ?? 0;
  }

  setValue(value: number): void {
    this.options.value = value;
    this.handle?.setValue(value);
  }

  update(nextOptions: Partial<RatingOptions>): void {
    this.options = { ...this.options, ...nextOptions };
    this.render();
  }

  destroy(): void {
    this.handle?.destroy();
    this.handle = null;
    this.container.innerHTML = '';
  }
}

export class RatingElement extends (typeof HTMLElement !== 'undefined' ? HTMLElement : class {} as typeof HTMLElement) {
  static get observedAttributes(): string[] {
    return ['label', 'value', 'max', 'step', 'read-only', 'theme', 'dir', 'config'];
  }
  private _ctrl: Rating | null = null;
  private _opts: RatingOptions | null = null;
  set options(next: RatingOptions) {
    this._opts = next;
    if (this._ctrl) this._ctrl.update(next);
    else if (this.isConnected) this.mount();
  }
  get options(): RatingOptions | null {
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
    const cfg = rawCfg ? parseUiSpec<Partial<UiRatingSpec>>(rawCfg) : null;
    const valAttr = this.getAttribute('value');
    const maxAttr = this.getAttribute('max');
    const stepAttr = this.getAttribute('step');
    const opts: RatingOptions = {
      ...(cfg ?? {}),
      ...(this._opts ?? {}),
      label: this._opts?.label ?? cfg?.label ?? this.getAttribute('label') ?? 'Rating',
      ...(valAttr !== null ? { value: Number(valAttr) } : {}),
      ...(maxAttr !== null ? { max: Number(maxAttr) } : {}),
      ...(stepAttr === '0.5' || stepAttr === '1' ? { step: Number(stepAttr) as 0.5 | 1 } : {}),
      ...(this.hasAttribute('read-only') ? { readOnly: this.getAttribute('read-only') !== 'false' } : {}),
    };
    if (this._ctrl) this._ctrl.update(opts);
    else this._ctrl = new Rating(this, opts);
  }
}

export function registerRatingElement(tagName = 'pallattu-rating'): void {
  if (typeof customElements === 'undefined' || customElements.get(tagName)) return;
  customElements.define(tagName, RatingElement);
}

/** @deprecated Use `Rating` instead. */
export { Rating as PallattuRating };
/** @deprecated Use `RatingElement` instead. */
export { RatingElement as PallattuRatingElement };
/** @deprecated Use `registerRatingElement` instead. */
export { registerRatingElement as registerPallattuRatingElement };
/** @deprecated Use `RatingOptions` instead. */
export type PallattuRatingOptions = RatingOptions;
/** @deprecated Use `RatingHandle` instead. */
export type PallattuRatingHandle = RatingHandle;
/** @deprecated Use `RatingElementAttributes` instead. */
export type PallattuRatingElementAttributes = RatingElementAttributes;
