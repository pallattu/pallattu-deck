import { escapeHtml, parseUiSpec, renderAttrs, safeHref, safeId } from './html.js';
import { renderUiIconSvg } from './icons.js';
import { injectUiStyles } from './tokens.js';
import type {
  UiDirection,
  UiIconName,
  UiTheme,
  UiToastPosition,
  UiToastRegionSpec,
  UiToastSpec,
  UiTone,
  UiValidationIssue,
  UiValidationResult,
} from './types.js';

export type {
  UiDirection,
  UiTheme,
  UiToastPosition,
  UiToastRegionSpec,
  UiToastSpec,
  UiTone,
  UiValidationIssue,
  UiValidationResult,
} from './types.js';

export interface UiToastRecord extends UiToastSpec {
  id: string;
  createdAt: number;
  dismissedAt?: number;
}

export interface ToastRegionOptions extends UiToastRegionSpec {
  onAction?: (toast: UiToastRecord) => void;
  onDismiss?: (toast: UiToastRecord) => void;
}

export interface ToastElementAttributes {
  theme?: UiTheme;
  dir?: UiDirection;
  position?: UiToastPosition;
  'max-visible'?: number | string;
  config?: string;
}

let toastCounter = 0;

const TONES = new Set<UiTone>(['neutral', 'accent', 'info', 'success', 'warning', 'danger']);
const POSITIONS = new Set<UiToastPosition>(['top-end', 'bottom-end', 'bottom-center']);

function isRecord(val: unknown): val is Record<string, unknown> {
  return Boolean(val) && typeof val === 'object' && !Array.isArray(val);
}

/**
 * Validates a toast notification payload.
 */
export function validateToastSpec(spec: UiToastSpec): UiValidationResult {
  const issues: UiValidationIssue[] = [];
  if (!isRecord(spec)) {
    issues.push({ path: 'toast', code: 'INVALID_OBJECT', message: 'Toast spec must be an object.' });
    return { valid: false, issues };
  }
  if (typeof spec.message !== 'string' || !spec.message.trim()) {
    issues.push({ path: 'toast.message', code: 'REQUIRED_STRING', message: 'Toast message is required.' });
  }
  if (spec.tone !== undefined && !TONES.has(spec.tone)) {
    issues.push({ path: 'toast.tone', code: 'INVALID_ENUM', message: 'Invalid toast tone.' });
  }
  if (spec.durationMs !== undefined && (typeof spec.durationMs !== 'number' || !Number.isFinite(spec.durationMs) || spec.durationMs < 0)) {
    issues.push({ path: 'toast.durationMs', code: 'INVALID_NUMBER', message: 'durationMs must be >= 0.' });
  }
  if (spec.action !== undefined) {
    if (!isRecord(spec.action) || typeof spec.action.label !== 'string' || !spec.action.label.trim()) {
      issues.push({ path: 'toast.action.label', code: 'REQUIRED_STRING', message: 'Toast action label is required.' });
    } else if (spec.action.href !== undefined && safeHref(spec.action.href) === null) {
      issues.push({ path: 'toast.action.href', code: 'UNSAFE_URL', message: 'Unsafe URL in toast action href.' });
    }
  }
  return { valid: issues.length === 0, issues };
}

function toastIconForTone(tone: UiTone): UiIconName {
  if (tone === 'success') return 'check';
  if (tone === 'warning') return 'warning';
  if (tone === 'danger') return 'error';
  return 'info';
}

/**
 * Renders a single SSR-ready toast item card.
 */
