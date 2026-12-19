import { escapeHtml, parseUiSpec, renderAttrs } from './html.js';
import { renderUiIconSvg } from './icons.js';
import { injectUiStyles } from './tokens.js';
import type {
  UiDirection,
  UiSplitOrientation,
  UiSplitPaneSpec,
  UiTheme,
  UiValidationIssue,
  UiValidationResult,
} from './types.js';

export type { UiSplitOrientation, UiSplitPaneSpec } from './types.js';

export interface UiSplitResizeEvent {
  ratio: number;
  percent: number;
}

export interface SplitPaneOptions extends UiSplitPaneSpec {
  onResize?: (detail: UiSplitResizeEvent) => void;
}

export interface SplitPaneElementAttributes {
  theme?: UiTheme;
  dir?: UiDirection;
  orientation?: UiSplitOrientation;
  'initial-ratio'?: string;
  'storage-key'?: string;
  config?: string;
}

function isRecord(val: unknown): val is Record<string, unknown> {
  return Boolean(val) && typeof val === 'object' && !Array.isArray(val);
}

/**
 * Clamps a split ratio safely into [minRatio, maxRatio].
 */
export function clampSplitRatio(ratio: number, minRatio = 0.15, maxRatio = 0.85): number {
  const safeMin = Number.isFinite(minRatio) ? Math.max(0.05, Math.min(0.9, minRatio)) : 0.15;
  const safeMax = Number.isFinite(maxRatio) ? Math.max(safeMin, Math.min(0.95, maxRatio)) : 0.85;
  if (!Number.isFinite(ratio)) return Math.min(safeMax, Math.max(safeMin, 0.5));
  return Math.min(safeMax, Math.max(safeMin, Math.round(ratio * 1000) / 1000));
}

/**
 * Steps a split ratio by signed delta while respecting bounds.
 */
export function stepSplitRatio(
  current: number,
  delta: number,
  minRatio = 0.15,
  maxRatio = 0.85,
): number {
  return clampSplitRatio(current + delta, minRatio, maxRatio);
}

/**
 * Validates a UiSplitPaneSpec structurally without DOM access.
 */
export function validateSplitPaneSpec(spec: unknown): UiValidationResult {
  const issues: UiValidationIssue[] = [];
  if (!isRecord(spec)) {
    return {
      valid: false,
      issues: [{ path: '', code: 'INVALID_SPEC', message: 'Split-pane spec must be an object.' }],
    };
  }
  if (spec.orientation !== undefined && spec.orientation !== 'horizontal' && spec.orientation !== 'vertical') {
    issues.push({
      path: 'orientation',
      code: 'INVALID_ENUM',
      message: 'orientation must be "horizontal" or "vertical".',
    });
  }
  for (const key of ['initialRatio', 'minRatio', 'maxRatio'] as const) {
    const val = spec[key];
    if (val !== undefined && (typeof val !== 'number' || !Number.isFinite(val) || val < 0 || val > 1)) {
      issues.push({
        path: key,
        code: 'INVALID_RANGE',
        message: `${key} must be a number between 0 and 1.`,
      });
    }
  }
  if (
    typeof spec.minRatio === 'number' &&
    typeof spec.maxRatio === 'number' &&
    spec.minRatio > spec.maxRatio
  ) {
    issues.push({
      path: 'minRatio',
      code: 'INVALID_RANGE',
      message: 'minRatio cannot exceed maxRatio.',
    });
  }
  return { valid: issues.length === 0, issues };
}

function readStoredRatio(storageKey?: string): number | null {
  if (!storageKey || typeof localStorage === 'undefined') return null;
  try {
    const raw = localStorage.getItem(storageKey);
    if (!raw) return null;
    const num = Number.parseFloat(raw);
    return Number.isFinite(num) ? num : null;
  } catch {
    return null;
  }
}

function writeStoredRatio(storageKey: string | undefined, ratio: number): void {
  if (!storageKey || typeof localStorage === 'undefined') return;
  try {
    localStorage.setItem(storageKey, String(ratio));
  } catch {
    // Ignore storage quota or private browsing errors
  }
}

