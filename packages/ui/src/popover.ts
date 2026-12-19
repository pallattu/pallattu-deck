import { escapeHtml, parseUiSpec, renderAttrs, safeId } from './html.js';
import { injectUiStyles } from './tokens.js';
import type {
  UiPopoverPlacement,
  UiPopoverSpec,
  UiTooltipSpec,
  UiValidationIssue,
  UiValidationResult,
} from './types.js';

export type {
  UiActionSpec,
  UiDirection,
  UiPopoverPlacement,
  UiPopoverSpec,
  UiTheme,
  UiTooltipSpec,
  UiValidationIssue,
  UiValidationResult,
} from './types.js';

export interface PopoverOptions extends UiPopoverSpec {
  onToggle?: (open: boolean) => void;
}

export interface PopoverHandle {
  open: () => void;
  close: () => void;
  toggle: () => void;
  isOpen: () => boolean;
  destroy: () => void;
}

export interface TooltipOptions extends UiTooltipSpec {
  onToggle?: (open: boolean) => void;
}

export interface TooltipHandle {
  show: () => void;
  hide: () => void;
  isOpen: () => boolean;
  destroy: () => void;
}

let popoverCounter = 0;
let tooltipCounter = 0;

const PLACEMENTS = new Set<UiPopoverPlacement>(['top', 'bottom', 'start', 'end']);
const ACTION_VARIANTS = new Set(['primary', 'secondary', 'ghost', 'danger']);
const THEMES = new Set(['light', 'dark']);
const DIRS = new Set(['ltr', 'rtl']);

function isRecord(val: unknown): val is Record<string, unknown> {
  return Boolean(val) && typeof val === 'object' && !Array.isArray(val);
}

function checkPlacementAndSurface(
  spec: Record<string, unknown>,
  prefix: string,
  issues: UiValidationIssue[]
): void {
  if (spec.placement !== undefined && (typeof spec.placement !== 'string' || !PLACEMENTS.has(spec.placement as UiPopoverPlacement))) {
    issues.push({ path: `${prefix}.placement`, code: 'INVALID_ENUM', message: 'Invalid placement.' });
  }
  if (spec.triggerVariant !== undefined && (typeof spec.triggerVariant !== 'string' || !ACTION_VARIANTS.has(spec.triggerVariant))) {
    issues.push({ path: `${prefix}.triggerVariant`, code: 'INVALID_ENUM', message: 'Invalid triggerVariant.' });
  }
  if (spec.theme !== undefined && (typeof spec.theme !== 'string' || !THEMES.has(spec.theme))) {
    issues.push({ path: `${prefix}.theme`, code: 'INVALID_ENUM', message: 'theme must be "light" or "dark".' });
  }
  if (spec.dir !== undefined && (typeof spec.dir !== 'string' || !DIRS.has(spec.dir))) {
    issues.push({ path: `${prefix}.dir`, code: 'INVALID_ENUM', message: 'dir must be "ltr" or "rtl".' });
  }
}

export function validatePopoverSpec(spec: UiPopoverSpec): UiValidationResult {
  const issues: UiValidationIssue[] = [];
  if (!isRecord(spec)) {
    issues.push({ path: 'popover', code: 'INVALID_OBJECT', message: 'Popover spec must be an object.' });
    return { valid: false, issues };
  }
  if (typeof spec.triggerLabel !== 'string' || !spec.triggerLabel.trim()) {
    issues.push({ path: 'popover.triggerLabel', code: 'REQUIRED_STRING', message: 'triggerLabel is required.' });
  }
  if (typeof spec.body !== 'string') {
    issues.push({ path: 'popover.body', code: 'REQUIRED_STRING', message: 'body must be a string.' });
  }
  checkPlacementAndSurface(spec, 'popover', issues);
  return { valid: issues.length === 0, issues };
}

