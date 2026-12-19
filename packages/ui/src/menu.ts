import { escapeHtml, parseUiSpec, renderAttrs, safeHref, safeId } from './html.js';
import { injectUiStyles } from './tokens.js';
import type {
  UiDirection,
  UiMenuItemKind,
  UiMenuItemSpec,
  UiMenuSpec,
  UiTheme,
  UiValidationIssue,
  UiValidationResult,
} from './types.js';

export type {
  UiDirection,
  UiMenuItemKind,
  UiMenuItemSpec,
  UiMenuSpec,
  UiTheme,
  UiValidationIssue,
  UiValidationResult,
} from './types.js';

export interface UiMenuSelectEvent {
  id: string;
  kind: UiMenuItemKind;
  checked?: boolean;
}

export interface MenuOptions extends UiMenuSpec {
  onSelect?: (event: UiMenuSelectEvent) => void;
  onToggle?: (open: boolean) => void;
}

export interface MenuHandle {
  open: (focusFirst?: boolean) => void;
  close: (restoreFocus?: boolean) => void;
  isOpen: () => boolean;
  destroy: () => void;
}

export interface MenuElementAttributes {
  theme?: UiTheme;
  dir?: UiDirection;
  config?: string;
}

let menuCounter = 0;

const ITEM_KINDS = new Set<UiMenuItemKind>(['action', 'link', 'checkbox', 'radio', 'separator']);

function isRecord(val: unknown): val is Record<string, unknown> {
  return Boolean(val) && typeof val === 'object' && !Array.isArray(val);
}

/**
 * Validates an action menu specification before rendering or mounting.
 */
export function validateMenuSpec(spec: UiMenuSpec): UiValidationResult {
  const issues: UiValidationIssue[] = [];
  if (!isRecord(spec)) {
    issues.push({ path: 'menu', code: 'INVALID_OBJECT', message: 'Menu spec must be an object.' });
    return { valid: false, issues };
  }
  if (typeof spec.triggerLabel !== 'string' || !spec.triggerLabel.trim()) {
    issues.push({ path: 'menu.triggerLabel', code: 'REQUIRED_STRING', message: 'triggerLabel is required.' });
  }
  if (spec.theme !== undefined && spec.theme !== 'light' && spec.theme !== 'dark') {
    issues.push({ path: 'menu.theme', code: 'INVALID_ENUM', message: 'theme must be "light" or "dark".' });
  }
  if (spec.dir !== undefined && spec.dir !== 'ltr' && spec.dir !== 'rtl') {
    issues.push({ path: 'menu.dir', code: 'INVALID_ENUM', message: 'dir must be "ltr" or "rtl".' });
  }
  if (!Array.isArray(spec.items) || spec.items.length === 0) {
    issues.push({ path: 'menu.items', code: 'REQUIRED_ARRAY', message: 'items must be a non-empty array.' });
    return { valid: false, issues };
  }

  const seenIds = new Set<string>();
  spec.items.forEach((item, idx) => {
    if (!isRecord(item)) {
      issues.push({ path: `menu.items[${idx}]`, code: 'INVALID_OBJECT', message: 'Menu item must be an object.' });
      return;
    }
    const kind = item.kind ?? 'action';
    if (!ITEM_KINDS.has(kind)) {
      issues.push({ path: `menu.items[${idx}].kind`, code: 'INVALID_ENUM', message: 'Invalid menu item kind.' });
    }
    if (typeof item.id !== 'string' || !item.id.trim()) {
      issues.push({ path: `menu.items[${idx}].id`, code: 'REQUIRED_STRING', message: 'Item id is required.' });
    } else if (seenIds.has(item.id)) {
      issues.push({ path: `menu.items[${idx}].id`, code: 'DUPLICATE_ID', message: `Duplicate menu item id "${item.id}".` });
    } else {
      seenIds.add(item.id);
    }
    if (kind !== 'separator' && (typeof item.label !== 'string' || !item.label.trim())) {
      issues.push({ path: `menu.items[${idx}].label`, code: 'REQUIRED_STRING', message: 'Item label is required.' });
    }
    if (item.href !== undefined && safeHref(item.href) === null) {
      issues.push({ path: `menu.items[${idx}].href`, code: 'UNSAFE_URL', message: 'Unsafe URL in menu item href.' });
    }
    if (item.formAction !== undefined && safeHref(item.formAction) === null) {
      issues.push({ path: `menu.items[${idx}].formAction`, code: 'UNSAFE_URL', message: 'Unsafe URL in menu item formAction.' });
    }
  });

  return { valid: issues.length === 0, issues };
}

