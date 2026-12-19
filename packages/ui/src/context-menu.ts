import { escapeHtml, parseUiSpec, renderAttrs, safeHref, safeId } from './html.js';
import { renderUiIconSvg } from './icons.js';
import { injectUiStyles } from './tokens.js';
import type {
  UiContextMenuSpec,
  UiDirection,
  UiMenuItemKind,
  UiMenuItemSpec,
  UiTheme,
  UiValidationIssue,
  UiValidationResult,
} from './types.js';

export type {
  UiContextMenuSpec,
  UiDirection,
  UiMenuItemKind,
  UiMenuItemSpec,
  UiTheme,
  UiValidationIssue,
  UiValidationResult,
} from './types.js';

export interface UiContextMenuSelectEvent {
  id: string;
  kind: UiMenuItemKind;
  checked?: boolean;
  source: 'cursor' | 'button' | 'keyboard';
}

export interface ContextMenuOptions extends UiContextMenuSpec {
  onSelect?: (event: UiContextMenuSelectEvent) => void;
  onToggle?: (open: boolean) => void;
}

export interface ContextMenuHandle {
  openAt: (x: number, y: number) => void;
  close: (restoreFocus?: boolean) => void;
  isOpen: () => boolean;
  destroy: () => void;
}

export interface ContextMenuElementAttributes {
  'target-title'?: string;
  'target-description'?: string;
  theme?: UiTheme;
  dir?: UiDirection;
  config?: string;
}

let ctxCounter = 0;

function isRecord(val: unknown): val is Record<string, unknown> {
  return Boolean(val) && typeof val === 'object' && !Array.isArray(val);
}

/**
 * Validates a context menu specification before rendering or mounting.
 */
export function validateContextMenuSpec(spec: UiContextMenuSpec): UiValidationResult {
  const issues: UiValidationIssue[] = [];
  if (!isRecord(spec)) {
    issues.push({ path: 'contextMenu', code: 'INVALID_OBJECT', message: 'ContextMenu spec must be an object.' });
    return { valid: false, issues };
  }
  if (typeof spec.targetTitle !== 'string' || !spec.targetTitle.trim()) {
    issues.push({ path: 'contextMenu.targetTitle', code: 'REQUIRED_STRING', message: 'targetTitle is required.' });
  }
  if (spec.theme !== undefined && spec.theme !== 'light' && spec.theme !== 'dark') {
    issues.push({ path: 'contextMenu.theme', code: 'INVALID_ENUM', message: 'theme must be "light" or "dark".' });
  }
  if (spec.dir !== undefined && spec.dir !== 'ltr' && spec.dir !== 'rtl') {
    issues.push({ path: 'contextMenu.dir', code: 'INVALID_ENUM', message: 'dir must be "ltr" or "rtl".' });
  }
  if (!Array.isArray(spec.items) || spec.items.length === 0) {
    issues.push({ path: 'contextMenu.items', code: 'REQUIRED_ARRAY', message: 'items must be a non-empty array.' });
    return { valid: false, issues };
  }
  spec.items.forEach((item, idx) => {
    if (!isRecord(item) || typeof item.id !== 'string' || !item.id.trim()) {
      issues.push({ path: `contextMenu.items[${idx}].id`, code: 'REQUIRED_STRING', message: 'Item id is required.' });
    }
  });
  return { valid: issues.length === 0, issues };
}