/**
 * Renders SSR-first, accessible two-pane layout with ARIA separator semantics.
 */
export function renderSplitPaneHtml(
  spec: UiSplitPaneSpec,
  announcement = '',
): string {
  const orientation: UiSplitOrientation = spec.orientation === 'vertical' ? 'vertical' : 'horizontal';
  const minRatio = spec.minRatio ?? 0.15;
  const maxRatio = spec.maxRatio ?? 0.85;
  const ratio = clampSplitRatio(spec.initialRatio ?? 0.5, minRatio, maxRatio);
  const percent = Math.round(ratio * 100);
  const minPercent = Math.round(minRatio * 100);
  const maxPercent = Math.round(maxRatio * 100);
  const separatorAriaOrientation = orientation === 'horizontal' ? 'vertical' : 'horizontal';
  const styleParts = [`--pui-split-ratio: ${percent}%`];
  if (typeof spec.minHeight === 'number' && Number.isFinite(spec.minHeight) && spec.minHeight > 0) {
    styleParts.push(`min-height: ${Math.round(spec.minHeight)}px`);
  }

  const primaryHeader = spec.primaryTitle
    ? `<div class="pui-split-pane-header"><span>${escapeHtml(spec.primaryTitle)}</span><span>${percent}%</span></div>`
    : '';
  const secondaryHeader = spec.secondaryTitle
    ? `<div class="pui-split-pane-header"><span>${escapeHtml(spec.secondaryTitle)}</span><span>${100 - percent}%</span></div>`
    : '';

  const primaryBody = spec.primaryHtml ?? `<p style="margin:0;">${escapeHtml(spec.primaryText ?? '')}</p>`;
  const secondaryBody = spec.secondaryHtml ?? `<p style="margin:0;">${escapeHtml(spec.secondaryText ?? '')}</p>`;

  return (
    `<div${renderAttrs({
      id: spec.id,
      class: `pui-surface pui-split pui-split--${orientation}`,
      style: styleParts.join('; '),
      'data-pui-split': 'true',
      'data-pui-split-orientation': orientation,
      'data-theme': spec.theme,
      dir: spec.dir,
      'aria-label': spec.ariaLabel ?? 'Split pane workbench',
    })}>` +
    `<section class="pui-split-pane" data-pui-split-pane="primary">${primaryHeader}<div class="pui-split-pane-body">${primaryBody}</div></section>` +
    `<div${renderAttrs({
      role: 'separator',
      tabindex: '0',
      class: 'pui-split-handle',
      'data-pui-split-handle': 'true',
      'aria-orientation': separatorAriaOrientation,
      'aria-valuenow': String(percent),
      'aria-valuemin': String(minPercent),
      'aria-valuemax': String(maxPercent),
      'aria-label': `Resize ${spec.primaryTitle ?? 'primary'} and ${spec.secondaryTitle ?? 'secondary'} panes`,
    })}>${renderUiIconSvg('grip', 12)}</div>` +
    `<section class="pui-split-pane" data-pui-split-pane="secondary">${secondaryHeader}<div class="pui-split-pane-body">${secondaryBody}</div></section>` +
    `<div class="pui-sr-only" aria-live="polite" data-pui-split-live>${escapeHtml(announcement)}</div>` +
    `</div>`
  );
}

/**
 * Interactive controller for @pallattu/ui/split-pane with pointer dragging,
 * keyboard resizing, optional collapse toggle, and persisted split ratio.
 */
export class SplitPane {
  private container: HTMLElement;
  private options: SplitPaneOptions;
  private ratio: number;
  private preCollapseRatio: number | null = null;
  private draggingPointerId: number | null = null;
  private destroyed = false;

  private readonly onPointerDownBound = (e: PointerEvent): void => {
    this.handlePointerDown(e);
  };
  private readonly onPointerMoveBound = (e: PointerEvent): void => {
    this.handlePointerMove(e);
  };
  private readonly onPointerUpBound = (e: PointerEvent): void => {
    this.handlePointerUp(e);
  };
  private readonly onKeyDownBound = (e: KeyboardEvent): void => {
    this.handleKeyDown(e);
  };