export function renderToastItemHtml(spec: UiToastSpec & { id: string }): string {
  const tone: UiTone = spec.tone && TONES.has(spec.tone) ? spec.tone : 'info';
  const titleHtml = spec.title ? `<p class="pui-toast-title">${escapeHtml(spec.title)}</p>` : '';
  let actionHtml = '';
  if (spec.action) {
    const href = safeHref(spec.action.href);
    const label = escapeHtml(spec.action.label);
    const inner = href
      ? `<a class="pui-btn pui-btn--secondary" href="${escapeHtml(href)}">${label}</a>`
      : `<button type="button" class="pui-btn pui-btn--secondary" data-pui-toast-action="${escapeHtml(spec.id)}">${label}</button>`;
    actionHtml = `<div class="pui-toast-actions">${inner}</div>`;
  }

  return (
    `<article${renderAttrs({
      class: `pui-toast pui-tone-${tone}`,
      'data-pui-toast-id': spec.id,
    })}>` +
    `<div class="pui-toast-main">` +
    `${renderUiIconSvg(toastIconForTone(tone), 16, 'pui-toast-icon')}` +
    `<div class="pui-toast-content">${titleHtml}<p class="pui-toast-msg">${escapeHtml(spec.message)}</p>${actionHtml}</div>` +
    `</div>` +
    `<button${renderAttrs({
      type: 'button',
      class: 'pui-btn pui-btn--ghost pui-toast-close',
      'data-pui-toast-close': spec.id,
      'aria-label': spec.closeLabel ?? 'Dismiss notification',
    })}>${renderUiIconSvg('close', 14)}</button>` +
    `</article>`
  );
}

/**
 * Renders an SSR-ready toast region container using popover="manual" and an assistive live region.
 */
export function renderToastRegionHtml(spec: UiToastRegionSpec): string {
  const position: UiToastPosition = spec.position && POSITIONS.has(spec.position)
    ? spec.position
    : 'bottom-end';
  const initialHtml = (spec.initialToasts ?? [])
    .map((toast) => renderToastItemHtml({ ...toast, id: safeId(toast.id) ?? `pui-toast-${++toastCounter}` }))
    .join('');

  return (
    `<div${renderAttrs({
      id: safeId(spec.id),
      class: `pui-surface pui-toast-region pui-toast-region--${position}`,
      role: 'region',
      'aria-label': spec.ariaLabel ?? 'Notifications',
      popover: 'manual',
      'data-pui-toast-region': '',
      'data-theme': spec.theme === 'dark' || spec.theme === 'light' ? spec.theme : undefined,
      dir: spec.dir === 'rtl' || spec.dir === 'ltr' ? spec.dir : undefined,
    })}>` +
    `<div class="pui-sr-only" aria-live="polite" aria-atomic="true" data-pui-toast-live></div>` +
    `${initialHtml}</div>`
  );
}

/**
 * Manages stackable, accessible, non-light-dismissing toast notifications.
 */
export class ToastRegion {
  private readonly container: HTMLElement;
  private options: ToastRegionOptions;
  private regionEl: HTMLElement | null = null;
  private liveEl: HTMLElement | null = null;
  private activeToasts: UiToastRecord[] = [];
  private history: UiToastRecord[] = [];
  private timers = new Map<string, ReturnType<typeof setTimeout>>();
  private pausedIds = new Set<string>();
  private priorFocus: HTMLElement | null = null;

  constructor(container: HTMLElement, options: ToastRegionOptions = {}) {
    this.container = container;
    this.options = options;
    this.mount();
  }

  private mount(): void {
    injectUiStyles(this.container.ownerDocument);
    this.clearAllTimers();
    this.container.innerHTML = renderToastRegionHtml({ ...this.options, initialToasts: [] });
    this.regionEl = this.container.querySelector<HTMLElement>('[data-pui-toast-region]');
    this.liveEl = this.container.querySelector<HTMLElement>('[data-pui-toast-live]');

    this.regionEl?.addEventListener('click', this.onClick);
    this.regionEl?.addEventListener('focusin', this.onFocusIn);
    this.regionEl?.addEventListener('focusout', this.onFocusOut);
    this.regionEl?.addEventListener('pointerenter', this.onPointerEnter, true);
    this.regionEl?.addEventListener('pointerleave', this.onPointerLeave, true);

    for (const initial of this.options.initialToasts ?? []) {
      this.show(initial);
    }
  }

  private supportsPopover(): boolean {
    return typeof HTMLElement !== 'undefined' && Object.hasOwn(HTMLElement.prototype, 'popover');
  }