function renderMenuItemHtml(item: UiMenuItemSpec): string {
  const kind: UiMenuItemKind = item.kind && ITEM_KINDS.has(item.kind) ? item.kind : 'action';
  if (kind === 'separator') {
    return '<hr class="pui-menu-sep" aria-hidden="true">';
  }

  const label = escapeHtml(item.label ?? '');
  const shortcutHtml = item.shortcut
    ? `<span class="pui-menu-shortcut" aria-hidden="true">${escapeHtml(item.shortcut)}</span>`
    : '';
  const dangerClass = item.danger ? ' pui-menu-item--danger' : '';
  const href = safeHref(item.href);

  if (kind === 'link' && href && !item.disabled) {
    return `<a${renderAttrs({
      class: `pui-menu-item${dangerClass}`,
      href,
      'data-pui-menu-id': item.id,
      'data-pui-menu-kind': 'link',
    })}><span>${label}</span>${shortcutHtml}</a>`;
  }

  const formAction = safeHref(item.formAction);
  if (kind === 'action' && formAction && !item.disabled) {
    return (
      `<form${renderAttrs({ class: 'pui-inline-form', method: item.formMethod === 'get' ? 'get' : 'post', action: formAction })}>` +
      `<button${renderAttrs({
        type: 'submit',
        class: `pui-menu-item${dangerClass}`,
        'data-pui-menu-id': item.id,
        'data-pui-menu-kind': 'action',
      })}><span>${label}</span>${shortcutHtml}</button></form>`
    );
  }

  const role =
    kind === 'checkbox'
      ? 'menuitemcheckbox'
      : kind === 'radio'
        ? 'menuitemradio'
        : undefined;
  const ariaChecked =
    kind === 'checkbox' || kind === 'radio'
      ? (item.checked ? 'true' : 'false')
      : undefined;

  return `<button${renderAttrs({
    type: 'button',
    class: `pui-menu-item${dangerClass}`,
    role,
    'aria-checked': ariaChecked,
    'data-pui-menu-id': item.id,
    'data-pui-menu-kind': kind,
    'data-pui-radio-group': kind === 'radio' ? (item.group ?? 'default') : undefined,
    disabled: item.disabled ? true : undefined,
  })}><span>${label}</span>${shortcutHtml}</button>`;
}

/**
 * Renders SSR-ready popover menu markup using commandfor/command="toggle-popover" and focusgroup="menu nomemory".
 */
export function renderMenuHtml(spec: UiMenuSpec): string {
  const baseId = safeId(spec.id) ?? `pui-menu-${++menuCounter}`;
  const triggerId = `${baseId}-trigger`;
  const popoverId = `${baseId}-popover`;
  const items = Array.isArray(spec.items) ? spec.items : [];

  const itemsHtml = items.map((item) => renderMenuItemHtml(item)).join('');

  return (
    `<div${renderAttrs({
      id: safeId(spec.id),
      class: 'pui-surface pui-menu-wrap',
      'data-pui-menu': '',
      'data-theme': spec.theme === 'dark' || spec.theme === 'light' ? spec.theme : undefined,
      dir: spec.dir === 'rtl' || spec.dir === 'ltr' ? spec.dir : undefined,
    })}>` +
    `<button${renderAttrs({
      id: triggerId,
      type: 'button',
      class: `pui-btn pui-btn--${spec.triggerVariant ?? 'secondary'}`,
      'aria-haspopup': 'menu',
      'aria-expanded': 'false',
      commandfor: popoverId,
      command: 'toggle-popover',
      'data-pui-menu-trigger': '',
    })}>${escapeHtml(spec.triggerLabel)}</button>` +
    `<div${renderAttrs({
      id: popoverId,
      class: 'pui-surface pui-menu-popover',
      popover: 'auto',
      'data-pui-menu-popover': '',
    })}>` +
    `<div${renderAttrs({
      class: 'pui-menu-list',
      focusgroup: 'menu nomemory',
      'aria-labelledby': spec.ariaLabel ? undefined : triggerId,
      'aria-label': spec.ariaLabel,
      'data-pui-menu-list': '',
    })}>${itemsHtml}</div>` +
    `</div>` +
    `</div>`
  );
}

/**
 * Progressively enhances rendered menu markup with keyboard navigation, checkboxes/radios, and anchor fallbacks.
 */