  constructor(target: HTMLElement | string, options: SplitPaneOptions) {
    const el = typeof target === 'string' ? document.querySelector<HTMLElement>(target) : target;
    if (!el) throw new Error('SplitPane target element not found.');
    this.container = el;
    this.options = { ...options };
    const stored = readStoredRatio(this.options.storageKey);
    const minRatio = this.options.minRatio ?? 0.15;
    const maxRatio = this.options.maxRatio ?? 0.85;
    this.ratio = clampSplitRatio(stored ?? this.options.initialRatio ?? 0.5, minRatio, maxRatio);

    injectUiStyles(this.container.getRootNode() as Document | ShadowRoot);
    this.container.addEventListener('pointerdown', this.onPointerDownBound);
    this.container.addEventListener('pointermove', this.onPointerMoveBound);
    this.container.addEventListener('pointerup', this.onPointerUpBound);
    this.container.addEventListener('pointercancel', this.onPointerUpBound);
    this.container.addEventListener('keydown', this.onKeyDownBound);
    this.mount();
  }

  private getSplitRoot(): HTMLElement | null {
    return this.container.querySelector<HTMLElement>('[data-pui-split]');
  }

  private getHandle(): HTMLElement | null {
    return this.container.querySelector<HTMLElement>('[data-pui-split-handle]');
  }

  private isRtl(): boolean {
    if (this.options.dir === 'rtl') return true;
    const root = this.getSplitRoot();
    return root ? getComputedStyle(root).direction === 'rtl' : false;
  }

  private syncDomRatio(announce = false): void {
    const root = this.getSplitRoot();
    const handle = this.getHandle();
    const percent = Math.round(this.ratio * 100);
    if (root) {
      root.style.setProperty('--pui-split-ratio', `${percent}%`);
    }
    if (handle) {
      handle.setAttribute('aria-valuenow', String(percent));
    }
    const headers = this.container.querySelectorAll<HTMLElement>('.pui-split-pane-header span:last-child');
    if (headers[0] && this.options.primaryTitle) headers[0].textContent = `${percent}%`;
    if (headers[1] && this.options.secondaryTitle) headers[1].textContent = `${100 - percent}%`;

    const liveEl = this.container.querySelector<HTMLElement>('[data-pui-split-live]');
    if (liveEl && announce) {
      liveEl.textContent = `Primary pane resized to ${percent} percent`;
    }
  }

  private mount(): void {
    if (this.destroyed) return;
    this.container.innerHTML = renderSplitPaneHtml({
      ...this.options,
      initialRatio: this.ratio,
    });
  }

  private handlePointerDown(e: PointerEvent): void {
    const target = e.target as HTMLElement | null;
    const handle = target?.closest<HTMLElement>('[data-pui-split-handle]');
    if (!handle || e.button > 0) return;
    e.preventDefault();
    this.draggingPointerId = e.pointerId;
    if (typeof handle.setPointerCapture === 'function') {
      try {
        handle.setPointerCapture(e.pointerId);
      } catch {
        // Ignore synthetic pointer events without active pointer capture support
      }
    }
    handle.focus();
  }

  private handlePointerMove(e: PointerEvent): void {
    if (this.draggingPointerId !== e.pointerId) return;
    const root = this.getSplitRoot();
    if (!root) return;
    const rect = root.getBoundingClientRect();
    const orientation = this.options.orientation === 'vertical' ? 'vertical' : 'horizontal';
    let raw = 0.5;
    if (orientation === 'horizontal') {
      if (rect.width <= 0) return;
      raw = (e.clientX - rect.left) / rect.width;
      if (this.isRtl()) raw = 1 - raw;
    } else {
      if (rect.height <= 0) return;
      raw = (e.clientY - rect.top) / rect.height;
    }
    this.setRatio(raw, false);
  }

  private handlePointerUp(e: PointerEvent): void {
    if (this.draggingPointerId !== e.pointerId) return;
    this.draggingPointerId = null;
    const handle = this.getHandle();
    if (handle && typeof handle.releasePointerCapture === 'function') {
      try {
        if (handle.hasPointerCapture?.(e.pointerId)) {
          handle.releasePointerCapture(e.pointerId);
        }
      } catch {
        // Ignore
      }
    }
    this.syncDomRatio(true);
  }