  private syncPopoverVisibility(): void {
    if (!this.regionEl || !this.supportsPopover()) return;
    if (this.activeToasts.length > 0) {
      if (typeof this.regionEl.showPopover === 'function') {
        try {
          if (!this.regionEl.matches(':popover-open')) {
            this.regionEl.showPopover();
          }
        } catch {
          // Ignore environments without full top-layer support
        }
      }
    } else if (typeof this.regionEl.hidePopover === 'function') {
      try {
        if (this.regionEl.matches(':popover-open')) {
          this.regionEl.hidePopover();
        }
      } catch {
        // Ignore environments without full top-layer support
      }
    }
  }

  private announce(record: UiToastRecord): void {
    const visibleText = record.title ? `${record.title}. ${record.message}` : record.message;
    const announcement = record.action ? `${visibleText}. Actions available.` : visibleText;
    const doc = this.container.ownerDocument as unknown as { ariaNotify?: (msg: string) => void };
    if (typeof doc.ariaNotify === 'function') {
      doc.ariaNotify(announcement);
    }
    if (this.liveEl) {
      this.liveEl.textContent = '';
      this.liveEl.textContent = announcement;
    }
  }

  private scheduleTimer(record: UiToastRecord): void {
    if (record.persistent) return;
    const duration = record.durationMs ?? 5000;
    if (duration <= 0) return;
    const existing = this.timers.get(record.id);
    if (existing) clearTimeout(existing);
    const timer = setTimeout(() => {
      if (!this.pausedIds.has(record.id)) {
        this.dismiss(record.id);
      }
    }, duration);
    this.timers.set(record.id, timer);
  }

  private clearTimer(id: string): void {
    const timer = this.timers.get(id);
    if (timer) {
      clearTimeout(timer);
      this.timers.delete(id);
    }
  }

  private clearAllTimers(): void {
    for (const timer of this.timers.values()) {
      clearTimeout(timer);
    }
    this.timers.clear();
  }

  show(spec: UiToastSpec): string {
    const id = safeId(spec.id) ?? `pui-toast-${++toastCounter}`;
    const record: UiToastRecord = {
      ...spec,
      id,
      createdAt: Date.now(),
    };
    const maxVisible = Math.max(1, this.options.maxVisible ?? 5);
    while (this.activeToasts.length >= maxVisible) {
      const oldest = this.activeToasts[0];
      if (oldest) this.dismiss(oldest.id);
      else break;
    }

    this.activeToasts.push(record);
    this.history.push(record);
    if (this.regionEl) {
      this.regionEl.insertAdjacentHTML('beforeend', renderToastItemHtml(record));
    }
    this.syncPopoverVisibility();
    this.announce(record);
    this.scheduleTimer(record);
    return id;
  }

  dismiss(id: string): void {
    const idx = this.activeToasts.findIndex((t) => t.id === id);
    if (idx < 0) return;
    const [removed] = this.activeToasts.splice(idx, 1);
    this.clearTimer(id);
    this.pausedIds.delete(id);

    const el = this.regionEl?.querySelector<HTMLElement>(`[data-pui-toast-id="${id}"]`);
    const activeEl = this.container.ownerDocument.activeElement;
    const hadFocus = Boolean(el && activeEl && el.contains(activeEl));
    el?.remove();

    if (hadFocus) {
      const nextToast = this.activeToasts[idx] ?? this.activeToasts[idx - 1];
      if (nextToast) {
        this.regionEl?.querySelector<HTMLButtonElement>(`[data-pui-toast-close="${nextToast.id}"]`)?.focus();
      } else if (this.priorFocus && this.priorFocus.isConnected) {
        this.priorFocus.focus();
        this.priorFocus = null;
      }
    }

    this.syncPopoverVisibility();
    if (removed) {
      removed.dismissedAt = Date.now();
      this.options.onDismiss?.(removed);
    }
  }

  dismissAll(): void {
    const ids = this.activeToasts.map((t) => t.id);
    for (const id of ids) {
      this.dismiss(id);
    }
  }

  getToasts(): UiToastRecord[] {
    return [...this.activeToasts];
  }

  getHistory(): UiToastRecord[] {
    return [...this.history];
  }