export function enhanceMenu(
  root: HTMLElement,
  options?: {
    onSelect?: (event: UiMenuSelectEvent) => void;
    onToggle?: (open: boolean) => void;
  },
): MenuHandle {
  const wrap = root.matches('[data-pui-menu]')
    ? root
    : root.querySelector<HTMLElement>('[data-pui-menu]');
  const trigger = wrap?.querySelector<HTMLButtonElement>('[data-pui-menu-trigger]');
  const popover = wrap?.querySelector<HTMLElement>('[data-pui-menu-popover]');
  const list = wrap?.querySelector<HTMLElement>('[data-pui-menu-list]');

  if (!wrap || !trigger || !popover || !list) {
    return {
      open: () => {},
      close: () => {},
      isOpen: () => false,
      destroy: () => {},
    };
  }

  const supportsPopover = typeof HTMLElement !== 'undefined' && Object.hasOwn(HTMLElement.prototype, 'popover');
  const supportsInvoker =
    typeof HTMLButtonElement !== 'undefined' && 'commandForElement' in HTMLButtonElement.prototype;
  const supportsFocusGroup =
    typeof HTMLElement !== 'undefined' && 'focusGroup' in HTMLElement.prototype;
  const supportsAnchorArea =
    typeof CSS !== 'undefined' && typeof CSS.supports === 'function' && CSS.supports('position-area', 'block-end');

  if (!supportsFocusGroup) {
    list.setAttribute('role', 'menu');
    list.querySelectorAll<HTMLElement>('button:not([role]), a:not([role])').forEach((el) => {
      el.setAttribute('role', 'menuitem');
    });
  }

  if (!supportsPopover) {
    popover.hidden = true;
  }

  let enterOnNextOpen = false;

  const getEnabledItems = (): HTMLElement[] =>
    Array.from(list.querySelectorAll<HTMLElement>('.pui-menu-item')).filter((el) => {
      if ((el as HTMLButtonElement).disabled) return false;
      return el.getAttribute('aria-disabled') !== 'true';
    });

  const isOpen = (): boolean => {
    if (supportsPopover && typeof popover.matches === 'function') {
      try {
        return popover.matches(':popover-open');
      } catch {
        return !popover.hidden;
      }
    }
    return !popover.hidden;
  };

  const positionFallback = (): void => {
    if (supportsAnchorArea) return;
    const tRect = trigger.getBoundingClientRect();
    const pRect = popover.getBoundingClientRect();
    const vw = window.innerWidth || 1024;
    const vh = window.innerHeight || 768;
    const top = tRect.bottom + 4 + pRect.height <= vh ? tRect.bottom + 4 : Math.max(8, tRect.top - pRect.height - 4);
    const left = Math.min(Math.max(8, tRect.left), Math.max(8, vw - pRect.width - 8));
    popover.style.top = `${Math.round(top)}px`;
    popover.style.left = `${Math.round(left)}px`;
  };

  const openMenu = (focusFirst = false): void => {
    if (isOpen()) {
      if (focusFirst) getEnabledItems()[0]?.focus();
      return;
    }
    enterOnNextOpen = focusFirst;
    if (supportsPopover && typeof popover.showPopover === 'function') {
      try {
        (popover as unknown as { showPopover: (opts?: { source?: HTMLElement }) => void }).showPopover({
          source: trigger,
        });
      } catch {
        popover.showPopover();
      }
    } else {
      popover.hidden = false;
      trigger.setAttribute('aria-expanded', 'true');
      positionFallback();
      if (focusFirst) getEnabledItems()[0]?.focus();
      enterOnNextOpen = false;
      options?.onToggle?.(true);
    }
  };

  const closeMenu = (restoreFocus = false): void => {
    if (!isOpen()) return;
    if (supportsPopover && typeof popover.hidePopover === 'function') {
      popover.hidePopover();
    } else {
      popover.hidden = true;
      trigger.setAttribute('aria-expanded', 'false');
      options?.onToggle?.(false);
    }
    if (restoreFocus) {
      trigger.focus();
    }
  };

  const onPopoverToggle = (): void => {
    const open = isOpen();
    trigger.setAttribute('aria-expanded', open ? 'true' : 'false');
    if (open) {
      positionFallback();
      if (enterOnNextOpen) {
        enterOnNextOpen = false;
        getEnabledItems()[0]?.focus();
      }
    }
    options?.onToggle?.(open);
  };

  const onTriggerClick = (): void => {
    if (!supportsInvoker) {
      if (isOpen()) closeMenu(false);
      else openMenu(false);
    }
  };

  const onTriggerKeyDown = (event: KeyboardEvent): void => {
    if (event.key === 'ArrowDown') {
      event.preventDefault();
      openMenu(true);
    } else if (event.key === 'Enter' || event.key === ' ') {
      enterOnNextOpen = !isOpen();
    }
  };

  const activateItem = (itemEl: HTMLElement, keepOpen: boolean): void => {
    const id = itemEl.getAttribute('data-pui-menu-id') ?? '';
    const kind = (itemEl.getAttribute('data-pui-menu-kind') ?? 'action') as UiMenuItemKind;
    let checked: boolean | undefined;

    if (kind === 'checkbox') {
      const next = itemEl.getAttribute('aria-checked') !== 'true';
      itemEl.setAttribute('aria-checked', next ? 'true' : 'false');
      checked = next;
    } else if (kind === 'radio') {
      const group = itemEl.getAttribute('data-pui-radio-group') ?? 'default';
      list
        .querySelectorAll<HTMLElement>(`[role="menuitemradio"][data-pui-radio-group="${group}"]`)
        .forEach((radio) => {
          radio.setAttribute('aria-checked', radio === itemEl ? 'true' : 'false');
        });
      checked = true;
    }

    options?.onSelect?.({ id, kind, checked });

    if (!keepOpen && kind !== 'link') {
      closeMenu(true);
    }
  };

  const onListClick = (event: MouseEvent): void => {
    const item = event.target instanceof Element ? event.target.closest<HTMLElement>('.pui-menu-item') : null;
    if (!item || (item as HTMLButtonElement).disabled) return;
    activateItem(item, false);
  };

  const onListKeyDown = (event: KeyboardEvent): void => {
    if (event.key === 'Escape') {
      event.preventDefault();
      closeMenu(true);
      return;
    }
    if (event.key === 'Tab') {
      closeMenu(false);
      return;
    }

    const active = event.target instanceof HTMLElement ? event.target.closest<HTMLElement>('.pui-menu-item') : null;
    if (event.key === ' ' && active && active.getAttribute('data-pui-menu-kind') === 'checkbox') {
      event.preventDefault();
      activateItem(active, true);
      return;
    }

    if (!supportsFocusGroup && ['ArrowDown', 'ArrowUp', 'Home', 'End'].includes(event.key)) {
      const items = getEnabledItems();
      if (items.length === 0) return;
      const curIdx = active ? items.indexOf(active) : -1;
      let nextIdx = 0;
      if (event.key === 'End') nextIdx = items.length - 1;
      else if (event.key === 'ArrowDown') nextIdx = curIdx >= 0 ? (curIdx + 1) % items.length : 0;
      else if (event.key === 'ArrowUp') nextIdx = curIdx >= 0 ? (curIdx - 1 + items.length) % items.length : items.length - 1;
      event.preventDefault();
      items[nextIdx]?.focus();
    }
  };

  const onDocumentFocusIn = (event: FocusEvent): void => {
    if (!isOpen()) return;
    const target = event.target;
    if (target instanceof Node && !wrap.contains(target)) {
      closeMenu(false);
    }
  };

  const onDocumentClick = (event: MouseEvent): void => {
    if (supportsPopover || !isOpen()) return;
    const target = event.target;
    if (target instanceof Node && !wrap.contains(target)) {
      closeMenu(false);
    }
  };

  popover.addEventListener('toggle', onPopoverToggle);
  trigger.addEventListener('click', onTriggerClick);
  trigger.addEventListener('keydown', onTriggerKeyDown);
  list.addEventListener('click', onListClick);
  list.addEventListener('keydown', onListKeyDown);
  wrap.ownerDocument.addEventListener('focusin', onDocumentFocusIn);
  wrap.ownerDocument.addEventListener('click', onDocumentClick);

  return {
    open: openMenu,
    close: closeMenu,
    isOpen,
    destroy: () => {
      popover.removeEventListener('toggle', onPopoverToggle);
      trigger.removeEventListener('click', onTriggerClick);
      trigger.removeEventListener('keydown', onTriggerKeyDown);
      list.removeEventListener('click', onListClick);
      list.removeEventListener('keydown', onListKeyDown);
      wrap.ownerDocument.removeEventListener('focusin', onDocumentFocusIn);
      wrap.ownerDocument.removeEventListener('click', onDocumentClick);
    },
  };
}