function renderMenuItemsHtml(items: UiMenuItemSpec[]): string {
  return items
    .map((item) => {
      const kind = item.kind ?? 'action';
      if (kind === 'separator') {
        return '<div class="pui-menu-sep" role="separator"></div>';
      }
      const shortcutHtml = item.shortcut
        ? `<span class="pui-menu-shortcut">${escapeHtml(item.shortcut)}</span>`
        : '';
      const dangerClass = item.danger ? ' pui-menu-item--danger' : '';
      const iconHtml = item.icon ? renderUiIconSvg(item.icon, 14) : '';

      if (kind === 'link') {
        const href = safeHref(item.href) ?? '#';
        return `<a${renderAttrs({
          class: `pui-menu-item${dangerClass}`,
          role: 'menuitem',
          href,
          tabindex: '-1',
          'data-pui-ctx-item': item.id,
          'data-pui-ctx-kind': kind,
        })}><span>${iconHtml}${escapeHtml(item.label)}</span>${shortcutHtml}</a>`;
      }

      const role = kind === 'checkbox' ? 'menuitemcheckbox' : kind === 'radio' ? 'menuitemradio' : 'menuitem';
      const checkedStr =
        kind === 'checkbox' || kind === 'radio' ? (item.checked ? 'true' : 'false') : undefined;
      return `<button${renderAttrs({
        type: 'button',
        class: `pui-menu-item${dangerClass}`,
        role,
        'aria-checked': checkedStr,
        disabled: item.disabled ? true : undefined,
        tabindex: '-1',
        'data-pui-ctx-item': item.id,
        'data-pui-ctx-kind': kind,
      })}><span>${iconHtml}${escapeHtml(item.label)}</span>${shortcutHtml}</button>`;
    })
    .join('');
}

/**
 * Renders a target region with an invisible cursor anchor, visible always-on trigger button, and top-layer context menu.
 */
export function renderContextMenuHtml(spec: UiContextMenuSpec): string {
  const baseId = safeId(spec.id) ?? `pui-ctx-${++ctxCounter}`;
  const menuId = `${baseId}-menu`;
  const triggerLabel = spec.triggerAriaLabel ?? `Actions for ${spec.targetTitle}`;
  const descHtml = spec.targetDescription
    ? `<span class="pui-ctx-desc">${escapeHtml(spec.targetDescription)}</span>`
    : '';

  return (
    `<div${renderAttrs({
      id: baseId,
      class: 'pui-surface pui-ctx-card',
      'data-theme': spec.theme,
      dir: spec.dir,
      'data-pui-ctx': 'true',
      tabindex: '0',
    })}>` +
    `<span class="pui-ctx-anchor" aria-hidden="true" data-pui-ctx-anchor="true"></span>` +
    `<div class="pui-ctx-copy"><span class="pui-ctx-title">${escapeHtml(spec.targetTitle)}</span>${descHtml}</div>` +
    `<button${renderAttrs({
      type: 'button',
      class: 'pui-btn pui-btn--ghost pui-ctx-trigger',
      command: 'toggle-popover',
      commandfor: menuId,
      popovertarget: menuId,
      'aria-haspopup': 'menu',
      'aria-expanded': 'false',
      'aria-label': triggerLabel,
      'data-pui-ctx-trigger': 'true',
    })}>${renderUiIconSvg('moreVertical', 16)}</button>` +
    `<div${renderAttrs({
      id: menuId,
      class: 'pui-menu-popover',
      popover: 'auto',
      'data-pui-ctx-popover': 'true',
    })}>` +
    `<div${renderAttrs({
      role: 'menu',
      focusgroup: 'menu nomemory',
      'aria-label': spec.menuAriaLabel ?? spec.targetTitle,
      'data-pui-ctx-list': 'true',
    })}>${renderMenuItemsHtml(spec.items ?? [])}</div></div></div>`
  );
}

/**
 * Progressively enhances a rendered ContextMenu with right-click cursor anchoring, visible-button anchoring,
 * Shift+F10 keyboard trigger, and focusgroup fallback navigation.
 */