  private handleKeyDown(e: KeyboardEvent): void {
    const target = e.target as HTMLElement | null;
    if (!target?.matches('[data-pui-split-handle]') || e.defaultPrevented) return;

    const orientation = this.options.orientation === 'vertical' ? 'vertical' : 'horizontal';
    const minRatio = this.options.minRatio ?? 0.15;
    const maxRatio = this.options.maxRatio ?? 0.85;
    const step = e.shiftKey ? (this.options.largeStep ?? 0.1) : (this.options.step ?? 0.04);
    const rtl = this.isRtl();

    if (orientation === 'horizontal' && (e.key === 'ArrowLeft' || e.key === 'ArrowRight')) {
      e.preventDefault();
      const dir = e.key === 'ArrowRight' ? (rtl ? -1 : 1) : (rtl ? 1 : -1);
      this.setRatio(stepSplitRatio(this.ratio, dir * step, minRatio, maxRatio), true);
      return;
    }
    if (orientation === 'vertical' && (e.key === 'ArrowUp' || e.key === 'ArrowDown')) {
      e.preventDefault();
      const dir = e.key === 'ArrowDown' ? 1 : -1;
      this.setRatio(stepSplitRatio(this.ratio, dir * step, minRatio, maxRatio), true);
      return;
    }
    if (e.key === 'Home') {
      e.preventDefault();
      this.setRatio(minRatio, true);
      return;
    }
    if (e.key === 'End') {
      e.preventDefault();
      this.setRatio(maxRatio, true);
      return;
    }
    if (e.key === 'Enter' && this.options.collapsible) {
      e.preventDefault();
      if (this.ratio > minRatio + 0.01) {
        this.preCollapseRatio = this.ratio;
        this.setRatio(minRatio, true);
      } else {
        const restore = this.preCollapseRatio ?? this.options.initialRatio ?? 0.5;
        this.preCollapseRatio = null;
        this.setRatio(restore, true);
      }
    }
  }

  /**
   * Sets and persists the split ratio cleanly.
   */
  public setRatio(ratio: number, announce = true): void {
    const minRatio = this.options.minRatio ?? 0.15;
    const maxRatio = this.options.maxRatio ?? 0.85;
    const clamped = clampSplitRatio(ratio, minRatio, maxRatio);
    if (clamped === this.ratio) return;
    this.ratio = clamped;
    writeStoredRatio(this.options.storageKey, clamped);
    this.syncDomRatio(announce);
    this.options.onResize?.({ ratio: clamped, percent: Math.round(clamped * 100) });
  }

  /**
   * Returns current ratio (0..1).
   */
  public getRatio(): number {
    return this.ratio;
  }

  /**
   * Resets split ratio back to initialRatio (default 0.5).
   */
  public reset(): void {
    this.setRatio(this.options.initialRatio ?? 0.5, true);
  }

  /**
   * Updates split-pane options and re-mounts.
   */
  public update(next: Partial<SplitPaneOptions>): void {
    this.options = { ...this.options, ...next };
    if (next.initialRatio !== undefined) {
      const minRatio = this.options.minRatio ?? 0.15;
      const maxRatio = this.options.maxRatio ?? 0.85;
      this.ratio = clampSplitRatio(next.initialRatio, minRatio, maxRatio);
    }
    this.mount();
  }

  /**
   * Detaches listeners and marks controller destroyed.
   */
  public destroy(): void {
    this.destroyed = true;
    this.container.removeEventListener('pointerdown', this.onPointerDownBound);
    this.container.removeEventListener('pointermove', this.onPointerMoveBound);
    this.container.removeEventListener('pointerup', this.onPointerUpBound);
    this.container.removeEventListener('pointercancel', this.onPointerUpBound);
    this.container.removeEventListener('keydown', this.onKeyDownBound);
  }
}

const SsrSafeHTMLElement: typeof HTMLElement =
  typeof HTMLElement !== 'undefined' ? HTMLElement : (class {} as typeof HTMLElement);