export function validateTooltipSpec(spec: UiTooltipSpec): UiValidationResult {
  const issues: UiValidationIssue[] = [];
  if (!isRecord(spec)) {
    issues.push({ path: 'tooltip', code: 'INVALID_OBJECT', message: 'Tooltip spec must be an object.' });
    return { valid: false, issues };
  }
  if (typeof spec.triggerLabel !== 'string' || !spec.triggerLabel.trim()) {
    issues.push({ path: 'tooltip.triggerLabel', code: 'REQUIRED_STRING', message: 'triggerLabel is required.' });
  }
  if (typeof spec.content !== 'string' || !spec.content.trim()) {
    issues.push({ path: 'tooltip.content', code: 'REQUIRED_STRING', message: 'content is required.' });
  }
  if (spec.delayMs !== undefined && (typeof spec.delayMs !== 'number' || !Number.isFinite(spec.delayMs) || spec.delayMs < 0)) {
    issues.push({ path: 'tooltip.delayMs', code: 'INVALID_NUMBER', message: 'delayMs must be a non-negative finite number.' });
  }
  checkPlacementAndSurface(spec, 'tooltip', issues);
  return { valid: issues.length === 0, issues };
}

function resolvePlacement(placement?: UiPopoverPlacement): UiPopoverPlacement {
  return placement && PLACEMENTS.has(placement) ? placement : 'bottom';
}

function supportsAnchorPositionArea(): boolean {
  return typeof CSS !== 'undefined' && typeof CSS.supports === 'function' && CSS.supports('position-area: block-end');
}

function supportsNativePopover(el: HTMLElement): boolean {
  return typeof (el as { showPopover?: unknown }).showPopover === 'function';
}

function supportsHintPopover(): boolean {
  if (typeof document === 'undefined') return false;
  const probe = document.createElement('div') as HTMLElement & { popover?: string };
  if (!('popover' in probe)) return false;
  try {
    probe.popover = 'hint';
    return probe.popover === 'hint';
  } catch {
    return false;
  }
}

function positionFloatingPanel(
  trigger: HTMLElement,
  panel: HTMLElement,
  placement: UiPopoverPlacement,
  isRtl: boolean
): void {
  if (supportsAnchorPositionArea() && supportsNativePopover(panel)) {
    panel.style.position = '';
    panel.style.top = '';
    panel.style.left = '';
    return;
  }
  const rect = trigger.getBoundingClientRect();
  const panelRect = panel.getBoundingClientRect();
  const vw = typeof window !== 'undefined' ? window.innerWidth : 1024;
  const vh = typeof window !== 'undefined' ? window.innerHeight : 768;
  const gap = 6;
  const pw = panelRect.width || 220;
  const ph = panelRect.height || 80;

  let effective = placement;
  if (effective === 'bottom' && rect.bottom + gap + ph > vh && rect.top - gap - ph >= 0) {
    effective = 'top';
  } else if (effective === 'top' && rect.top - gap - ph < 0 && rect.bottom + gap + ph <= vh) {
    effective = 'bottom';
  }

  let top = rect.bottom + gap;
  let left = rect.left;
  if (effective === 'top') {
    top = Math.max(8, rect.top - ph - gap);
    left = rect.left;
  } else if (effective === 'start' || effective === 'end') {
    const placeLeft = (effective === 'start' && !isRtl) || (effective === 'end' && isRtl);
    left = placeLeft ? rect.left - pw - gap : rect.right + gap;
    top = rect.top;
  } else {
    top = rect.bottom + gap;
    left = isRtl ? rect.right - pw : rect.left;
  }

  const clampedLeft = Math.max(8, Math.min(vw - pw - 8, left));
  const clampedTop = Math.max(8, Math.min(vh - ph - 8, top));
  panel.setAttribute('data-placement', effective);
  panel.style.position = 'fixed';
  panel.style.inset = 'auto';
  panel.style.margin = '0';
  panel.style.top = `${Math.round(clampedTop)}px`;
  panel.style.left = `${Math.round(clampedLeft)}px`;
}

/**
 * Renders SSR-ready anchored popover HTML using native `popover="auto"` + `popovertarget`.
 */
