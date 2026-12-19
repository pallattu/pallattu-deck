import { escapeHtml, parseUiSpec, renderAttrs, safeId } from './html.js';
import { injectUiStyles } from './tokens.js';
import type {
  UiSliderSpec,
  UiValidationIssue,
  UiValidationResult,
} from './types.js';

export type {
  UiDirection,
  UiSliderSpec,
  UiSliderTickSpec,
  UiTheme,
  UiValidationIssue,
  UiValidationResult,
} from './types.js';

export interface UiSliderChangeEvent {
  mode: 'single' | 'range';
  value: number;
  range: [number, number];
}

export interface SliderOptions extends UiSliderSpec {
  formatValue?: (val: number) => string;
  onChange?: (event: UiSliderChangeEvent) => void;
}

export interface SliderHandle {
  getValue: () => number;
  setValue: (value: number) => void;
  getRange: () => [number, number];
  setRange: (range: [number, number]) => void;
  destroy: () => void;
}

let sliderCounter = 0;

const THEMES = new Set(['light', 'dark']);
const DIRS = new Set(['ltr', 'rtl']);

function isRecord(val: unknown): val is Record<string, unknown> {
  return Boolean(val) && typeof val === 'object' && !Array.isArray(val);
}

export function validateSliderSpec(spec: UiSliderSpec): UiValidationResult {
  const issues: UiValidationIssue[] = [];
  if (!isRecord(spec)) {
    issues.push({ path: 'slider', code: 'INVALID_OBJECT', message: 'Slider spec must be an object.' });
    return { valid: false, issues };
  }
  if (typeof spec.label !== 'string' || !spec.label.trim()) {
    issues.push({ path: 'slider.label', code: 'REQUIRED_STRING', message: 'Slider label is required.' });
  }
  if (spec.mode !== undefined && spec.mode !== 'single' && spec.mode !== 'range') {
    issues.push({ path: 'slider.mode', code: 'INVALID_ENUM', message: 'mode must be "single" or "range".' });
  }
  const min = typeof spec.min === 'number' ? spec.min : 0;
  const max = typeof spec.max === 'number' ? spec.max : 100;
  if (!Number.isFinite(min) || !Number.isFinite(max) || max <= min) {
    issues.push({ path: 'slider.max', code: 'INVALID_RANGE', message: 'max must be greater than min.' });
  }
  if (spec.step !== undefined && (typeof spec.step !== 'number' || !Number.isFinite(spec.step) || spec.step <= 0)) {
    issues.push({ path: 'slider.step', code: 'INVALID_NUMBER', message: 'step must be a positive finite number.' });
  }
  if (spec.theme !== undefined && !THEMES.has(String(spec.theme))) {
    issues.push({ path: 'slider.theme', code: 'INVALID_ENUM', message: 'theme must be "light" or "dark".' });
  }
  if (spec.dir !== undefined && !DIRS.has(String(spec.dir))) {
    issues.push({ path: 'slider.dir', code: 'INVALID_ENUM', message: 'dir must be "ltr" or "rtl".' });
  }
  return { valid: issues.length === 0, issues };
}

export function clampSliderValue(value: number, min: number, max: number, step = 1): number {
  const safeMin = Number.isFinite(min) ? min : 0;
  const safeMax = Number.isFinite(max) && max > safeMin ? max : safeMin + 100;
  const safeStep = Number.isFinite(step) && step > 0 ? step : 1;
  const raw = Number.isFinite(value) ? value : safeMin;
  const clamped = Math.max(safeMin, Math.min(safeMax, raw));
  const stepped = safeMin + Math.round((clamped - safeMin) / safeStep) * safeStep;
  const decimals = String(safeStep).includes('.') ? String(safeStep).split('.')[1]!.length : 0;
  return Number(Math.max(safeMin, Math.min(safeMax, stepped)).toFixed(decimals));
}

export function normalizeSliderRange(
  range: [number, number] | undefined,
  min: number,
  max: number,
  step = 1
): [number, number] {
  const a = clampSliderValue(range?.[0] ?? min, min, max, step);
  const b = clampSliderValue(range?.[1] ?? max, min, max, step);
  return a <= b ? [a, b] : [b, a];
}

function toPct(val: number, min: number, max: number): string {
  const span = max - min;
  if (span <= 0) return '0%';
  const pct = Math.max(0, Math.min(100, ((val - min) / span) * 100));
  return `${pct.toFixed(2)}%`;
}

function formatReadout(val: number, unit?: string, formatValue?: (v: number) => string): string {
  if (formatValue) return formatValue(val);
  return unit ? `${val}${unit}` : String(val);
}