export function enhanceContextMenu(
  root: HTMLElement,
  options?: {
    onSelect?: (event: UiContextMenuSelectEvent) => void;
    onToggle?: (open: boolean) => void;
  },
): ContextMenuHandle {
  const card = root.matches('[data-pui-ctx]') ? root : root.querySelector<HTMLElement>('[data-pui-ctx]');
  const anchorEl = card?.querySelector<HTMLElement>('[data-pui-ctx-anchor]') ?? null;
  const triggerBtn = card?.querySelector<HTMLButtonElement>('[data-pui-ctx-trigger]') ?? null;
  const popoverEl = card?.querySelector<HTMLElement>('[data-pui-ctx-popover]') ?? null;
  const listEl = card?.querySelector<HTMLElement>('[data-pui-ctx-list]') ?? null;

  let openState = false;
  let lastSource: 'cursor' | 'button' | 'keyboard' = 'button';

  const getItems = (): HTMLElement[] =>
    listEl
      ? Array.from(listEl.querySelectorAll<HTMLElement>('[data-pui-ctx-item]:not(:disabled):not([aria-disabled="true"])'))
      : [];

  const hasNativePopover =
    Boolean(popoverEl) && typeof HTMLElement !== 'undefined' && 'showPopover' in HTMLElement.prototype;

  const setOpenUi = (open: boolean, focusFirst: boolean, restoreFocus: boolean): void => {
    openState = open;
    triggerBtn?.setAttribute('aria-expanded', open ? 'true' : 'false');
    if (popoverEl) {
      popoverEl.classList.toggle('pui-popover-open', open);
    }
    if (open && focusFirst) {
      getItems()[0]?.focus();
    } else if (!open && restoreFocus) {
      (lastSource === 'keyboard' ? card : triggerBtn)?.focus();
    }
    options?.onToggle?.(open);
  };

  const positionFallback = (x: number, y: number): void => {
    if (!popoverEl || typeof window === 'undefined') return;
    if (typeof CSS !== 'undefined' && typeof CSS.supports === 'function' && CSS.supports('position-area: block-end')) {
      return;
    }
    const maxW = Math.max(200, window.innerWidth - 16);
    const maxH = Math.max(160, window.innerHeight - 16);
    popoverEl.style.position = 'fixed';
    popoverEl.style.left = `${Math.max(8, Math.min(x, maxW - 220))}px`;
    popoverEl.style.top = `${Math.max(8, Math.min(y, maxH - 200))}px`;
  };

  const openAt = (x: number, y: number, source: 'cursor' | 'keyboard' = 'cursor'): void => {
    if (!popoverEl) return;
    lastSource = source;
    if (anchorEl) {
      anchorEl.style.left = `${x}px`;
      anchorEl.style.top = `${y}px`;
    }
    positionFallback(x, y);
    if (hasNativePopover && anchorEl) {
      try {
        (popoverEl as HTMLElement & { showPopover: (opts?: { source?: HTMLElement }) => void }).showPopover({
          source: anchorEl,
        });
      } catch {
        popoverEl.showPopover();
      }
    }
    setOpenUi(true, true, false);
  };

  const close = (restoreFocus = true): void => {
    if (!openState) return;
    if (popoverEl && hasNativePopover) {
      try {
        if (popoverEl.matches(':popover-open')) popoverEl.hidePopover();
      } catch {
        // Fallback when :popover-open selector is unavailable
      }
    }
    setOpenUi(false, false, restoreFocus);
  };

  const onContextMenu = (ev: MouseEvent): void => {
    ev.preventDefault();
  };

  const onPointerUp = (ev: PointerEvent): void => {
    if (ev.button === 2 || (ev.button === 0 && ev.ctrlKey)) {
      openAt(ev.clientX, ev.clientY, 'cursor');
    }
  };

  const onTriggerClick = (): void => {
    lastSource = 'button';
    if (!triggerBtn || !popoverEl) return;
    if (!hasNativePopover) {
      if (openState) close(true);
      else {
        const rect = triggerBtn.getBoundingClientRect();
        positionFallback(rect.left, rect.bottom + 4);
        setOpenUi(true, true, false);
      }
    } else {
      const rect = triggerBtn.getBoundingClientRect();
      positionFallback(rect.left, rect.bottom + 4);
    }
  };

  const onNativeToggle = (ev: Event): void => {
    const newState = (ev as Event & { newState?: string }).newState;
    if (newState === 'open') {
      setOpenUi(true, true, false);
    } else if (newState === 'closed') {
      setOpenUi(false, false, false);
    }
  };

  const onListClick = (ev: Event): void => {
    const itemEl = (ev.target as Element | null)?.closest<HTMLElement>('[data-pui-ctx-item]');
    if (!itemEl || itemEl.hasAttribute('disabled') || itemEl.getAttribute('aria-disabled') === 'true') return;
    const id = itemEl.getAttribute('data-pui-ctx-item') ?? '';
    const kind = (itemEl.getAttribute('data-pui-ctx-kind') ?? 'action') as UiMenuItemKind;
    let checked: boolean | undefined;

    if (kind === 'checkbox') {
      const next = itemEl.getAttribute('aria-checked') !== 'true';
      itemEl.setAttribute('aria-checked', next ? 'true' : 'false');
      checked = next;
    } else if (kind === 'radio') {
      listEl?.querySelectorAll<HTMLElement>('[data-pui-ctx-kind="radio"]').forEach((r) => {
        r.setAttribute('aria-checked', r === itemEl ? 'true' : 'false');
      });
      checked = true;
    } else {
      close(true);
    }

    options?.onSelect?.({ id, kind, checked, source: lastSource });
  };

  const onKeyDown = (ev: KeyboardEvent): void => {
    if (!openState) {
      if ((ev.shiftKey && ev.key === 'F10') || ev.key === 'ContextMenu') {
        ev.preventDefault();
        const rect = card?.getBoundingClientRect();
        openAt(rect ? rect.left + 16 : 16, rect ? rect.top + 16 : 16, 'keyboard');
      }
      return;
    }

    if (ev.key === 'Escape') {
      ev.preventDefault();
      close(true);
      return;
    }

    if (ev.key === 'Tab') {
      close(false);
      return;
    }

    const items = getItems();
    if (items.length === 0) return;
    const currentIdx = items.indexOf(document.activeElement as HTMLElement);
    if (ev.key === 'ArrowDown') {
      ev.preventDefault();
      items[(currentIdx + 1) % items.length]?.focus();
    } else if (ev.key === 'ArrowUp') {
      ev.preventDefault();
      items[(currentIdx - 1 + items.length) % items.length]?.focus();
    } else if (ev.key === 'Home') {
      ev.preventDefault();
      items[0]?.focus();
    } else if (ev.key === 'End') {
      ev.preventDefault();
      items[items.length - 1]?.focus();
    }
  };

  const onDocPointerDown = (ev: PointerEvent): void => {
    if (!openState || hasNativePopover) return;
    const target = ev.target instanceof Node ? ev.target : null;
    if (target && card && !card.contains(target)) {
      close(false);
    }
  };

  card?.addEventListener('contextmenu', onContextMenu);
  card?.addEventListener('pointerup', onPointerUp);
  card?.addEventListener('keydown', onKeyDown);
  triggerBtn?.addEventListener('click', onTriggerClick);
  popoverEl?.addEventListener('toggle', onNativeToggle);
  listEl?.addEventListener('click', onListClick);
  if (typeof document !== 'undefined') document.addEventListener('pointerdown', onDocPointerDown);

  return {
    openAt: (x, y) => openAt(x, y, 'cursor'),
    close,
    isOpen: () => openState,
    destroy() {
      card?.removeEventListener('contextmenu', onContextMenu);
      card?.removeEventListener('pointerup', onPointerUp);
      card?.removeEventListener('keydown', onKeyDown);
      triggerBtn?.removeEventListener('click', onTriggerClick);
      popoverEl?.removeEventListener('toggle', onNativeToggle);
      listEl?.removeEventListener('click', onListClick);
      if (typeof document !== 'undefined') document.removeEventListener('pointerdown', onDocPointerDown);
    },
  };
}