export function renderPopoverHtml(spec: UiPopoverSpec): string {
  const baseId = safeId(spec.id) ?? `pui-popover-${++popoverCounter}`;
  const panelId = `${baseId}-panel`;
  const variant = spec.triggerVariant && ACTION_VARIANTS.has(spec.triggerVariant) ? spec.triggerVariant : 'secondary';
  const placement = resolvePlacement(spec.placement);
  const titleHtml = spec.title ? `<h4 class="pui-popover-title">${escapeHtml(spec.title)}</h4>` : '';
  const openClass = spec.open ? ' pui-popover-open' : '';

  return (
    `<div${renderAttrs({
      id: safeId(spec.id),
      class: 'pui-surface pui-popover-wrap',
      'data-theme': spec.theme,
      dir: spec.dir,
      'data-pui-popover': 'true',
    })}>` +
    `<button${renderAttrs({
      type: 'button',
      class: `pui-btn pui-btn--${variant}`,
      popovertarget: panelId,
      popovertargetaction: 'toggle',
      'aria-expanded': spec.open ? 'true' : 'false',
      'aria-controls': panelId,
      'aria-label': spec.ariaLabel,
      'data-pui-popover-trigger': 'true',
    })}>${escapeHtml(spec.triggerLabel)}</button>` +
    `<div${renderAttrs({
      id: panelId,
      class: `pui-popover-panel${openClass}`,
      popover: 'auto',
      'data-placement': placement,
      'data-pui-popover-panel': 'true',
      tabindex: '-1',
    })}>${titleHtml}<p class="pui-popover-body">${escapeHtml(spec.body)}</p></div></div>`
  );
}

export function enhancePopover(
  root: HTMLElement,
  options?: { placement?: UiPopoverPlacement; initialOpen?: boolean; onToggle?: (open: boolean) => void }
): PopoverHandle {
  const wrap = root.matches('[data-pui-popover]') ? root : root.querySelector<HTMLElement>('[data-pui-popover]');
  const trigger = wrap?.querySelector<HTMLButtonElement>('[data-pui-popover-trigger]') ?? null;
  const panel = wrap?.querySelector<HTMLElement>('[data-pui-popover-panel]') ?? null;
  const placement = resolvePlacement(options?.placement ?? (panel?.getAttribute('data-placement') as UiPopoverPlacement | null) ?? undefined);
  let openState = Boolean(panel?.classList.contains('pui-popover-open') || options?.initialOpen);

  const syncUi = (nextOpen: boolean, emit: boolean): void => {
    openState = nextOpen;
    if (trigger) trigger.setAttribute('aria-expanded', nextOpen ? 'true' : 'false');
    if (panel) {
      panel.classList.toggle('pui-popover-open', nextOpen);
      if (nextOpen && trigger) {
        const isRtl = (wrap?.closest('[dir]')?.getAttribute('dir') ?? wrap?.getAttribute('dir')) === 'rtl';
        positionFloatingPanel(trigger, panel, placement, isRtl);
      }
    }
    if (emit) options?.onToggle?.(nextOpen);
  };

  const openFn = (): void => {
    if (!panel || openState) return;
    if (supportsNativePopover(panel)) {
      try {
        (panel as HTMLElement & { showPopover: () => void }).showPopover();
        return;
      } catch {
        // fallback below when disconnected
      }
    }
    syncUi(true, true);
  };

  const closeFn = (): void => {
    if (!panel || !openState) return;
    if (supportsNativePopover(panel)) {
      try {
        (panel as HTMLElement & { hidePopover: () => void }).hidePopover();
        return;
      } catch {
        // fallback below
      }
    }
    syncUi(false, true);
  };

  const onTriggerClick = (): void => {
    if (!panel || supportsNativePopover(panel)) return;
    syncUi(!openState, true);
  };

  const onNativeToggle = (ev: Event): void => {
    const toggleEv = ev as Event & { newState?: string };
    const nextOpen = toggleEv.newState ? toggleEv.newState === 'open' : Boolean(panel?.matches(':popover-open'));
    syncUi(nextOpen, true);
  };

  const onDocClick = (ev: MouseEvent): void => {
    if (!openState || !wrap) return;
    if (panel && supportsNativePopover(panel)) return;
    const target = ev.target as Node | null;
    if (target && !wrap.contains(target)) {
      syncUi(false, true);
    }
  };

  const onKeyDown = (ev: KeyboardEvent): void => {
    if (ev.key === 'Escape' && openState) {
      closeFn();
      trigger?.focus();
    }
  };

  trigger?.addEventListener('click', onTriggerClick);
  panel?.addEventListener('toggle', onNativeToggle);
  wrap?.addEventListener('keydown', onKeyDown);
  if (typeof document !== 'undefined') {
    document.addEventListener('click', onDocClick);
  }
  if (openState && panel && trigger) {
    syncUi(true, false);
  }

  return {
    open: openFn,
    close: closeFn,
    toggle: () => (openState ? closeFn() : openFn()),
    isOpen: () => openState,
    destroy() {
      trigger?.removeEventListener('click', onTriggerClick);
      panel?.removeEventListener('toggle', onNativeToggle);
      wrap?.removeEventListener('keydown', onKeyDown);
      if (typeof document !== 'undefined') {
        document.removeEventListener('click', onDocClick);
      }
    },
  };
}

