import { escapeHtml, parseUiSpec, renderAttrs, safeHref, safeId } from './html.js';
import { renderUiIconSvg } from './icons.js';
import { injectUiStyles } from './tokens.js';
import type {
  UiActionSpec,
  UiDialogClosedBy,
  UiDialogSpec,
  UiDialogVariant,
  UiDirection,
  UiTheme,
  UiValidationIssue,
  UiValidationResult,
} from './types.js';

export type {
  UiActionSpec,
  UiDialogClosedBy,
  UiDialogSpec,
  UiDialogVariant,
  UiDirection,
  UiTheme,
  UiValidationIssue,
  UiValidationResult,
} from './types.js';

export interface UiDialogCloseEvent {
  returnValue: string;
}

export interface DialogOptions extends UiDialogSpec {
  onOpen?: () => void;
  onClose?: (event: UiDialogCloseEvent) => void;
  onBeforeClose?: () => boolean | void;
}

export interface DialogHandle {
  open: () => void;
  close: (returnValue?: string) => void;
  isOpen: () => boolean;
  destroy: () => void;
}

export interface DialogElementAttributes {
  theme?: UiTheme;
  dir?: UiDirection;
  variant?: UiDialogVariant;
  'closed-by'?: UiDialogClosedBy;
  open?: boolean | string;
  config?: string;
}

let dialogCounter = 0;

const VARIANTS = new Set<UiDialogVariant>(['modal', 'drawer-end', 'drawer-start']);
const CLOSED_BY = new Set<UiDialogClosedBy>(['any', 'closerequest', 'none']);

function isRecord(val: unknown): val is Record<string, unknown> {
  return Boolean(val) && typeof val === 'object' && !Array.isArray(val);
}

function checkDialogAction(
  action: unknown,
  path: string,
  issues: UiValidationIssue[],
): void {
  if (!isRecord(action)) {
    issues.push({ path, code: 'INVALID_OBJECT', message: 'Dialog action must be an object.' });
    return;
  }
  if (typeof action.label !== 'string' || !action.label.trim()) {
    issues.push({ path: `${path}.label`, code: 'REQUIRED_STRING', message: 'Action label is required.' });
  }
  if (action.href !== undefined && safeHref(action.href) === null) {
    issues.push({ path: `${path}.href`, code: 'UNSAFE_URL', message: 'Unsafe URL in action href.' });
  }
  if (action.formAction !== undefined && safeHref(action.formAction) === null) {
    issues.push({ path: `${path}.formAction`, code: 'UNSAFE_URL', message: 'Unsafe URL in action formAction.' });
  }
}

/**
 * Validates a modal dialog or slide-over drawer specification.
 */
export function validateDialogSpec(spec: UiDialogSpec): UiValidationResult {
  const issues: UiValidationIssue[] = [];
  if (!isRecord(spec)) {
    issues.push({ path: 'dialog', code: 'INVALID_OBJECT', message: 'Dialog spec must be an object.' });
    return { valid: false, issues };
  }
  if (typeof spec.title !== 'string' || !spec.title.trim()) {
    issues.push({ path: 'dialog.title', code: 'REQUIRED_STRING', message: 'Dialog title is required.' });
  }
  if (typeof spec.body !== 'string') {
    issues.push({ path: 'dialog.body', code: 'REQUIRED_STRING', message: 'Dialog body must be a string.' });
  }
  if (spec.variant !== undefined && !VARIANTS.has(spec.variant)) {
    issues.push({ path: 'dialog.variant', code: 'INVALID_ENUM', message: 'Invalid dialog variant.' });
  }
  if (spec.closedBy !== undefined && !CLOSED_BY.has(spec.closedBy)) {
    issues.push({ path: 'dialog.closedBy', code: 'INVALID_ENUM', message: 'Invalid closedBy policy.' });
  }
  if (spec.theme !== undefined && spec.theme !== 'light' && spec.theme !== 'dark') {
    issues.push({ path: 'dialog.theme', code: 'INVALID_ENUM', message: 'theme must be "light" or "dark".' });
  }
  if (spec.dir !== undefined && spec.dir !== 'ltr' && spec.dir !== 'rtl') {
    issues.push({ path: 'dialog.dir', code: 'INVALID_ENUM', message: 'dir must be "ltr" or "rtl".' });
  }
  if (spec.primaryAction !== undefined) {
    checkDialogAction(spec.primaryAction, 'dialog.primaryAction', issues);
  }
  if (spec.secondaryAction !== undefined) {
    checkDialogAction(spec.secondaryAction, 'dialog.secondaryAction', issues);
  }
  return { valid: issues.length === 0, issues };
}

