import { escapeHtml, parseUiSpec, renderAttrs, safeHref, safeId } from './html.js';
import { injectUiStyles } from './tokens.js';
import type {
  UiDirection,
  UiOtpInputSpec,
  UiTheme,
  UiValidationIssue,
  UiValidationResult,
} from './types.js';

export type {
  UiDirection,
  UiOtpInputSpec,
  UiTheme,
  UiValidationIssue,
  UiValidationResult,
} from './types.js';

export interface UiOtpChangeEvent {
  value: string;
  complete: boolean;
}

export interface OtpInputOptions extends UiOtpInputSpec {
  onChange?: (event: UiOtpChangeEvent) => void;
  onComplete?: (code: string) => void;
  onSubmit?: (code: string) => void;
}

export interface OtpInputHandle {
  getValue: () => string;
  setValue: (value: string) => void;
  clear: () => void;
  destroy: () => void;
}

export interface OtpInputElementAttributes {
  label?: string;
  length?: number | string;
  hint?: string;
  theme?: UiTheme;
  dir?: UiDirection;
  config?: string;
}

let otpCounter = 0;

function isRecord(val: unknown): val is Record<string, unknown> {
  return Boolean(val) && typeof val === 'object' && !Array.isArray(val);
}

/**
 * Normalizes OTP input text by stripping disallowed characters and truncating to maxLength.
 */
export function normalizeOtpValue(raw: string, maxLength = 6, alphanumeric = false): string {
  const safeLen = Math.max(1, Math.min(12, Math.round(maxLength)));
  const cleaned = alphanumeric
    ? raw.replace(/[^a-zA-Z0-9]/g, '').toUpperCase()
    : raw.replace(/\D/g, '');
  return cleaned.slice(0, safeLen);
}

/**
 * Validates an OTP input specification before rendering or mounting.
 */
export function validateOtpInputSpec(spec: UiOtpInputSpec): UiValidationResult {
  const issues: UiValidationIssue[] = [];
  if (!isRecord(spec)) {
    issues.push({ path: 'otp', code: 'INVALID_OBJECT', message: 'OTP spec must be an object.' });
    return { valid: false, issues };
  }
  if (typeof spec.label !== 'string' || !spec.label.trim()) {
    issues.push({ path: 'otp.label', code: 'REQUIRED_STRING', message: 'OTP label is required.' });
  }
  if (spec.length !== undefined && (typeof spec.length !== 'number' || !Number.isInteger(spec.length) || spec.length < 4 || spec.length > 12)) {
    issues.push({ path: 'otp.length', code: 'INVALID_NUMBER', message: 'length must be an integer between 4 and 12.' });
  }
  if (spec.formAction !== undefined && safeHref(spec.formAction) === null) {
    issues.push({ path: 'otp.formAction', code: 'UNSAFE_URL', message: 'Unsafe formAction URL.' });
  }
  if (spec.theme !== undefined && spec.theme !== 'light' && spec.theme !== 'dark') {
    issues.push({ path: 'otp.theme', code: 'INVALID_ENUM', message: 'theme must be "light" or "dark".' });
  }
  if (spec.dir !== undefined && spec.dir !== 'ltr' && spec.dir !== 'rtl') {
    issues.push({ path: 'otp.dir', code: 'INVALID_ENUM', message: 'dir must be "ltr" or "rtl".' });
  }
  return { valid: issues.length === 0, issues };
}

/**
 * Renders a semantic single-input SMS OTP form with autocomplete="one-time-code" and hint placed above the field.
 */