/**
 * Renders SSR-ready single or dual-thumb range slider HTML backed by native `<input type="range">`.
 */
export function renderSliderHtml(spec: UiSliderSpec, formatValue?: (val: number) => string): string {
  const baseId = safeId(spec.id) ?? `pui-slider-${++sliderCounter}`;
  const mode = spec.mode === 'range' ? 'range' : 'single';
  const min = typeof spec.min === 'number' && Number.isFinite(spec.min) ? spec.min : 0;
  const max = typeof spec.max === 'number' && Number.isFinite(spec.max) && spec.max > min ? spec.max : min + 100;
  const step = typeof spec.step === 'number' && Number.isFinite(spec.step) && spec.step > 0 ? spec.step : 1;
  const singleVal = clampSliderValue(spec.value ?? min, min, max, step);
  const [rangeStart, rangeEnd] = normalizeSliderRange(spec.range, min, max, step);
  const showValue = spec.showValue !== false;

  const valueText =
    mode === 'range'
      ? `${formatReadout(rangeStart, spec.unit, formatValue)} - ${formatReadout(rangeEnd, spec.unit, formatValue)}`
      : formatReadout(singleVal, spec.unit, formatValue);

  let controlHtml = '';
  if (mode === 'range') {
    const startPct = toPct(rangeStart, min, max);
    const endPct = toPct(rangeEnd, min, max);
    controlHtml =
      `<div class="pui-slider-control pui-slider-control--range" style="--pui-range-start:${startPct};--pui-range-end:${endPct};" data-pui-slider-track="true">` +
      `<div class="pui-slider-range-bar" aria-hidden="true"></div>` +
      `<input${renderAttrs({
        id: `${baseId}-min`,
        name: spec.name ? `${spec.name}Min` : undefined,
        type: 'range',
        class: 'pui-slider-input pui-slider-input--dual',
        min: String(min),
        max: String(max),
        step: String(step),
        value: String(rangeStart),
        disabled: spec.disabled ? true : undefined,
        'aria-label': `${spec.label} minimum`,
        'aria-valuetext': formatReadout(rangeStart, spec.unit, formatValue),
        'data-pui-slider-thumb': 'start',
      })}/>` +
      `<input${renderAttrs({
        id: `${baseId}-max`,
        name: spec.name ? `${spec.name}Max` : undefined,
        type: 'range',
        class: 'pui-slider-input pui-slider-input--dual',
        min: String(min),
        max: String(max),
        step: String(step),
        value: String(rangeEnd),
        disabled: spec.disabled ? true : undefined,
        'aria-label': `${spec.label} maximum`,
        'aria-valuetext': formatReadout(rangeEnd, spec.unit, formatValue),
        'data-pui-slider-thumb': 'end',
      })}/></div>`;
  } else {
    const pct = toPct(singleVal, min, max);
    controlHtml =
      `<div class="pui-slider-control">` +
      `<input${renderAttrs({
        id: baseId,
        name: spec.name,
        type: 'range',
        class: 'pui-slider-input',
        min: String(min),
        max: String(max),
        step: String(step),
        value: String(singleVal),
        disabled: spec.disabled ? true : undefined,
        'aria-labelledby': `${baseId}-label`,
        'aria-valuetext': valueText,
        style: `--attr-min:${min};--attr-max:${max};--control-value:${singleVal};--slider-progress:${pct};`,
        'data-pui-slider-thumb': 'single',
      })}/></div>`;
  }

  const ticksHtml = Array.isArray(spec.ticks) && spec.ticks.length > 0
    ? `<div class="pui-slider-ticks" aria-hidden="true">${spec.ticks.map((t) => `<span>${escapeHtml(t.label ?? String(t.value))}</span>`).join('')}</div>`
    : '';

  return (
    `<div${renderAttrs({
      id: spec.id ? `${safeId(spec.id)}-wrap` : undefined,
      class: 'pui-surface pui-slider',
      'data-theme': spec.theme,
      dir: spec.dir,
      'data-pui-slider': 'true',
      'data-mode': mode,
      'data-unit': spec.unit,
    })}>` +
    `<div class="pui-slider-header">` +
    `<label class="pui-slider-label" id="${baseId}-label"${mode === 'single' ? ` for="${baseId}"` : ''}>${escapeHtml(spec.label)}</label>` +
    `${showValue ? `<span class="pui-slider-value" data-pui-slider-readout="true">${escapeHtml(valueText)}</span>` : ''}` +
    `</div>${controlHtml}${ticksHtml}</div>`
  );
}