/**
 * Interactive controller for a Context Menu supporting right-click and visible button triggers.
 */
export class ContextMenu {
  private container: HTMLElement;
  private options: ContextMenuOptions;
  private handle: ContextMenuHandle | null = null;

  constructor(container: HTMLElement | string, options: ContextMenuOptions) {
    const el = typeof container === 'string' ? document.querySelector<HTMLElement>(container) : container;
    if (!el) throw new Error('ContextMenu: container element not found.');
    this.container = el;
    this.options = { ...options };
    this.render();
  }

  private render(): void {
    this.handle?.destroy();
    if (typeof document !== 'undefined') injectUiStyles(this.container.getRootNode() as Document | ShadowRoot);
    this.container.innerHTML = renderContextMenuHtml(this.options);
    this.handle = enhanceContextMenu(this.container, {
      onSelect: this.options.onSelect,
      onToggle: this.options.onToggle,
    });
  }

  openAt(x: number, y: number): void {
    this.handle?.openAt(x, y);
  }

  close(restoreFocus = true): void {
    this.handle?.close(restoreFocus);
  }

  isOpen(): boolean {
    return this.handle ? this.handle.isOpen() : false;
  }

  update(nextOptions: Partial<ContextMenuOptions>): void {
    this.options = { ...this.options, ...nextOptions };
    this.render();
  }