/**
 * Custom Element wrapper `<pallattu-split-pane>` supporting attributes, `.options`, and reconnect persistence.
 */
export class SplitPaneElement extends SsrSafeHTMLElement {
  static get observedAttributes(): string[] {
    return ['theme', 'dir', 'orientation', 'initial-ratio', 'storage-key', 'config'];
  }

  private _options: SplitPaneOptions = {};
  private _controller: SplitPane | null = null;
  private _preservedRatio: number | null = null;

  public get options(): SplitPaneOptions {
    return this._options;
  }

  public set options(value: SplitPaneOptions) {
    this._options = value;
    this._preservedRatio = null;
    if (this.isConnected) {
      this.mountController(false);
    }
  }

  public connectedCallback(): void {
    injectUiStyles();
    this.mountController(false);
  }

  public disconnectedCallback(): void {
    if (this._controller) {
      this._preservedRatio = this._controller.getRatio();
      this._controller.destroy();
      this._controller = null;
    }
  }

  public attributeChangedCallback(name: string): void {
    if (this.isConnected) {
      if (name === 'config') {
        this._preservedRatio = null;
        this.mountController(false);
      } else {
        this.mountController(true);
      }
    }
  }

  private readSpecFromAttributes(): SplitPaneOptions {
    const rawConfig = this.getAttribute('config');
    let parsed: UiSplitPaneSpec = {};
    if (rawConfig) {
      const candidate = parseUiSpec<UiSplitPaneSpec>(rawConfig);
      if (candidate) parsed = candidate;
    }

    const theme = this.getAttribute('theme');
    const dir = this.getAttribute('dir');
    const orientation = this.getAttribute('orientation');
    const initialAttr = this.getAttribute('initial-ratio');
    const storageKey = this.getAttribute('storage-key');
    const hasCustomOptions =
      Object.keys(this._options).length > 0;
    const base = hasCustomOptions ? this._options : parsed;

    const attrRatio = initialAttr !== null ? Number.parseFloat(initialAttr) : Number.NaN;

    return {
      ...base,
      theme: theme === 'light' || theme === 'dark' ? theme : base.theme,
      dir: dir === 'ltr' || dir === 'rtl' ? dir : base.dir,
      orientation:
        orientation === 'horizontal' || orientation === 'vertical'
          ? orientation
          : base.orientation,
      storageKey: storageKey ?? base.storageKey,
      initialRatio:
        this._preservedRatio !== null
          ? this._preservedRatio
          : Number.isFinite(attrRatio)
            ? attrRatio
            : base.initialRatio,
    };
  }

  private mountController(preserveExisting = false): void {
    if (this._controller) {
      if (preserveExisting) {
        this._preservedRatio = this._controller.getRatio();
      }
      this._controller.destroy();
      this._controller = null;
    }
    const spec = this.readSpecFromAttributes();
    this._preservedRatio = null;
    this._controller = new SplitPane(this, {
      ...spec,
      onResize: (detail) => {
        spec.onResize?.(detail);
        this.dispatchEvent(new CustomEvent('pui-split-resize', { detail, bubbles: true }));
      },
    });
  }
}

/**
 * Registers `<pallattu-split-pane>` once in browsers; safe no-op during SSR.
 */
export function registerSplitPaneElement(tagName = 'pallattu-split-pane'): boolean {
  if (typeof customElements === 'undefined' || typeof HTMLElement === 'undefined') {
    return false;
  }
  if (!customElements.get(tagName)) {
    customElements.define(tagName, SplitPaneElement);
  }
  return true;
}

/** @deprecated Use `SplitPane` instead. */
export { SplitPane as PallattuSplitPane };
/** @deprecated Use `SplitPaneElement` instead. */
export { SplitPaneElement as PallattuSplitPaneElement };
/** @deprecated Use `registerSplitPaneElement` instead. */
export { registerSplitPaneElement as registerPallattuSplitPaneElement };
/** @deprecated Use `SplitPaneOptions` instead. */
export type PallattuSplitPaneOptions = SplitPaneOptions;
/** @deprecated Use `SplitPaneElementAttributes` instead. */
export type PallattuSplitPaneElementAttributes = SplitPaneElementAttributes;