export class Popover {
  private container: HTMLElement;
  private options: PopoverOptions;
  private handle: PopoverHandle | null = null;

  constructor(container: HTMLElement, options: PopoverOptions) {
    this.container = container;
    this.options = { ...options };
    this.render();
  }

  private render(): void {
    this.handle?.destroy();
    if (typeof document !== 'undefined') injectUiStyles(this.container.getRootNode() as Document | ShadowRoot);
    this.container.innerHTML = renderPopoverHtml(this.options);
    this.handle = enhancePopover(this.container, {
      placement: this.options.placement,
      initialOpen: this.options.open,
      onToggle: (open) => {
        this.options.open = open;
        this.options.onToggle?.(open);
      },
    });
  }

  open(): void {
    this.handle?.open();
  }

  close(): void {
    this.handle?.close();
  }

  toggle(): void {
    this.handle?.toggle();
  }

  isOpen(): boolean {
    return this.handle?.isOpen() ?? false;
  }

  update(nextOptions: Partial<PopoverOptions>): void {
    this.options = { ...this.options, ...nextOptions };
    this.render();
  }

  destroy(): void {
    this.handle?.destroy();
    this.handle = null;
    this.container.innerHTML = '';
  }
}

export class PopoverElement extends (typeof HTMLElement !== 'undefined' ? HTMLElement : class {} as typeof HTMLElement) {
  static get observedAttributes(): string[] {
    return ['trigger-label', 'title', 'body', 'placement', 'open', 'theme', 'dir', 'config'];
  }
  private _ctrl: Popover | null = null;
  private _opts: PopoverOptions | null = null;
  set options(next: PopoverOptions) {
    this._opts = next;
    if (this._ctrl) this._ctrl.update(next);
    else if (this.isConnected) this.mount();
  }
  get options(): PopoverOptions | null {
    return this._opts;
  }
  connectedCallback(): void {
    this.mount();
  }
  disconnectedCallback(): void {
    if (this._ctrl) this._opts = { ...(this._opts ?? { triggerLabel: 'Open', body: '' }), open: this._ctrl.isOpen() };
    this._ctrl?.destroy();
    this._ctrl = null;
  }
  attributeChangedCallback(): void {
    if (this.isConnected) this.mount();
  }
  private mount(): void {
    const rawCfg = this.getAttribute('config');
    const cfg = rawCfg ? parseUiSpec<Partial<UiPopoverSpec>>(rawCfg) : null;
    const opts: PopoverOptions = {
      ...(cfg ?? {}),
      ...(this._opts ?? {}),
      triggerLabel: this._opts?.triggerLabel ?? cfg?.triggerLabel ?? this.getAttribute('trigger-label') ?? 'Details',
      body: this._opts?.body ?? cfg?.body ?? this.getAttribute('body') ?? '',
      ...(this.getAttribute('title') ? { title: this.getAttribute('title')! } : {}),
      ...(this.hasAttribute('open') ? { open: this.getAttribute('open') !== 'false' } : {}),
    };
    if (this._ctrl) this._ctrl.update(opts);
    else this._ctrl = new Popover(this, opts);
  }
}