  destroy(): void {
    this.handle?.destroy();
    this.handle = null;
    this.container.innerHTML = '';
  }
}

export class ContextMenuElement extends (typeof HTMLElement !== 'undefined' ? HTMLElement : class {} as typeof HTMLElement) {
  static get observedAttributes(): string[] {
    return ['target-title', 'target-description', 'theme', 'dir', 'config'];
  }
  private _ctrl: ContextMenu | null = null;
  private _opts: ContextMenuOptions | null = null;
  set options(next: ContextMenuOptions) {
    this._opts = next;
    if (this._ctrl) this._ctrl.update(next);
    else if (this.isConnected) this.mount();
  }
  get options(): ContextMenuOptions | null {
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
    const cfg = rawCfg ? parseUiSpec<Partial<UiContextMenuSpec>>(rawCfg) : null;
    const opts: ContextMenuOptions = {
      ...(cfg ?? {}),
      ...(this._opts ?? {}),
      targetTitle: this._opts?.targetTitle ?? cfg?.targetTitle ?? this.getAttribute('target-title') ?? 'Item',
      ...(this.getAttribute('target-description') ? { targetDescription: this.getAttribute('target-description')! } : {}),
      items: this._opts?.items ?? cfg?.items ?? [],
    };
    if (this._ctrl) this._ctrl.update(opts);
    else this._ctrl = new ContextMenu(this, opts);
  }
}

export function registerContextMenuElement(tagName = 'pallattu-context-menu'): void {
  if (typeof customElements === 'undefined' || customElements.get(tagName)) return;
  customElements.define(tagName, ContextMenuElement);
}

/** @deprecated Use `ContextMenu` instead. */
export { ContextMenu as PallattuContextMenu };
/** @deprecated Use `ContextMenuElement` instead. */
export { ContextMenuElement as PallattuContextMenuElement };
/** @deprecated Use `registerContextMenuElement` instead. */
export { registerContextMenuElement as registerPallattuContextMenuElement };
/** @deprecated Use `ContextMenuOptions` instead. */
export type PallattuContextMenuOptions = ContextMenuOptions;
/** @deprecated Use `ContextMenuHandle` instead. */
export type PallattuContextMenuHandle = ContextMenuHandle;
/** @deprecated Use `ContextMenuElementAttributes` instead. */
export type PallattuContextMenuElementAttributes = ContextMenuElementAttributes;