export function enhanceSlider(
  root: HTMLElement,
  options?: { formatValue?: (val: number) => string; onChange?: (event: UiSliderChangeEvent) => void }
): SliderHandle {
  const wrap = root.matches('[data-pui-slider]') ? root : root.querySelector<HTMLElement>('[data-pui-slider]');
  const mode = wrap?.getAttribute('data-mode') === 'range' ? 'range' : 'single';
  const unit = wrap?.getAttribute('data-unit') ?? undefined;
  const readout = wrap?.querySelector<HTMLElement>('[data-pui-slider-readout]') ?? null;
  const track = wrap?.querySelector<HTMLElement>('[data-pui-slider-track]') ?? null;
  const singleInput = wrap?.querySelector<HTMLInputElement>('[data-pui-slider-thumb="single"]') ?? null;
  const startInput = wrap?.querySelector<HTMLInputElement>('[data-pui-slider-thumb="start"]') ?? null;
  const endInput = wrap?.querySelector<HTMLInputElement>('[data-pui-slider-thumb="end"]') ?? null;

  const refInput = singleInput ?? startInput;
  const min = Number(refInput?.min ?? 0);
  const max = Number(refInput?.max ?? 100);
  const step = Number(refInput?.step ?? 1) || 1;

  const syncVisuals = (): void => {
    if (mode === 'range' && startInput && endInput) {
      const a = clampSliderValue(Number(startInput.value), min, max, step);
      const b = clampSliderValue(Number(endInput.value), min, max, step);
      if (track) {
        track.style.setProperty('--pui-range-start', toPct(a, min, max));
        track.style.setProperty('--pui-range-end', toPct(b, min, max));
      }
      startInput.setAttribute('aria-valuetext', formatReadout(a, unit, options?.formatValue));
      endInput.setAttribute('aria-valuetext', formatReadout(b, unit, options?.formatValue));
      if (readout) {
        readout.textContent = `${formatReadout(a, unit, options?.formatValue)} - ${formatReadout(b, unit, options?.formatValue)}`;
      }
    } else if (singleInput) {
      const v = clampSliderValue(Number(singleInput.value), min, max, step);
      singleInput.style.setProperty('--attr-min', String(min));
      singleInput.style.setProperty('--attr-max', String(max));
      singleInput.style.setProperty('--control-value', String(v));
      singleInput.style.setProperty('--slider-progress', toPct(v, min, max));
      const text = formatReadout(v, unit, options?.formatValue);
      singleInput.setAttribute('aria-valuetext', text);
      if (readout) readout.textContent = text;
    }
  };

  const emitChange = (): void => {
    const val = singleInput ? clampSliderValue(Number(singleInput.value), min, max, step) : clampSliderValue(Number(startInput?.value ?? min), min, max, step);
    const r: [number, number] =
      startInput && endInput
        ? normalizeSliderRange([Number(startInput.value), Number(endInput.value)], min, max, step)
        : [val, val];
    options?.onChange?.({ mode, value: val, range: r });
  };

  const onInput = (ev: Event): void => {
    const target = ev.target as HTMLInputElement | null;
    if (mode === 'range' && startInput && endInput) {
      let a = Number(startInput.value);
      let b = Number(endInput.value);
      if (a > b) {
        if (target === startInput) {
          a = b;
          startInput.value = String(a);
        } else {
          b = a;
          endInput.value = String(b);
        }
      }
    }
    syncVisuals();
    emitChange();
  };

  singleInput?.addEventListener('input', onInput);
  startInput?.addEventListener('input', onInput);
  endInput?.addEventListener('input', onInput);
  syncVisuals();

  return {
    getValue: () => (singleInput ? clampSliderValue(Number(singleInput.value), min, max, step) : clampSliderValue(Number(startInput?.value ?? min), min, max, step)),
    setValue(value: number) {
      if (!singleInput) return;
      singleInput.value = String(clampSliderValue(value, min, max, step));
      syncVisuals();
      emitChange();
    },
    getRange: () => {
      if (startInput && endInput) {
        return normalizeSliderRange([Number(startInput.value), Number(endInput.value)], min, max, step);
      }
      const v = clampSliderValue(Number(singleInput?.value ?? min), min, max, step);
      return [v, v];
    },
    setRange(range: [number, number]) {
      if (!startInput || !endInput) return;
      const [a, b] = normalizeSliderRange(range, min, max, step);
      startInput.value = String(a);
      endInput.value = String(b);
      syncVisuals();
      emitChange();
    },
    destroy() {
      singleInput?.removeEventListener('input', onInput);
      startInput?.removeEventListener('input', onInput);
      endInput?.removeEventListener('input', onInput);
    },
  };
}