export function registerPopoverElement(tagName = 'pallattu-popover'): void {
  if (typeof customElements === 'undefined' || customElements.get(tagName)) return;
  customElements.define(tagName, PopoverElement);
}

/**
 * Renders an accessible tooltip (hover/focus description) or toggletip (activation disclosure).
 */
export function renderTooltipHtml(spec: UiTooltipSpec): string {
  const baseId = safeId(spec.id) ?? `pui-tooltip-${++tooltipCounter}`;
  const tipId = `${baseId}-tip`;
  const isToggletip = Boolean(spec.toggletip);
  const variant = spec.triggerVariant && ACTION_VARIANTS.has(spec.triggerVariant)
    ? spec.triggerVariant
    : isToggletip
      ? 'secondary'
      : 'ghost';
  const placement = resolvePlacement(spec.placement);

  const triggerAttrs: Record<string, string | boolean | undefined> = {
    type: 'button',
    class: `pui-btn pui-btn--${variant}`,
    interestfor: tipId,
    'aria-label': spec.triggerAriaLabel,
    'data-pui-tooltip-trigger': 'true',
  };
  if (isToggletip) {
    triggerAttrs.popovertarget = tipId;
    triggerAttrs.popovertargetaction = 'show';
    triggerAttrs['aria-expanded'] = 'false';
  } else {
    triggerAttrs['aria-describedby'] = tipId;
  }

  return (
    `<span${renderAttrs({
      id: safeId(spec.id),
      class: 'pui-surface pui-tooltip-wrap',
      'data-theme': spec.theme,
      dir: spec.dir,
      'data-pui-tooltip': 'true',
      'data-toggletip': isToggletip ? 'true' : undefined,
    })}>` +
    `<button${renderAttrs(triggerAttrs)}>${escapeHtml(spec.triggerLabel)}</button>` +
    `<div${renderAttrs({
      id: tipId,
      class: 'pui-tooltip-bubble',
      role: 'tooltip',
      popover: 'hint',
      'data-placement': placement,
      'data-pui-tooltip-bubble': 'true',
    })}>${escapeHtml(spec.content)}</div></span>`
  );
}