/**
 * Interactive popover action menu controller.
 */
export class Menu {
  private readonly container: HTMLElement;
  private options: MenuOptions;
  private handle: MenuHandle | null = null;

  constructor(container: HTMLElement, options: MenuOptions) {
    this.container = container;
    this.options = options;
    this.mount();
  }

  private mount(): void {
    injectUiStyles(this.container.ownerDocument);
    this.handle?.destroy();
    this.container.innerHTML = renderMenuHtml(this.options);
    this.handle = enhanceMenu(this.container, {
      onSelect: (ev) => this.options.onSelect?.(ev),
      onToggle: (open) => this.options.onToggle?.(open),
    });
  }

  open(focusFirst = false): void {
    this.handle?.open(focusFirst);
  }

  close(restoreFocus = false): void {
    this.handle?.close(restoreFocus);
  }

  isOpen(): boolean {
    return this.handle?.isOpen() ?? false;
  }

  update(nextOptions: Partial<MenuOptions>): void {
    this.options = { ...this.options, ...nextOptions };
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

/**
 * SSR-safe Custom Element wrapper for Menu (<pallattu-menu>).
 */
export class MenuElement extends BaseElement {
  static observedAttributes = ['theme', 'dir', 'config'];

  private _menu: Menu | null = null;
  private _options: Partial<MenuOptions> | undefined;
  private _theme: UiTheme | undefined;
  private _dir: UiDirection | undefined;

  get menu(): Menu | null {
    return this._menu;
  }

  get options(): Partial<MenuOptions> | undefined {
    return this._options;
  }

  set options(value: Partial<MenuOptions> | undefined) {
    this._options = value;
    if (this.isConnected) this.mount();
  }

  connectedCallback(): void {
    this.mount();
  }

  disconnectedCallback(): void {
    if (this._menu) {
      this._menu.destroy();
      this._menu = null;
    }
  }

  attributeChangedCallback(name: string, _oldValue: string | null, newValue: string | null): void {
    if (name === 'theme') {
      this._theme = newValue === 'dark' || newValue === 'light' ? newValue : undefined;
    } else if (name === 'dir') {
      this._dir = newValue === 'rtl' || newValue === 'ltr' ? newValue : undefined;
    } else if (name === 'config' && newValue) {
      this._options = parseUiSpec<Partial<MenuOptions>>(newValue);
    }
    if (this.isConnected) {
      this.mount();
    }
  }

  private resolveOptions(): MenuOptions | null {
    let base: Partial<MenuOptions> = this._options ? { ...this._options } : {};
    if (!base.items) {
      const attrConfig = this.getAttribute('config');
      const scriptEl = this.querySelector('script[type="application/json"]');
      const raw = attrConfig ?? scriptEl?.textContent?.trim();
      if (raw) {
        base = { ...parseUiSpec<Partial<MenuOptions>>(raw), ...base };
      }
    }
    if (typeof base.triggerLabel !== 'string' || !Array.isArray(base.items) || base.items.length === 0) {
      return null;
    }

    return {
      ...base,
      triggerLabel: base.triggerLabel,
      items: base.items,
      theme: this._theme ?? base.theme,
      dir: this._dir ?? base.dir,
      onSelect: (event) => {
        base.onSelect?.(event);
        this.dispatchEvent(
          new CustomEvent<UiMenuSelectEvent>('pui-menu-select', {
            detail: event,
            bubbles: true,
            composed: true,
          }),
        );
      },
      onToggle: (open) => {
        base.onToggle?.(open);
        this.dispatchEvent(
          new CustomEvent<{ open: boolean }>('pui-menu-toggle', {
            detail: { open },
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
    this._menu?.destroy();
    this._menu = new Menu(this, resolved);
  }
}

/**
 * Registers the <pallattu-menu> Custom Element when running in a browser environment.
 */
export function registerMenuElement(tagName = 'pallattu-menu'): void {
  if (typeof customElements === 'undefined') return;
  if (!customElements.get(tagName)) {
    customElements.define(tagName, MenuElement);
  }
}

/** @deprecated Use `Menu` instead. */
export { Menu as PallattuMenu };
/** @deprecated Use `MenuElement` instead. */
export { MenuElement as PallattuMenuElement };
/** @deprecated Use `registerMenuElement` instead. */
export { registerMenuElement as registerPallattuMenuElement };
/** @deprecated Use `MenuOptions` instead. */
export type PallattuMenuOptions = MenuOptions;
/** @deprecated Use `MenuHandle` instead. */
export type PallattuMenuHandle = MenuHandle;
/** @deprecated Use `MenuElementAttributes` instead. */
export type PallattuMenuElementAttributes = MenuElementAttributes;