export class Slider {
  private container: HTMLElement;
  private options: SliderOptions;
  private handle: SliderHandle | null = null;

  constructor(container: HTMLElement, options: SliderOptions) {
    this.container = container;
    this.options = { ...options };
    this.render();
  }

  private render(): void {
    this.handle?.destroy();
    if (typeof document !== 'undefined') injectUiStyles(this.container.getRootNode() as Document | ShadowRoot);
    this.container.innerHTML = renderSliderHtml(this.options, this.options.formatValue);
    this.handle = enhanceSlider(this.container, {
      formatValue: this.options.formatValue,
      onChange: (ev) => {
        this.options.value = ev.value;
        this.options.range = ev.range;
        this.options.onChange?.(ev);
      },
    });
  }

  getValue(): number {
    return this.handle?.getValue() ?? (this.options.value ?? 0);
  }

  setValue(value: number): void {
    this.options.value = value;
    this.handle?.setValue(value);
  }

  getRange(): [number, number] {
    return this.handle?.getRange() ?? (this.options.range ?? [0, 100]);
  }

  setRange(range: [number, number]): void {
    this.options.range = range;
    this.handle?.setRange(range);
  }

  update(nextOptions: Partial<SliderOptions>): void {
    this.options = { ...this.options, ...nextOptions };
    this.render();
  }

  destroy(): void {
    this.handle?.destroy();
    this.handle = null;
    this.container.innerHTML = '';
  }
}

export class SliderElement extends (typeof HTMLElement !== 'undefined' ? HTMLElement : class {} as typeof HTMLElement) {
  static get observedAttributes(): string[] {
    return ['label', 'mode', 'min', 'max', 'step', 'value', 'theme', 'dir', 'config'];
  }
  private _ctrl: Slider | null = null;
  private _opts: SliderOptions | null = null;
  set options(next: SliderOptions) {
    this._opts = next;
    if (this._ctrl) this._ctrl.update(next);
    else if (this.isConnected) this.mount();
  }
  get options(): SliderOptions | null {
    return this._opts;
  }
  connectedCallback(): void {
    this.mount();
  }
  disconnectedCallback(): void {
    if (this._ctrl) {
      this._opts = {
        ...(this._opts ?? { label: 'Slider' }),
        value: this._ctrl.getValue(),
        range: this._ctrl.getRange(),
      };
    }
    this._ctrl?.destroy();
    this._ctrl = null;
  }
  attributeChangedCallback(): void {
    if (this.isConnected) this.mount();
  }
  private mount(): void {
    const rawCfg = this.getAttribute('config');
    const cfg = rawCfg ? parseUiSpec<Partial<UiSliderSpec>>(rawCfg) : null;
    const numAttr = (name: string): number | undefined => {
      const raw = this.getAttribute(name);
      return raw !== null && Number.isFinite(Number(raw)) ? Number(raw) : undefined;
    };
    const opts: SliderOptions = {
      ...(cfg ?? {}),
      ...(this._opts ?? {}),
      label: this._opts?.label ?? cfg?.label ?? this.getAttribute('label') ?? 'Value',
      ...(this.getAttribute('mode') === 'range' || this.getAttribute('mode') === 'single'
        ? { mode: this.getAttribute('mode') as 'single' | 'range' }
        : {}),
      ...(numAttr('min') !== undefined ? { min: numAttr('min') } : {}),
      ...(numAttr('max') !== undefined ? { max: numAttr('max') } : {}),
      ...(numAttr('step') !== undefined ? { step: numAttr('step') } : {}),
      ...(numAttr('value') !== undefined ? { value: numAttr('value') } : {}),
    };
    if (this._ctrl) this._ctrl.update(opts);
    else this._ctrl = new Slider(this, opts);
  }
}

export function registerSliderElement(tagName = 'pallattu-slider'): void {
  if (typeof customElements === 'undefined' || customElements.get(tagName)) return;
  customElements.define(tagName, SliderElement);
}

/** @deprecated Use `Slider` instead. */
export { Slider as PallattuSlider };
/** @deprecated Use `SliderElement` instead. */
export { SliderElement as PallattuSliderElement };
/** @deprecated Use `registerSliderElement` instead. */
export { registerSliderElement as registerPallattuSliderElement };
/** @deprecated Use `SliderOptions` instead. */
export type PallattuSliderOptions = SliderOptions;
/** @deprecated Use `SliderHandle` instead. */
export type PallattuSliderHandle = SliderHandle;
