import { escapeHtml, parseUiSpec, renderAttrs, safeHref, safeId } from './html.js';
import { renderUiIconSvg } from './icons.js';
import { injectUiStyles } from './tokens.js';
import type {
  UiDirection,
  UiStepItemSpec,
  UiStepStatus,
  UiStepperSpec,
  UiTheme,
  UiValidationIssue,
  UiValidationResult,
} from './types.js';

export type {
  UiDirection,
  UiStepItemSpec,
  UiStepStatus,
  UiStepperSpec,
  UiTheme,
  UiValidationIssue,
  UiValidationResult,
} from './types.js';

export interface UiStepSelectEvent {
  id: string;
  index: number;
}

export interface StepperOptions extends UiStepperSpec {
  onStepSelect?: (event: UiStepSelectEvent) => void;
}

export interface StepperHandle {
  setActiveStep: (id: string) => void;
  getActiveId: () => string | null;
  destroy: () => void;
}

export interface StepperElementAttributes {
  theme?: UiTheme;
  dir?: UiDirection;
  'active-id'?: string;
  orientation?: 'horizontal' | 'vertical';
  interactive?: boolean | string;
  config?: string;
}

const VALID_STATUSES = new Set<UiStepStatus>(['completed', 'current', 'upcoming', 'error']);

function isRecord(val: unknown): val is Record<string, unknown> {
  return Boolean(val) && typeof val === 'object' && !Array.isArray(val);
}

/**
 * Validates a stepper specification before rendering or mounting.
 */
export function validateStepperSpec(spec: UiStepperSpec): UiValidationResult {
  const issues: UiValidationIssue[] = [];
  if (!isRecord(spec)) {
    issues.push({ path: 'stepper', code: 'INVALID_OBJECT', message: 'Stepper spec must be an object.' });
    return { valid: false, issues };
  }
  if (spec.orientation !== undefined && spec.orientation !== 'horizontal' && spec.orientation !== 'vertical') {
    issues.push({
      path: 'stepper.orientation',
      code: 'INVALID_ENUM',
      message: 'orientation must be "horizontal" or "vertical".',
    });
  }
  if (spec.theme !== undefined && spec.theme !== 'light' && spec.theme !== 'dark') {
    issues.push({ path: 'stepper.theme', code: 'INVALID_ENUM', message: 'theme must be "light" or "dark".' });
  }
  if (spec.dir !== undefined && spec.dir !== 'ltr' && spec.dir !== 'rtl') {
    issues.push({ path: 'stepper.dir', code: 'INVALID_ENUM', message: 'dir must be "ltr" or "rtl".' });
  }
  if (!Array.isArray(spec.steps) || spec.steps.length === 0) {
    issues.push({ path: 'stepper.steps', code: 'REQUIRED_ARRAY', message: 'steps must be a non-empty array.' });
    return { valid: false, issues };
  }

  const seenIds = new Set<string>();
  spec.steps.forEach((step, idx) => {
    if (!isRecord(step)) {
      issues.push({ path: `stepper.steps[${idx}]`, code: 'INVALID_OBJECT', message: 'Step must be an object.' });
      return;
    }
    if (typeof step.id !== 'string' || !step.id.trim()) {
      issues.push({ path: `stepper.steps[${idx}].id`, code: 'REQUIRED_STRING', message: 'Step id is required.' });
    } else if (seenIds.has(step.id)) {
      issues.push({ path: `stepper.steps[${idx}].id`, code: 'DUPLICATE_ID', message: `Duplicate step id "${step.id}".` });
    } else {
      seenIds.add(step.id);
    }
    if (typeof step.label !== 'string' || !step.label.trim()) {
      issues.push({ path: `stepper.steps[${idx}].label`, code: 'REQUIRED_STRING', message: 'Step label is required.' });
    }
    if (step.status !== undefined && !VALID_STATUSES.has(step.status)) {
      issues.push({ path: `stepper.steps[${idx}].status`, code: 'INVALID_ENUM', message: 'Invalid step status.' });
    }
    if (step.href !== undefined && safeHref(step.href) === null) {
      issues.push({ path: `stepper.steps[${idx}].href`, code: 'UNSAFE_URL', message: 'Unsafe step href URL.' });
    }
  });

  return { valid: issues.length === 0, issues };
}