export function enhanceTooltip(
  root: HTMLElement,
  options?: { placement?: UiPopoverPlacement; delayMs?: number; onToggle?: (open: boolean) => void }
): TooltipHandle {
  const wrap = root.matches('[data-pui-tooltip]') ? root : root.querySelector<HTMLElement>('[data-pui-tooltip]');
  const trigger = wrap?.querySelector<HTMLButtonElement>('[data-pui-tooltip-trigger]') ?? null;
  const bubble = wrap?.querySelector<HTMLElement>('[data-pui-tooltip-bubble]') ?? null;
  const isToggletip = wrap?.getAttribute('data-toggletip') === 'true';
  const placement = resolvePlacement(options?.placement ?? (bubble?.getAttribute('data-placement') as UiPopoverPlacement | null) ?? undefined);
  const delayMs = typeof options?.delayMs === 'number' && options.delayMs >= 0 ? options.delayMs : 120;

  let openState = false;
  let openTimer: ReturnType<typeof setTimeout> | null = null;
  let closeTimer: ReturnType<typeof setTimeout> | null = null;

  const clearTimers = (): void => {
    if (openTimer) clearTimeout(openTimer);
    if (closeTimer) clearTimeout(closeTimer);
    openTimer = null;
    closeTimer = null;
  };

  const applyVisibility = (nextOpen: boolean, emit: boolean): void => {
    if (openState === nextOpen) return;
    openState = nextOpen;
    if (isToggletip && trigger) {
      trigger.setAttribute('aria-expanded', nextOpen ? 'true' : 'false');
    }
    if (bubble) {
      bubble.classList.toggle('pui-popover-open', nextOpen);
      if (nextOpen && trigger) {
        const isRtl = (wrap?.closest('[dir]')?.getAttribute('dir') ?? wrap?.getAttribute('dir')) === 'rtl';
        positionFloatingPanel(trigger, bubble, placement, isRtl);
      }
    }
    if (emit) options?.onToggle?.(nextOpen);
  };

  const show = (): void => {
    clearTimers();
    if (!bubble || openState) return;
    if (supportsNativePopover(bubble)) {
      if (isToggletip && !supportsHintPopover()) {
        bubble.setAttribute('popover', 'auto');
      }
      try {
        (bubble as HTMLElement & { showPopover: () => void }).showPopover();
        return;
      } catch {
        // fallback below
      }
    }
    applyVisibility(true, true);
  };

  const hide = (): void => {
    clearTimers();
    if (!bubble || !openState) return;
    if (supportsNativePopover(bubble)) {
      try {
        (bubble as HTMLElement & { hidePopover: () => void }).hidePopover();
        return;
      } catch {
        // fallback below
      }
    }
    applyVisibility(false, true);
  };

  const scheduleShow = (): void => {
    if (closeTimer) {
      clearTimeout(closeTimer);
      closeTimer = null;
    }
    if (openState) return;
    if (delayMs === 0) {
      show();
    } else {
      openTimer = setTimeout(show, delayMs);
    }
  };

  const scheduleHide = (): void => {
    if (openTimer) {
      clearTimeout(openTimer);
      openTimer = null;
    }
    if (!openState) return;
    closeTimer = setTimeout(hide, 80);
  };

  const onBeforeToggle = (ev: Event): void => {
    const toggleEv = ev as Event & { newState?: string };
    if (isToggletip && toggleEv.newState === 'open' && bubble && !supportsHintPopover()) {
      bubble.setAttribute('popover', 'auto');
    }
  };

  const onNativeToggle = (ev: Event): void => {
    const toggleEv = ev as Event & { newState?: string };
    const nextOpen = toggleEv.newState ? toggleEv.newState === 'open' : Boolean(bubble?.matches(':popover-open'));
    applyVisibility(nextOpen, true);
  };

  const onTriggerClick = (): void => {
    if (!isToggletip || !bubble || supportsNativePopover(bubble)) return;
    show();
  };

  const onKeyDown = (ev: KeyboardEvent): void => {
    if (ev.key === 'Escape' && openState) {
      ev.stopPropagation();
      hide();
    }
  };

  const onDocClick = (ev: MouseEvent): void => {
    if (!openState || !wrap) return;
    if (bubble && supportsNativePopover(bubble)) return;
    const target = ev.target as Node | null;
    if (target && !wrap.contains(target)) {
      hide();
    }
  };

  trigger?.addEventListener('pointerenter', scheduleShow);
  trigger?.addEventListener('pointerleave', scheduleHide);
  trigger?.addEventListener('focus', scheduleShow);
  trigger?.addEventListener('blur', scheduleHide);
  trigger?.addEventListener('click', onTriggerClick);
  bubble?.addEventListener('pointerenter', () => {
    if (closeTimer) {
      clearTimeout(closeTimer);
      closeTimer = null;
    }
  });
  bubble?.addEventListener('pointerleave', scheduleHide);
  bubble?.addEventListener('beforetoggle', onBeforeToggle);
  bubble?.addEventListener('toggle', onNativeToggle);
  wrap?.addEventListener('keydown', onKeyDown);
  if (typeof document !== 'undefined') {
    document.addEventListener('click', onDocClick);
  }

  return {
    show,
    hide,
    isOpen: () => openState,
    destroy() {
      clearTimers();
      trigger?.removeEventListener('pointerenter', scheduleShow);
      trigger?.removeEventListener('pointerleave', scheduleHide);
      trigger?.removeEventListener('focus', scheduleShow);
      trigger?.removeEventListener('blur', scheduleHide);
      trigger?.removeEventListener('click', onTriggerClick);
      bubble?.removeEventListener('beforetoggle', onBeforeToggle);
      bubble?.removeEventListener('toggle', onNativeToggle);
      wrap?.removeEventListener('keydown', onKeyDown);
      if (typeof document !== 'undefined') {
        document.removeEventListener('click', onDocClick);
      }
    },
  };
}