  /**
   * Updates region configuration (theme, dir, position, ariaLabel, callbacks) without clearing active toasts.
   */
  update(nextOptions: Partial<ToastRegionOptions>): void {
    this.options = { ...this.options, ...nextOptions };
    if (!this.regionEl) return;
    if (nextOptions.theme) {
      this.regionEl.setAttribute('data-theme', nextOptions.theme);
    } else if ('theme' in nextOptions && !nextOptions.theme) {
      this.regionEl.removeAttribute('data-theme');
    }
    if (nextOptions.dir) {
      this.regionEl.setAttribute('dir', nextOptions.dir);
    } else if ('dir' in nextOptions && !nextOptions.dir) {
      this.regionEl.removeAttribute('dir');
    }
    if (nextOptions.ariaLabel) {
      this.regionEl.setAttribute('aria-label', nextOptions.ariaLabel);
    }
    if (nextOptions.position) {
      this.regionEl.classList.remove(
        'pui-toast-region--top-end',
        'pui-toast-region--bottom-end',
        'pui-toast-region--bottom-center',
      );
      this.regionEl.classList.add(`pui-toast-region--${nextOptions.position}`);
    }
  }

  private onClick = (event: MouseEvent): void => {
    const target = event.target instanceof Element ? event.target : null;
    if (!target) return;
    const closeBtn = target.closest<HTMLElement>('[data-pui-toast-close]');
    if (closeBtn) {
      const id = closeBtn.getAttribute('data-pui-toast-close');
      if (id) this.dismiss(id);
      return;
    }
    const actionBtn = target.closest<HTMLElement>('[data-pui-toast-action]');
    if (actionBtn) {
      const id = actionBtn.getAttribute('data-pui-toast-action');
      const record = this.activeToasts.find((t) => t.id === id);
      if (record) {
        this.dismiss(record.id);
        this.options.onAction?.(record);
      }
    }
  };

  private onFocusIn = (event: FocusEvent): void => {
    if (event.relatedTarget instanceof HTMLElement && !this.regionEl?.contains(event.relatedTarget)) {
      this.priorFocus = event.relatedTarget;
    }
    const toastEl = event.target instanceof Element ? event.target.closest<HTMLElement>('[data-pui-toast-id]') : null;
    const id = toastEl?.getAttribute('data-pui-toast-id');
    if (id) {
      this.pausedIds.add(id);
      this.clearTimer(id);
    }
  };

  private onFocusOut = (event: FocusEvent): void => {
    const toastEl = event.target instanceof Element ? event.target.closest<HTMLElement>('[data-pui-toast-id]') : null;
    const id = toastEl?.getAttribute('data-pui-toast-id');
    if (id && !(event.relatedTarget instanceof Node && toastEl?.contains(event.relatedTarget))) {
      this.pausedIds.delete(id);
      const record = this.activeToasts.find((t) => t.id === id);
      if (record) this.scheduleTimer(record);
    }
  };

  private onPointerEnter = (event: Event): void => {
    const toastEl = event.target instanceof Element ? event.target.closest<HTMLElement>('[data-pui-toast-id]') : null;
    const id = toastEl?.getAttribute('data-pui-toast-id');
    if (id) {
      this.pausedIds.add(id);
      this.clearTimer(id);
    }
  };

  private onPointerLeave = (event: Event): void => {
    const toastEl = event.target instanceof Element ? event.target.closest<HTMLElement>('[data-pui-toast-id]') : null;
    const id = toastEl?.getAttribute('data-pui-toast-id');
    if (id) {
      this.pausedIds.delete(id);
      const record = this.activeToasts.find((t) => t.id === id);
      if (record) this.scheduleTimer(record);
    }
  };

  destroy(): void {
    this.clearAllTimers();
    this.regionEl?.removeEventListener('click', this.onClick);
    this.regionEl?.removeEventListener('focusin', this.onFocusIn);
    this.regionEl?.removeEventListener('focusout', this.onFocusOut);
    this.regionEl?.removeEventListener('pointerenter', this.onPointerEnter, true);
    this.regionEl?.removeEventListener('pointerleave', this.onPointerLeave, true);
    this.activeToasts = [];
    this.container.innerHTML = '';
  }
}

const BaseElement: typeof HTMLElement =
  typeof HTMLElement !== 'undefined' ? HTMLElement : (class {} as typeof HTMLElement);

/**
 * SSR-safe Custom Element wrapper for ToastRegion (<pallattu-toast>).
 */