function resolveStepStatuses(steps: UiStepItemSpec[], activeId?: string): UiStepStatus[] {
  const activeIdx = activeId
    ? steps.findIndex((s) => s.id === activeId)
    : steps.findIndex((s) => s.status === 'current');
  const fallbackIdx = activeIdx >= 0 ? activeIdx : 0;

  return steps.map((step, idx) => {
    if (activeId) {
      if (step.id === activeId) return step.status === 'error' ? 'error' : 'current';
      if (step.status === 'error') return 'error';
      if (idx < fallbackIdx) return 'completed';
      return 'upcoming';
    }
    if (step.status && VALID_STATUSES.has(step.status)) {
      return step.status;
    }
    if (idx < fallbackIdx) return 'completed';
    if (idx === fallbackIdx) return 'current';
    return 'upcoming';
  });
}

function statusSrText(status: UiStepStatus): string {
  if (status === 'completed') return 'Completed';
  if (status === 'current') return 'Current step';
  if (status === 'error') return 'Error';
  return 'Upcoming';
}

function renderStepMarker(status: UiStepStatus, index: number): string {
  if (status === 'completed') {
    return `<span class="pui-step-marker" aria-hidden="true">${renderUiIconSvg('check', 14)}</span>`;
  }
  if (status === 'error') {
    return `<span class="pui-step-marker" aria-hidden="true">${renderUiIconSvg('error', 14)}</span>`;
  }
  return `<span class="pui-step-marker" aria-hidden="true">${index + 1}</span>`;
}

/**
 * Renders SSR-ready, accessible stepper markup with aria-current="step" and non-color status markers.
 */
export function renderStepperHtml(spec: UiStepperSpec): string {
  const steps = Array.isArray(spec.steps) ? spec.steps : [];
  const orientation = spec.orientation === 'vertical' ? 'vertical' : 'horizontal';
  const statuses = resolveStepStatuses(steps, spec.activeId);

  const itemsHtml = steps
    .map((step, idx) => {
      const status = statuses[idx] ?? 'upcoming';
      const isCurrent = status === 'current' || (Boolean(spec.activeId) && step.id === spec.activeId);
      const href = safeHref(step.href);
      const inner =
        `${renderStepMarker(status, idx)}` +
        `<span class="pui-step-text">` +
        `<span class="pui-step-label"><span class="pui-sr-only">${statusSrText(status)}: </span>${escapeHtml(step.label)}</span>` +
        (step.description ? `<span class="pui-step-desc">${escapeHtml(step.description)}</span>` : '') +
        `</span>`;

      let triggerHtml: string;
      if (href && !step.disabled) {
        triggerHtml = `<a${renderAttrs({
          class: 'pui-step-trigger',
          href,
          'data-pui-step-id': step.id,
          'aria-current': isCurrent ? 'step' : undefined,
        })}>${inner}</a>`;
      } else if (spec.interactive) {
        triggerHtml = `<button${renderAttrs({
          type: 'button',
          class: 'pui-step-trigger',
          'data-pui-step-id': step.id,
          disabled: step.disabled ? true : undefined,
          'aria-current': isCurrent ? 'step' : undefined,
        })}>${inner}</button>`;
      } else {
        triggerHtml = `<div${renderAttrs({
          class: 'pui-step-trigger',
          'data-pui-step-id': step.id,
          'aria-current': isCurrent ? 'step' : undefined,
        })}>${inner}</div>`;
      }

      return `<li class="pui-step" data-step-status="${status}" data-pui-step-item="${escapeHtml(step.id)}">${triggerHtml}</li>`;
    })
    .join('');

  return (
    `<nav${renderAttrs({
      id: safeId(spec.id),
      class: `pui-surface pui-stepper pui-stepper--${orientation}`,
      'data-pui-stepper': '',
      'aria-label': spec.ariaLabel ?? 'Progress',
      'data-theme': spec.theme === 'dark' || spec.theme === 'light' ? spec.theme : undefined,
      dir: spec.dir === 'rtl' || spec.dir === 'ltr' ? spec.dir : undefined,
    })}><ol class="pui-stepper-list">${itemsHtml}</ol></nav>`
  );
}

/**
 * Progressively enhances rendered stepper markup for interactive step selection.
 */