function renderFooterAction(
  action: UiActionSpec & { returnValue?: string; autofocus?: boolean },
  defaultVariant: 'primary' | 'secondary',
): string {
  const variant = action.variant ?? defaultVariant;
  const cls = `pui-btn pui-btn--${variant}`;
  const href = safeHref(action.href);
  if (href && !action.disabled) {
    return `<a${renderAttrs({
      id: safeId(action.id),
      class: cls,
      href,
      'aria-label': action.ariaLabel,
    })}>${escapeHtml(action.label)}</a>`;
  }
  const formAction = safeHref(action.formAction);
  if (formAction && !action.disabled) {
    return `<button${renderAttrs({
      id: safeId(action.id),
      type: 'submit',
      class: cls,
      formaction: formAction,
      formmethod: action.formMethod === 'get' ? 'get' : 'post',
      autofocus: action.autofocus ? true : undefined,
      'aria-label': action.ariaLabel,
    })}>${escapeHtml(action.label)}</button>`;
  }
  return `<button${renderAttrs({
    id: safeId(action.id),
    type: 'submit',
    class: cls,
    value: action.returnValue ?? action.id ?? variant,
    disabled: action.disabled ? true : undefined,
    autofocus: action.autofocus ? true : undefined,
    'aria-label': action.ariaLabel,
    'data-pui-action': action.dataAction,
  })}>${escapeHtml(action.label)}</button>`;
}

/**
 * Renders SSR-ready native <dialog> markup (modal or slide-over drawer) with optional trigger button.
 */
export function renderDialogHtml(spec: UiDialogSpec): string {
  const dialogId = safeId(spec.id) ?? `pui-dialog-${++dialogCounter}`;
  const titleId = `${dialogId}-title`;
  const variant: UiDialogVariant = spec.variant && VARIANTS.has(spec.variant) ? spec.variant : 'modal';
  const closedBy: UiDialogClosedBy = spec.closedBy && CLOSED_BY.has(spec.closedBy)
    ? spec.closedBy
    : 'closerequest';
  const closeLabel = spec.closeLabel ?? 'Close dialog';
  const triggerHtml = spec.triggerLabel
    ? `<button${renderAttrs({
        type: 'button',
        class: `pui-btn pui-btn--${spec.triggerVariant ?? 'secondary'}`,
        command: 'show-modal',
        commandfor: dialogId,
        'data-pui-dialog-trigger': dialogId,
      })}>${escapeHtml(spec.triggerLabel)}</button>`
    : '';

  const footerItems: string[] = [];
  if (spec.secondaryAction) {
    footerItems.push(renderFooterAction(spec.secondaryAction, 'secondary'));
  }
  if (spec.primaryAction) {
    footerItems.push(renderFooterAction(spec.primaryAction, 'primary'));
  }
  const footerHtml = footerItems.length
    ? `<form method="dialog" class="pui-dialog-footer">${footerItems.join('')}</form>`
    : '';

  const dialogHtml =
    `<dialog${renderAttrs({
      id: dialogId,
      class: `pui-surface pui-dialog pui-dialog--${variant}`,
      'aria-labelledby': titleId,
      closedby: closedBy,
      'data-pui-dialog': '',
      'data-pui-closedby': closedBy,
      'data-theme': spec.theme === 'dark' || spec.theme === 'light' ? spec.theme : undefined,
      dir: spec.dir === 'rtl' || spec.dir === 'ltr' ? spec.dir : undefined,
    })}>` +
    `<header class="pui-dialog-header">` +
    `<h1 id="${titleId}" class="pui-dialog-title">${escapeHtml(spec.title)}</h1>` +
    `<button${renderAttrs({
      type: 'button',
      class: 'pui-btn pui-btn--ghost pui-dialog-close',
      'data-pui-dialog-close': '',
      'aria-label': closeLabel,
    })}>${renderUiIconSvg('close', 16)}</button>` +
    `</header>` +
    `<div class="pui-dialog-body"><p>${escapeHtml(spec.body)}</p></div>` +
    `${footerHtml}</dialog>`;

  return `${triggerHtml}${dialogHtml}`;
}

function isPointerOutsideDialog(event: PointerEvent, dialog: HTMLDialogElement): boolean {
  const rect = dialog.getBoundingClientRect();
  return (
    event.clientX < rect.left ||
    event.clientX > rect.right ||
    event.clientY < rect.top ||
    event.clientY > rect.bottom
  );
}

/**
 * Progressively enhances native <dialog> markup with returnValue reset, cancel guards, and fallbacks.
 */