export class Tooltip {
  private container: HTMLElement;
  private options: TooltipOptions;
  private handle: TooltipHandle | null = null;

  constructor(container: HTMLElement, options: TooltipOptions) {
    this.container = container;
    this.options = { ...options };
    this.render();
  }

  private render(): void {
    this.handle?.destroy();
    if (typeof document !== 'undefined') injectUiStyles(this.container.getRootNode() as Document | ShadowRoot);
    this.container.innerHTML = renderTooltipHtml(this.options);
    this.handle = enhanceTooltip(this.container, {
      placement: this.options.placement,
      delayMs: this.options.delayMs,
      onToggle: this.options.onToggle,
    });
  }

  show(): void {
    this.handle?.show();
  }

  hide(): void {
    this.handle?.hide();
  }

  isOpen(): boolean {
    return this.handle?.isOpen() ?? false;
  }

  update(nextOptions: Partial<TooltipOptions>): void {
    this.options = { ...this.options, ...nextOptions };
    this.render();
  }

  destroy(): void {
    this.handle?.destroy();
    this.handle = null;
    this.container.innerHTML = '';
  }
}

export class TooltipElement extends (typeof HTMLElement !== 'undefined' ? HTMLElement : class {} as typeof HTMLElement) {
  static get observedAttributes(): string[] {
    return ['trigger-label', 'content', 'placement', 'toggletip', 'theme', 'dir', 'config'];
  }
  private _ctrl: Tooltip | null = null;
  private _opts: TooltipOptions | null = null;
  set options(next: TooltipOptions) {
    this._opts = next;
    if (this._ctrl) this._ctrl.update(next);
    else if (this.isConnected) this.mount();
  }
  get options(): TooltipOptions | null {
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
    const cfg = rawCfg ? parseUiSpec<Partial<UiTooltipSpec>>(rawCfg) : null;
    const opts: TooltipOptions = {
      ...(cfg ?? {}),
      ...(this._opts ?? {}),
      triggerLabel: this._opts?.triggerLabel ?? cfg?.triggerLabel ?? this.getAttribute('trigger-label') ?? '?',
      content: this._opts?.content ?? cfg?.content ?? this.getAttribute('content') ?? '',
      ...(this.hasAttribute('toggletip') ? { toggletip: this.getAttribute('toggletip') !== 'false' } : {}),
    };
    if (this._ctrl) this._ctrl.update(opts);
    else this._ctrl = new Tooltip(this, opts);
  }
}

export function registerTooltipElement(tagName = 'pallattu-tooltip'): void {
  if (typeof customElements === 'undefined' || customElements.get(tagName)) return;
  customElements.define(tagName, TooltipElement);
}

/** @deprecated Use `Popover` instead. */
export { Popover as PallattuPopover };
/** @deprecated Use `PopoverElement` instead. */
export { PopoverElement as PallattuPopoverElement };
/** @deprecated Use `registerPopoverElement` instead. */
export { registerPopoverElement as registerPallattuPopoverElement };
/** @deprecated Use `Tooltip` instead. */
export { Tooltip as PallattuTooltip };
/** @deprecated Use `TooltipElement` instead. */
export { TooltipElement as PallattuTooltipElement };
/** @deprecated Use `registerTooltipElement` instead. */
export { registerTooltipElement as registerPallattuTooltipElement };
/** @deprecated Use `PopoverOptions` instead. */
export type PallattuPopoverOptions = PopoverOptions;
/** @deprecated Use `PopoverHandle` instead. */
export type PallattuPopoverHandle = PopoverHandle;
/** @deprecated Use `TooltipOptions` instead. */
export type PallattuTooltipOptions = TooltipOptions;
/** @deprecated Use `TooltipHandle` instead. */
export type PallattuTooltipHandle = TooltipHandle;