export function enhanceStepper(
  root: HTMLElement,
  options?: { onStepSelect?: (event: UiStepSelectEvent) => void },
): StepperHandle {
  const container = root.matches('[data-pui-stepper]')
    ? root
    : (root.querySelector<HTMLElement>('[data-pui-stepper]') ?? root);
  const items = Array.from(container.querySelectorAll<HTMLLIElement>('li.pui-step'));

  let activeId: string | null =
    container.querySelector<HTMLElement>('[aria-current="step"]')?.getAttribute('data-pui-step-id') ??
    items[0]?.getAttribute('data-pui-step-item') ??
    null;

  const setActiveStep = (id: string, emit = false): void => {
    const targetIdx = items.findIndex((li) => li.getAttribute('data-pui-step-item') === id);
    if (targetIdx < 0) return;
    activeId = id;

    items.forEach((li, idx) => {
      const trigger = li.querySelector<HTMLElement>('[data-pui-step-id]');
      const marker = li.querySelector<HTMLElement>('.pui-step-marker');
      const nextStatus: UiStepStatus =
        idx < targetIdx ? 'completed' : idx === targetIdx ? 'current' : 'upcoming';
      li.setAttribute('data-step-status', nextStatus);
      if (trigger) {
        if (idx === targetIdx) {
          trigger.setAttribute('aria-current', 'step');
        } else {
          trigger.removeAttribute('aria-current');
        }
      }
      if (marker) {
        marker.innerHTML = nextStatus === 'completed' ? renderUiIconSvg('check', 14) : String(idx + 1);
      }
    });

    if (emit) {
      options?.onStepSelect?.({ id, index: targetIdx });
    }
  };

  const onClick = (event: MouseEvent): void => {
    const btn = event.target instanceof Element ? event.target.closest<HTMLButtonElement>('button[data-pui-step-id]') : null;
    if (!btn || btn.disabled || !container.contains(btn)) return;
    const id = btn.getAttribute('data-pui-step-id');
    if (id) setActiveStep(id, true);
  };

  container.addEventListener('click', onClick);

  return {
    setActiveStep: (id: string) => setActiveStep(id, true),
    getActiveId: () => activeId,
    destroy: () => {
      container.removeEventListener('click', onClick);
    },
  };
}

/**
 * Interactive stepper controller wrapping SSR progress markup.
 */
export class Stepper {
  private readonly container: HTMLElement;
  private options: StepperOptions;
  private handle: StepperHandle | null = null;

  constructor(container: HTMLElement, options: StepperOptions) {
    this.container = container;
    this.options = options;
    this.mount();
  }

  private mount(): void {
    injectUiStyles(this.container.ownerDocument);
    this.handle?.destroy();
    this.container.innerHTML = renderStepperHtml(this.options);
    this.handle = enhanceStepper(this.container, {
      onStepSelect: (ev) => {
        this.options = { ...this.options, activeId: ev.id };
        this.options.onStepSelect?.(ev);
      },
    });
  }

  getActiveId(): string | null {
    return this.handle?.getActiveId() ?? null;
  }

  setActiveStep(id: string): void {
    this.options = { ...this.options, activeId: id };
    this.mount();
    const stepIdx = this.options.steps.findIndex((s) => s.id === id);
    if (stepIdx >= 0) {
      this.options.onStepSelect?.({ id, index: stepIdx });
    }
  }

  update(nextOptions: Partial<StepperOptions>): void {
    const activeId = nextOptions.activeId ?? this.getActiveId() ?? undefined;
    this.options = { ...this.options, ...nextOptions, activeId };
    this.mount();
  }

  destroy(): void {
    this.handle?.destroy();
    this.handle = null;
    this.container.innerHTML = '';
  }
}

const BaseElement: typeof HTMLElement =
  typeof HTMLElement !== 'undefined' ? HTMLElement : (class {} as typeof HTMLElement);

function parseBoolAttr(raw: string | null): boolean | undefined {
  if (raw === null) return undefined;
  const trimmed = raw.trim().toLowerCase();
  if (trimmed === '' || trimmed === 'true' || trimmed === '1') return true;
  if (trimmed === 'false' || trimmed === '0') return false;
  return undefined;
}

/**
 * SSR-safe Custom Element wrapper for Stepper (<pallattu-stepper>).
 */