export function enhanceDialog(
  root: HTMLElement,
  options?: {
    onOpen?: () => void;
    onClose?: (event: UiDialogCloseEvent) => void;
    onBeforeClose?: () => boolean | void;
  },
): DialogHandle {
  const dialog = root.matches('dialog[data-pui-dialog]')
    ? (root as HTMLDialogElement)
    : root.querySelector<HTMLDialogElement>('dialog[data-pui-dialog]');
  if (!dialog) {
    return {
      open: () => {},
      close: () => {},
      isOpen: () => false,
      destroy: () => {},
    };
  }

  const dialogId = dialog.id;
  const trigger = dialogId
    ? root.querySelector<HTMLButtonElement>(`[data-pui-dialog-trigger="${dialogId}"], [commandfor="${dialogId}"]`)
    : null;
  const closeBtn = dialog.querySelector<HTMLButtonElement>('[data-pui-dialog-close]');
  const supportsInvoker =
    typeof HTMLButtonElement !== 'undefined' && 'commandForElement' in HTMLButtonElement.prototype;
  const supportsClosedBy =
    typeof HTMLDialogElement !== 'undefined' && 'closedBy' in HTMLDialogElement.prototype;
  const closedBy = dialog.getAttribute('data-pui-closedby') ?? 'closerequest';

  const open = (): void => {
    if (dialog.open) return;
    if (typeof dialog.showModal === 'function') {
      dialog.showModal();
    } else {
      dialog.setAttribute('open', '');
    }
    options?.onOpen?.();
  };

  const close = (returnValue = ''): void => {
    if (!dialog.open) return;
    if (typeof dialog.close === 'function') {
      dialog.close(returnValue);
    } else {
      dialog.removeAttribute('open');
      options?.onClose?.({ returnValue });
    }
  };

  const onTriggerClick = (): void => {
    if (!supportsInvoker) {
      open();
    } else if (dialog.open) {
      options?.onOpen?.();
    }
  };

  const onCloseBtnClick = (): void => {
    if (options?.onBeforeClose?.() === false) return;
    close('dismiss');
  };

  const onCancel = (event: Event): void => {
    if (closedBy === 'none' && event.cancelable) {
      event.preventDefault();
      return;
    }
    if (options?.onBeforeClose?.() === false && event.cancelable) {
      event.preventDefault();
    }
  };

  const onClose = (): void => {
    const returnValue = dialog.returnValue ?? '';
    dialog.returnValue = '';
    options?.onClose?.({ returnValue });
  };

  let pressedOutside = false;
  const onPointerDown = (event: PointerEvent): void => {
    if (!supportsClosedBy && closedBy === 'any') {
      pressedOutside = isPointerOutsideDialog(event, dialog);
    }
  };
  const onPointerUp = (event: PointerEvent): void => {
    if (!supportsClosedBy && closedBy === 'any' && pressedOutside && isPointerOutsideDialog(event, dialog)) {
      pressedOutside = false;
      if (options?.onBeforeClose?.() !== false) {
        close('');
      }
    }
    pressedOutside = false;
  };

  trigger?.addEventListener('click', onTriggerClick);
  closeBtn?.addEventListener('click', onCloseBtnClick);
  dialog.addEventListener('cancel', onCancel);
  dialog.addEventListener('close', onClose);
  dialog.addEventListener('pointerdown', onPointerDown);
  dialog.addEventListener('pointerup', onPointerUp);

  return {
    open,
    close,
    isOpen: () => dialog.open,
    destroy: () => {
      trigger?.removeEventListener('click', onTriggerClick);
      closeBtn?.removeEventListener('click', onCloseBtnClick);
      dialog.removeEventListener('cancel', onCancel);
      dialog.removeEventListener('close', onClose);
      dialog.removeEventListener('pointerdown', onPointerDown);
      dialog.removeEventListener('pointerup', onPointerUp);
    },
  };
}

/**
 * Interactive native <dialog> / drawer controller.
 */
export class Dialog {
  private readonly container: HTMLElement;
  private options: DialogOptions;
  private handle: DialogHandle | null = null;

  constructor(container: HTMLElement, options: DialogOptions) {
    this.container = container;
    this.options = options;
    this.mount();
  }

  private mount(): void {
    injectUiStyles(this.container.ownerDocument);
    this.handle?.destroy();
    this.container.innerHTML = renderDialogHtml(this.options);
    this.handle = enhanceDialog(this.container, {
      onOpen: () => this.options.onOpen?.(),
      onClose: (ev) => this.options.onClose?.(ev),
      onBeforeClose: () => this.options.onBeforeClose?.(),
    });
    if (this.options.open) {
      this.open();
    }
  }

  open(): void {
    this.handle?.open();
  }

  close(returnValue?: string): void {
    this.handle?.close(returnValue);
  }

  isOpen(): boolean {
    return this.handle?.isOpen() ?? false;
  }