export function renderOtpInputHtml(spec: UiOtpInputSpec): string {
  const baseId = safeId(spec.id) ?? `pui-otp-${++otpCounter}`;
  const inputId = `${baseId}-input`;
  const hintId = `${baseId}-hint`;
  const length = typeof spec.length === 'number' && spec.length >= 4 && spec.length <= 12 ? Math.round(spec.length) : 6;
  const alphanumeric = Boolean(spec.alphanumeric);
  const hintText = spec.hint ?? `Enter the ${length}-${alphanumeric ? 'character' : 'digit'} verification code.`;
  const value = spec.value ? normalizeOtpValue(spec.value, length, alphanumeric) : '';
  const formAction = spec.formAction ? safeHref(spec.formAction) : null;
  const submitBtnHtml = spec.submitLabel
    ? `<button${renderAttrs({
        type: 'submit',
        class: 'pui-btn pui-btn--primary',
        disabled: spec.disabled ? true : undefined,
      })}>${escapeHtml(spec.submitLabel)}</button>`
    : '';

  return (
    `<form${renderAttrs({
      id: baseId,
      class: 'pui-surface pui-otp-form',
      action: formAction ?? undefined,
      method: formAction ? 'post' : undefined,
      'data-theme': spec.theme,
      dir: spec.dir,
      'data-pui-otp': 'true',
      'data-pui-otp-length': String(length),
      'data-pui-otp-alpha': alphanumeric ? 'true' : 'false',
    })}>` +
    `<label for="${inputId}" class="pui-otp-label">${escapeHtml(spec.label)}</label>` +
    `<p id="${hintId}" class="pui-otp-hint">${escapeHtml(hintText)}</p>` +
    `<div class="pui-otp-row">` +
    `<input${renderAttrs({
      id: inputId,
      name: spec.name ?? 'otp',
      type: 'text',
      class: 'pui-otp-input',
      inputmode: alphanumeric ? 'text' : 'numeric',
      autocomplete: 'one-time-code',
      pattern: alphanumeric ? `[A-Za-z0-9]{${length}}` : `\\d{${length}}`,
      maxlength: String(length),
      value,
      disabled: spec.disabled ? true : undefined,
      required: spec.required !== false ? true : undefined,
      'aria-describedby': hintId,
      'data-pui-otp-input': 'true',
    })} />` +
    `${submitBtnHtml}</div>` +
    `<span class="pui-sr-only" role="status" aria-live="polite" data-pui-otp-live="true"></span>` +
    `</form>`
  );
}

/**
 * Progressively enhances a rendered OTP input with digit normalization, completion detection, and optional WebOTP.
 */
export function enhanceOtpInput(
  root: HTMLElement,
  options?: {
    webOtp?: boolean;
    onChange?: (event: UiOtpChangeEvent) => void;
    onComplete?: (code: string) => void;
    onSubmit?: (code: string) => void;
  },
): OtpInputHandle {
  const form = root.matches('[data-pui-otp]') ? root : root.querySelector<HTMLFormElement>('[data-pui-otp]');
  const input = form?.querySelector<HTMLInputElement>('[data-pui-otp-input]') ?? null;
  const live = form?.querySelector<HTMLElement>('[data-pui-otp-live]') ?? null;
  const length = Number(form?.getAttribute('data-pui-otp-length') ?? 6) || 6;
  const alphanumeric = form?.getAttribute('data-pui-otp-alpha') === 'true';

  let abortCtrl: AbortController | null = null;
  const stopWebOtp = (): void => {
    abortCtrl?.abort();
    abortCtrl = null;
  };

  if (options?.webOtp && typeof window !== 'undefined' && 'OTPCredential' in window && typeof AbortController !== 'undefined') {
    abortCtrl = new AbortController();
    const creds = navigator.credentials as unknown as {
      get: (opts: { otp: { transport: string[] }; signal: AbortSignal }) => Promise<{ code?: string } | null>;
    };
    creds
      ?.get?.({ otp: { transport: ['sms'] }, signal: abortCtrl.signal })
      .then((cred) => {
        if (!cred?.code || !input) return;
        input.value = normalizeOtpValue(cred.code, length, alphanumeric);
        options.onChange?.({ value: input.value, complete: input.value.length === length });
        if (input.value.length === length) options.onComplete?.(input.value);
      })
      .catch(() => {
        // Expected on abort or dismissal
      });
  }

  const syncValue = (raw: string, notify: boolean): void => {
    if (!input) return;
    const normalized = normalizeOtpValue(raw, length, alphanumeric);
    if (input.value !== normalized) input.value = normalized;
    const complete = normalized.length === length;
    if (complete && live) live.textContent = `${length}-character verification code entered`;
    if (notify) {
      options?.onChange?.({ value: normalized, complete });
      if (complete) options?.onComplete?.(normalized);
    }
  };

  const onInput = (): void => {
    if (!input) return;
    syncValue(input.value, true);
  };

  const onSubmit = (ev: SubmitEvent): void => {
    stopWebOtp();
    if (!form?.getAttribute('action')) {
      ev.preventDefault();
    }
    const code = normalizeOtpValue(input?.value ?? '', length, alphanumeric);
    options?.onSubmit?.(code);
  };

  input?.addEventListener('input', onInput);
  form?.addEventListener('submit', onSubmit);

  return {
    getValue: () => normalizeOtpValue(input?.value ?? '', length, alphanumeric),
    setValue: (val) => syncValue(val, true),
    clear: () => syncValue('', true),
    destroy() {
      stopWebOtp();
      input?.removeEventListener('input', onInput);
      form?.removeEventListener('submit', onSubmit);
    },
  };
}