export class StepperElement extends BaseElement {
  static observedAttributes = ['theme', 'dir', 'active-id', 'orientation', 'interactive', 'config'];

  private _stepper: Stepper | null = null;
  private _options: Partial<StepperOptions> | undefined;
  private _activeId: string | undefined;
  private _orientation: 'horizontal' | 'vertical' | undefined;
  private _interactive: boolean | undefined;
  private _theme: UiTheme | undefined;
  private _dir: UiDirection | undefined;
  private _snapshotActiveId: string | null = null;

  get stepper(): Stepper | null {
    return this._stepper;
  }

  get options(): Partial<StepperOptions> | undefined {
    return this._options;
  }

  set options(value: Partial<StepperOptions> | undefined) {
    this._options = value;
    if (this.isConnected) this.mount();
  }

  connectedCallback(): void {
    this.mount();
  }

  disconnectedCallback(): void {
    if (this._stepper) {
      this._snapshotActiveId = this._stepper.getActiveId();
      this._stepper.destroy();
      this._stepper = null;
    }
  }

  attributeChangedCallback(name: string, _oldValue: string | null, newValue: string | null): void {
    if (name === 'theme') {
      this._theme = newValue === 'dark' || newValue === 'light' ? newValue : undefined;
    } else if (name === 'dir') {
      this._dir = newValue === 'rtl' || newValue === 'ltr' ? newValue : undefined;
    } else if (name === 'active-id') {
      this._activeId = newValue ?? undefined;
    } else if (name === 'orientation') {
      this._orientation = newValue === 'vertical' || newValue === 'horizontal' ? newValue : undefined;
    } else if (name === 'interactive') {
      this._interactive = parseBoolAttr(newValue);
    } else if (name === 'config' && newValue) {
      this._options = parseUiSpec<Partial<StepperOptions>>(newValue);
    }
    if (this.isConnected) {
      this.mount();
    }
  }

  private resolveOptions(): StepperOptions | null {
    let base: Partial<StepperOptions> = this._options ? { ...this._options } : {};
    if (!base.steps) {
      const attrConfig = this.getAttribute('config');
      const scriptEl = this.querySelector('script[type="application/json"]');
      const raw = attrConfig ?? scriptEl?.textContent?.trim();
      if (raw) {
        base = { ...parseUiSpec<Partial<StepperOptions>>(raw), ...base };
      }
    }
    if (!Array.isArray(base.steps) || base.steps.length === 0) return null;

    return {
      ...base,
      steps: base.steps,
      activeId: this._snapshotActiveId ?? this._activeId ?? base.activeId,
      orientation: this._orientation ?? base.orientation,
      interactive: this._interactive ?? base.interactive,
      theme: this._theme ?? base.theme,
      dir: this._dir ?? base.dir,
      onStepSelect: (event) => {
        base.onStepSelect?.(event);
        this.dispatchEvent(
          new CustomEvent<UiStepSelectEvent>('pui-step-select', {
            detail: event,
            bubbles: true,
            composed: true,
          }),
        );
      },
    };
  }

  private mount(): void {
    const resolved = this.resolveOptions();
    if (!resolved) return;
    this._stepper?.destroy();
    this._stepper = new Stepper(this, resolved);
    this._snapshotActiveId = null;
  }
}

/**
 * Registers the <pallattu-stepper> Custom Element when running in a browser environment.
 */
export function registerStepperElement(tagName = 'pallattu-stepper'): void {
  if (typeof customElements === 'undefined') return;
  if (!customElements.get(tagName)) {
    customElements.define(tagName, StepperElement);
  }
}

/** @deprecated Use `Stepper` instead. */
export { Stepper as PallattuStepper };
/** @deprecated Use `StepperElement` instead. */
export { StepperElement as PallattuStepperElement };
/** @deprecated Use `registerStepperElement` instead. */
export { registerStepperElement as registerPallattuStepperElement };
/** @deprecated Use `StepperOptions` instead. */
export type PallattuStepperOptions = StepperOptions;
/** @deprecated Use `StepperHandle` instead. */
export type PallattuStepperHandle = StepperHandle;
/** @deprecated Use `StepperElementAttributes` instead. */
export type PallattuStepperElementAttributes = StepperElementAttributes;