  update(nextOptions: Partial<DialogOptions>): void {
    const wasOpen = this.isOpen();
    this.options = { ...this.options, ...nextOptions, open: nextOptions.open ?? wasOpen };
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
 * SSR-safe Custom Element wrapper for Dialog (<pallattu-dialog>).
 */
export class DialogElement extends BaseElement {
  static observedAttributes = ['theme', 'dir', 'variant', 'closed-by', 'open', 'config'];

  private _dialog: Dialog | null = null;
  private _options: Partial<DialogOptions> | undefined;
  private _theme: UiTheme | undefined;
  private _dir: UiDirection | undefined;
  private _variant: UiDialogVariant | undefined;
  private _closedBy: UiDialogClosedBy | undefined;
  private _openAttr: boolean | undefined;
  private _snapshotOpen = false;

  get dialog(): Dialog | null {
    return this._dialog;
  }

  get options(): Partial<DialogOptions> | undefined {
    return this._options;
  }

  set options(value: Partial<DialogOptions> | undefined) {
    this._options = value;
    if (this.isConnected) this.mount();
  }

  open(): void {
    this._dialog?.open();
  }

  close(returnValue?: string): void {
    this._dialog?.close(returnValue);
  }

  connectedCallback(): void {
    this.mount();
  }

  disconnectedCallback(): void {
    if (this._dialog) {
      this._snapshotOpen = this._dialog.isOpen();
      this._dialog.destroy();
      this._dialog = null;
    }
  }

  attributeChangedCallback(name: string, _oldValue: string | null, newValue: string | null): void {
    if (name === 'theme') {
      this._theme = newValue === 'dark' || newValue === 'light' ? newValue : undefined;
    } else if (name === 'dir') {
      this._dir = newValue === 'rtl' || newValue === 'ltr' ? newValue : undefined;
    } else if (name === 'variant') {
      this._variant = newValue && VARIANTS.has(newValue as UiDialogVariant)
        ? (newValue as UiDialogVariant)
        : undefined;
    } else if (name === 'closed-by') {
      this._closedBy = newValue && CLOSED_BY.has(newValue as UiDialogClosedBy)
        ? (newValue as UiDialogClosedBy)
        : undefined;
    } else if (name === 'open') {
      this._openAttr = parseBoolAttr(newValue);
    } else if (name === 'config' && newValue) {
      this._options = parseUiSpec<Partial<DialogOptions>>(newValue);
    }
    if (this.isConnected) {
      this.mount();
    }
  }

  private resolveOptions(): DialogOptions | null {
    let base: Partial<DialogOptions> = this._options ? { ...this._options } : {};
    if (!base.title) {
      const attrConfig = this.getAttribute('config');
      const scriptEl = this.querySelector('script[type="application/json"]');
      const raw = attrConfig ?? scriptEl?.textContent?.trim();
      if (raw) {
        base = { ...parseUiSpec<Partial<DialogOptions>>(raw), ...base };
      }
    }
    if (typeof base.title !== 'string' || typeof base.body !== 'string') return null;

    return {
      ...base,
      title: base.title,
      body: base.body,
      variant: this._variant ?? base.variant,
      closedBy: this._closedBy ?? base.closedBy,
      open: this._snapshotOpen || this._openAttr || base.open,
      theme: this._theme ?? base.theme,
      dir: this._dir ?? base.dir,
      onOpen: () => {
        base.onOpen?.();
        this.dispatchEvent(new CustomEvent('pui-dialog-open', { bubbles: true, composed: true }));
      },
      onClose: (event) => {
        base.onClose?.(event);
        this.dispatchEvent(
          new CustomEvent<UiDialogCloseEvent>('pui-dialog-close', {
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
    this._dialog?.destroy();
    this._dialog = new Dialog(this, resolved);
    this._snapshotOpen = false;
  }
}

/**
 * Registers the <pallattu-dialog> Custom Element when running in a browser environment.
 */
export function registerDialogElement(tagName = 'pallattu-dialog'): void {
  if (typeof customElements === 'undefined') return;
  if (!customElements.get(tagName)) {
    customElements.define(tagName, DialogElement);
  }
}

/** @deprecated Use `Dialog` instead. */
export { Dialog as PallattuDialog };
/** @deprecated Use `DialogElement` instead. */
export { DialogElement as PallattuDialogElement };
/** @deprecated Use `registerDialogElement` instead. */
export { registerDialogElement as registerPallattuDialogElement };
/** @deprecated Use `DialogOptions` instead. */
export type PallattuDialogOptions = DialogOptions;
/** @deprecated Use `DialogHandle` instead. */
export type PallattuDialogHandle = DialogHandle;
/** @deprecated Use `DialogElementAttributes` instead. */
export type PallattuDialogElementAttributes = DialogElementAttributes;