export class ToastElement extends BaseElement {
  static observedAttributes = ['theme', 'dir', 'position', 'max-visible', 'config'];

  private _region: ToastRegion | null = null;
  private _options: Partial<ToastRegionOptions> | undefined;
  private _theme: UiTheme | undefined;
  private _dir: UiDirection | undefined;
  private _position: UiToastPosition | undefined;
  private _maxVisible: number | undefined;

  get region(): ToastRegion | null {
    return this._region;
  }

  get options(): Partial<ToastRegionOptions> | undefined {
    return this._options;
  }

  set options(value: Partial<ToastRegionOptions> | undefined) {
    this._options = value;
    if (this.isConnected) this.mount();
  }

  show(spec: UiToastSpec): string {
    if (!this._region) this.mount();
    return this._region!.show(spec);
  }

  dismiss(id: string): void {
    this._region?.dismiss(id);
  }

  dismissAll(): void {
    this._region?.dismissAll();
  }

  connectedCallback(): void {
    this.mount();
  }

  disconnectedCallback(): void {
    if (this._region) {
      this._region.destroy();
      this._region = null;
    }
  }

  attributeChangedCallback(name: string, _oldValue: string | null, newValue: string | null): void {
    if (name === 'theme') {
      this._theme = newValue === 'dark' || newValue === 'light' ? newValue : undefined;
    } else if (name === 'dir') {
      this._dir = newValue === 'rtl' || newValue === 'ltr' ? newValue : undefined;
    } else if (name === 'position') {
      this._position = newValue && POSITIONS.has(newValue as UiToastPosition)
        ? (newValue as UiToastPosition)
        : undefined;
    } else if (name === 'max-visible' && newValue !== null) {
      const n = Number.parseInt(newValue, 10);
      this._maxVisible = Number.isFinite(n) && n > 0 ? n : undefined;
    } else if (name === 'config' && newValue) {
      this._options = parseUiSpec<Partial<ToastRegionOptions>>(newValue);
    }
    if (this.isConnected) {
      this.mount();
    }
  }

  private resolveOptions(): ToastRegionOptions {
    let base: Partial<ToastRegionOptions> = this._options ? { ...this._options } : {};
    const attrConfig = this.getAttribute('config');
    const scriptEl = this.querySelector('script[type="application/json"]');
    const raw = attrConfig ?? scriptEl?.textContent?.trim();
    if (raw) {
      base = { ...parseUiSpec<Partial<ToastRegionOptions>>(raw), ...base };
    }

    return {
      ...base,
      position: this._position ?? base.position,
      maxVisible: this._maxVisible ?? base.maxVisible,
      theme: this._theme ?? base.theme,
      dir: this._dir ?? base.dir,
      onAction: (toast) => {
        base.onAction?.(toast);
        this.dispatchEvent(
          new CustomEvent<UiToastRecord>('pui-toast-action', {
            detail: toast,
            bubbles: true,
            composed: true,
          }),
        );
      },
      onDismiss: (toast) => {
        base.onDismiss?.(toast);
        this.dispatchEvent(
          new CustomEvent<UiToastRecord>('pui-toast-dismiss', {
            detail: toast,
            bubbles: true,
            composed: true,
          }),
        );
      },
    };
  }

  private mount(): void {
    this._region?.destroy();
    this._region = new ToastRegion(this, this.resolveOptions());
  }
}

/**
 * Registers the <pallattu-toast> Custom Element when running in a browser environment.
 */
export function registerToastElement(tagName = 'pallattu-toast'): void {
  if (typeof customElements === 'undefined') return;
  if (!customElements.get(tagName)) {
    customElements.define(tagName, ToastElement);
  }
}

/** @deprecated Use `ToastRegion` instead. */
export { ToastRegion as PallattuToastRegion };
/** @deprecated Use `ToastElement` instead. */
export { ToastElement as PallattuToastElement };
/** @deprecated Use `registerToastElement` instead. */
export { registerToastElement as registerPallattuToastElement };
/** @deprecated Use `ToastRegionOptions` instead. */
export type PallattuToastRegionOptions = ToastRegionOptions;
/** @deprecated Use `ToastElementAttributes` instead. */
export type PallattuToastElementAttributes = ToastElementAttributes;