/**
 * Interactive controller wrapping SSR single-input SMS OTP verification forms.
 */
export class OtpInput {
  private container: HTMLElement;
  private options: OtpInputOptions;
  private handle: OtpInputHandle | null = null;

  constructor(container: HTMLElement | string, options: OtpInputOptions) {
    const el = typeof container === 'string' ? document.querySelector<HTMLElement>(container) : container;
    if (!el) throw new Error('OtpInput: container element not found.');
    this.container = el;
    this.options = { ...options };
    this.render();
  }

  private render(): void {
    this.handle?.destroy();
    if (typeof document !== 'undefined') injectUiStyles(this.container.getRootNode() as Document | ShadowRoot);
    this.container.innerHTML = renderOtpInputHtml(this.options);
    this.handle = enhanceOtpInput(this.container, {
      webOtp: this.options.webOtp,
      onChange: this.options.onChange,
      onComplete: this.options.onComplete,
      onSubmit: this.options.onSubmit,
    });
  }

  getValue(): string {
    return this.handle ? this.handle.getValue() : '';
  }

  setValue(value: string): void {
    this.options.value = value;
    this.handle?.setValue(value);
  }

  clear(): void {
    this.options.value = '';
    this.handle?.clear();
  }

  update(nextOptions: Partial<OtpInputOptions>): void {
    this.options = { ...this.options, ...nextOptions };
    this.render();
  }

  destroy(): void {
    this.handle?.destroy();
    this.handle = null;
    this.container.innerHTML = '';
  }
}

export class OtpInputElement extends (typeof HTMLElement !== 'undefined' ? HTMLElement : class {} as typeof HTMLElement) {
  static get observedAttributes(): string[] {
    return ['label', 'length', 'hint', 'theme', 'dir', 'config'];
  }
  private _ctrl: OtpInput | null = null;
  private _opts: OtpInputOptions | null = null;
  set options(next: OtpInputOptions) {
    this._opts = next;
    if (this._ctrl) this._ctrl.update(next);
    else if (this.isConnected) this.mount();
  }
  get options(): OtpInputOptions | null {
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
    const cfg = rawCfg ? parseUiSpec<Partial<UiOtpInputSpec>>(rawCfg) : null;
    const lenAttr = this.getAttribute('length');
    const opts: OtpInputOptions = {
      ...(cfg ?? {}),
      ...(this._opts ?? {}),
      label: this._opts?.label ?? cfg?.label ?? this.getAttribute('label') ?? 'Verification code',
      ...(lenAttr !== null ? { length: Number(lenAttr) } : {}),
      ...(this.getAttribute('hint') ? { hint: this.getAttribute('hint')! } : {}),
    };
    if (this._ctrl) this._ctrl.update(opts);
    else this._ctrl = new OtpInput(this, opts);
  }
}

export function registerOtpInputElement(tagName = 'pallattu-otp-input'): void {
  if (typeof customElements === 'undefined' || customElements.get(tagName)) return;
  customElements.define(tagName, OtpInputElement);
}

/** @deprecated Use `OtpInput` instead. */
export { OtpInput as PallattuOtpInput };
/** @deprecated Use `OtpInputElement` instead. */
export { OtpInputElement as PallattuOtpInputElement };
/** @deprecated Use `registerOtpInputElement` instead. */
export { registerOtpInputElement as registerPallattuOtpInputElement };
/** @deprecated Use `OtpInputOptions` instead. */
export type PallattuOtpInputOptions = OtpInputOptions;
/** @deprecated Use `OtpInputHandle` instead. */
export type PallattuOtpInputHandle = OtpInputHandle;
/** @deprecated Use `OtpInputElementAttributes` instead. */
export type PallattuOtpInputElementAttributes = OtpInputElementAttributes;
