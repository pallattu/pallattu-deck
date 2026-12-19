import { escapeHtml, parseUiSpec, renderAttrs, safeId } from './html.js';
import { renderUiIconSvg } from './icons.js';
import { injectUiStyles } from './tokens.js';
import type {
  UiDirection,
  UiTheme,
  UiToolbarGroupSpec,
  UiToolbarItemSpec,
  UiToolbarSpec,
  UiValidationIssue,
  UiValidationResult,
} from './types.js';

export type {
  UiDirection,
  UiTheme,
  UiToolbarGroupSpec,
  UiToolbarItemSpec,
  UiToolbarSpec,
  UiValidationIssue,
  UiValidationResult,
} from './types.js';

export interface UiToolbarActionEvent {
  groupId: string;
  item: UiToolbarItemSpec;
  pressed?: boolean;
}

export interface ToolbarOptions extends UiToolbarSpec {
  onAction?: (event: UiToolbarActionEvent) => void;
}

export interface ToolbarHandle {
  getPressedMap: () => Record<string, boolean>;
  setPressed: (itemId: string, pressed: boolean) => void;
  destroy: () => void;
}

export interface ToolbarElementAttributes {
  'aria-label'?: string;
  orientation?: 'horizontal' | 'vertical';
  theme?: UiTheme;
  dir?: UiDirection;
  config?: string;
}

let toolbarCounter = 0;

function isRecord(val: unknown): val is Record<string, unknown> {
  return Boolean(val) && typeof val === 'object' && !Array.isArray(val);
}

/**
 * Validates a toolbar specification before rendering or mounting.
 */
export function validateToolbarSpec(spec: UiToolbarSpec): UiValidationResult {
  const issues: UiValidationIssue[] = [];
  if (!isRecord(spec)) {
    issues.push({ path: 'toolbar', code: 'INVALID_OBJECT', message: 'Toolbar spec must be an object.' });
    return { valid: false, issues };
  }
  if (spec.orientation !== undefined && spec.orientation !== 'horizontal' && spec.orientation !== 'vertical') {
    issues.push({ path: 'toolbar.orientation', code: 'INVALID_ENUM', message: 'orientation must be "horizontal" or "vertical".' });
  }
  if (spec.theme !== undefined && spec.theme !== 'light' && spec.theme !== 'dark') {
    issues.push({ path: 'toolbar.theme', code: 'INVALID_ENUM', message: 'theme must be "light" or "dark".' });
  }
  if (spec.dir !== undefined && spec.dir !== 'ltr' && spec.dir !== 'rtl') {
    issues.push({ path: 'toolbar.dir', code: 'INVALID_ENUM', message: 'dir must be "ltr" or "rtl".' });
  }
  if (!Array.isArray(spec.groups)) {
    issues.push({ path: 'toolbar.groups', code: 'INVALID_ARRAY', message: 'groups must be an array.' });
    return { valid: false, issues };
  }
  const seenItemIds = new Set<string>();
  spec.groups.forEach((group, gIdx) => {
    if (!isRecord(group)) {
      issues.push({ path: `toolbar.groups[${gIdx}]`, code: 'INVALID_OBJECT', message: 'Toolbar group must be an object.' });
      return;
    }
    if (typeof group.ariaLabel !== 'string' || !group.ariaLabel.trim()) {
      issues.push({ path: `toolbar.groups[${gIdx}].ariaLabel`, code: 'REQUIRED_STRING', message: 'Group ariaLabel is required.' });
    }
    if (!Array.isArray(group.items)) {
      issues.push({ path: `toolbar.groups[${gIdx}].items`, code: 'INVALID_ARRAY', message: 'Group items must be an array.' });
      return;
    }
    group.items.forEach((item, iIdx) => {
      if (!isRecord(item)) {
        issues.push({ path: `toolbar.groups[${gIdx}].items[${iIdx}]`, code: 'INVALID_OBJECT', message: 'Toolbar item must be an object.' });
        return;
      }
      if (typeof item.id !== 'string' || !item.id.trim()) {
        issues.push({ path: `toolbar.groups[${gIdx}].items[${iIdx}].id`, code: 'REQUIRED_STRING', message: 'Item id is required.' });
      } else if (seenItemIds.has(item.id)) {
        issues.push({ path: `toolbar.groups[${gIdx}].items[${iIdx}].id`, code: 'DUPLICATE_ID', message: `Duplicate toolbar item id "${item.id}".` });
      } else {
        seenItemIds.add(item.id);
      }
      if (typeof item.label !== 'string' || !item.label.trim()) {
        issues.push({ path: `toolbar.groups[${gIdx}].items[${iIdx}].label`, code: 'REQUIRED_STRING', message: 'Item label is required.' });
      }
    });
  });
  return { valid: issues.length === 0, issues };
}

/**
 * Renders an accessible single-tab-stop toolbar with groups, separators, and toggle/action buttons.
 */
export function renderToolbarHtml(spec: UiToolbarSpec): string {
  const baseId = safeId(spec.id) ?? `pui-toolbar-${++toolbarCounter}`;
  const groups = Array.isArray(spec.groups) ? spec.groups : [];
  const vertical = spec.orientation === 'vertical';
  const focusGroupVal = vertical ? 'toolbar wrap block' : 'toolbar wrap';
  const sepOrientation = vertical ? 'horizontal' : 'vertical';

  const groupsHtml = groups
    .map((group, gIdx) => {
      const items = Array.isArray(group.items) ? group.items : [];
      const btnsHtml = items
        .map((item) => {
          const isToggle = item.kind === 'toggle' || item.pressed !== undefined || Boolean(group.exclusive);
          const iconHtml = item.icon ? renderUiIconSvg(item.icon, 15) : '';
          const textHtml = item.iconOnly ? '' : `<span>${escapeHtml(item.label)}</span>`;
          const titleAttr = item.shortcut ? `${item.label} (${item.shortcut})` : item.iconOnly ? item.label : undefined;
          return `<button${renderAttrs({
            type: 'button',
            class: 'pui-toolbar-btn',
            'aria-label': item.iconOnly ? item.label : undefined,
            title: titleAttr,
            'aria-pressed': isToggle ? (item.pressed ? 'true' : 'false') : undefined,
            'aria-disabled': item.disabled ? 'true' : undefined,
            'data-pui-tb-item': item.id,
            'data-pui-tb-group': group.id,
            'data-pui-tb-kind': isToggle ? 'toggle' : 'action',
          })}>${iconHtml}${textHtml}</button>`;
        })
        .join('');
      const sepHtml =
        gIdx > 0
          ? `<span class="pui-toolbar-sep" role="separator" aria-orientation="${sepOrientation}"></span>`
          : '';
      return (
        `${sepHtml}<div${renderAttrs({
          class: 'pui-toolbar-group',
          role: 'group',
          'aria-label': group.ariaLabel,
          'data-pui-tb-group-el': group.id,
          'data-pui-tb-exclusive': group.exclusive ? 'true' : 'false',
        })}>${btnsHtml}</div>`
      );
    })
    .join('');

  return (
    `<div${renderAttrs({
      id: baseId,
      class: 'pui-surface',
      'data-theme': spec.theme,
      dir: spec.dir,
      'data-pui-toolbar-wrap': 'true',
    })}>` +
    `<div${renderAttrs({
      class: 'pui-toolbar',
      role: 'toolbar',
      focusgroup: focusGroupVal,
      'aria-label': spec.ariaLabel ?? 'Toolbar',
      'aria-orientation': vertical ? 'vertical' : 'horizontal',
      'aria-controls': safeId(spec.ariaControls),
      'data-pui-toolbar': 'true',
    })}>${groupsHtml}</div>` +
    `<p class="pui-sr-only" role="status" aria-live="polite" data-pui-toolbar-live="true"></p>` +
    `</div>`
  );
}

/**
 * Progressively enhances a rendered toolbar with roving tabindex fallback (when focusgroup is absent),
 * toggle / exclusive group state management, and live-region feedback.
 */
export function enhanceToolbar(
  root: HTMLElement,
  options?: {
    groups?: UiToolbarGroupSpec[];
    onAction?: (event: UiToolbarActionEvent) => void;
  },
): ToolbarHandle {
  const wrap = root.matches('[data-pui-toolbar-wrap]') ? root : root.querySelector<HTMLElement>('[data-pui-toolbar-wrap]');
  const bar = wrap?.querySelector<HTMLElement>('[data-pui-toolbar]') ?? null;
  const live = wrap?.querySelector<HTMLElement>('[data-pui-toolbar-live]') ?? null;
  const buttons = bar ? Array.from(bar.querySelectorAll<HTMLButtonElement>('[data-pui-tb-item]')) : [];

  const itemLookup = new Map<string, UiToolbarItemSpec>();
  for (const grp of options?.groups ?? []) {
    for (const item of grp.items) itemLookup.set(item.id, item);
  }

  const supportsFocusGroup = typeof HTMLElement !== 'undefined' && 'focusGroup' in HTMLElement.prototype;
  if (!supportsFocusGroup && buttons.length > 0) {
    buttons.forEach((btn, idx) => {
      btn.tabIndex = idx === 0 ? 0 : -1;
    });
  }

  const onFocusIn = (ev: FocusEvent): void => {
    if (supportsFocusGroup) return;
    const btn = (ev.target as Element | null)?.closest<HTMLButtonElement>('[data-pui-tb-item]');
    if (!btn || !buttons.includes(btn)) return;
    buttons.forEach((b) => {
      b.tabIndex = b === btn ? 0 : -1;
    });
  };

  const onKeyDown = (ev: KeyboardEvent): void => {
    if (supportsFocusGroup || !bar || buttons.length === 0) return;
    const current = (ev.target as Element | null)?.closest<HTMLButtonElement>('[data-pui-tb-item]');
    if (!current) return;
    const currentIdx = buttons.indexOf(current);
    if (currentIdx < 0) return;

    const vertical = bar.getAttribute('aria-orientation') === 'vertical';
    const isRtl =
      typeof getComputedStyle === 'function' ? getComputedStyle(bar).direction === 'rtl' : false;
    let delta: number | null = null;
    if (vertical) {
      if (ev.key === 'ArrowDown') delta = 1;
      else if (ev.key === 'ArrowUp') delta = -1;
    } else {
      if (ev.key === 'ArrowRight') delta = isRtl ? -1 : 1;
      else if (ev.key === 'ArrowLeft') delta = isRtl ? 1 : -1;
    }

    let nextIdx: number | null = null;
    if (delta !== null) nextIdx = (currentIdx + delta + buttons.length) % buttons.length;
    else if (ev.key === 'Home') nextIdx = 0;
    else if (ev.key === 'End') nextIdx = buttons.length - 1;

    if (nextIdx === null) return;
    ev.preventDefault();
    const targetBtn = buttons[nextIdx];
    if (targetBtn) {
      buttons.forEach((b) => {
        b.tabIndex = b === targetBtn ? 0 : -1;
      });
      targetBtn.focus();
    }
  };

  const activateButton = (btn: HTMLButtonElement): void => {
    if (btn.getAttribute('aria-disabled') === 'true') return;
    const itemId = btn.getAttribute('data-pui-tb-item') ?? '';
    const groupId = btn.getAttribute('data-pui-tb-group') ?? '';
    const kind = btn.getAttribute('data-pui-tb-kind');
    const groupEl = btn.closest<HTMLElement>('[data-pui-tb-group-el]');
    const isExclusive = groupEl?.getAttribute('data-pui-tb-exclusive') === 'true';

    let pressed: boolean | undefined;
    if (kind === 'toggle') {
      if (isExclusive && groupEl) {
        groupEl.querySelectorAll<HTMLButtonElement>('[data-pui-tb-item]').forEach((sibling) => {
          sibling.setAttribute('aria-pressed', sibling === btn ? 'true' : 'false');
        });
        pressed = true;
      } else {
        const nextPressed = btn.getAttribute('aria-pressed') !== 'true';
        btn.setAttribute('aria-pressed', nextPressed ? 'true' : 'false');
        pressed = nextPressed;
      }
    }

    const specItem = itemLookup.get(itemId) ?? {
      id: itemId,
      label: btn.getAttribute('aria-label') ?? btn.textContent?.trim() ?? itemId,
      kind: kind === 'toggle' ? 'toggle' : 'action',
      pressed,
    };

    if (live) {
      live.textContent =
        kind === 'toggle' ? `${specItem.label} ${pressed ? 'on' : 'off'}` : `${specItem.label} activated`;
    }
    options?.onAction?.({ groupId, item: specItem, pressed });
  };

  const onClick = (ev: MouseEvent): void => {
    const btn = (ev.target as Element | null)?.closest<HTMLButtonElement>('[data-pui-tb-item]');
    if (!btn) return;
    activateButton(btn);
  };

  bar?.addEventListener('focusin', onFocusIn);
  bar?.addEventListener('keydown', onKeyDown);
  bar?.addEventListener('click', onClick);

  return {
    getPressedMap() {
      const out: Record<string, boolean> = {};
      buttons.forEach((b) => {
        const id = b.getAttribute('data-pui-tb-item');
        if (id && b.hasAttribute('aria-pressed')) {
          out[id] = b.getAttribute('aria-pressed') === 'true';
        }
      });
      return out;
    },
    setPressed(itemId: string, pressed: boolean) {
      const btn = buttons.find((b) => b.getAttribute('data-pui-tb-item') === itemId);
      if (btn && btn.getAttribute('data-pui-tb-kind') === 'toggle') {
        btn.setAttribute('aria-pressed', pressed ? 'true' : 'false');
      }
    },
    destroy() {
      bar?.removeEventListener('focusin', onFocusIn);
      bar?.removeEventListener('keydown', onKeyDown);
      bar?.removeEventListener('click', onClick);
    },
  };
}

/**
 * Interactive controller for an accessible single-tab-stop Toolbar.
 */
export class Toolbar {
  private container: HTMLElement;
  private options: ToolbarOptions;
  private handle: ToolbarHandle | null = null;

  constructor(container: HTMLElement | string, options: ToolbarOptions) {
    const el = typeof container === 'string' ? document.querySelector<HTMLElement>(container) : container;
    if (!el) throw new Error('Toolbar: container element not found.');
    this.container = el;
    this.options = { ...options };
    this.render();
  }

  private render(): void {
    this.handle?.destroy();
    if (typeof document !== 'undefined') injectUiStyles(this.container.getRootNode() as Document | ShadowRoot);
    this.container.innerHTML = renderToolbarHtml(this.options);
    this.handle = enhanceToolbar(this.container, {
      groups: this.options.groups,
      onAction: this.options.onAction,
    });
  }

  getPressedMap(): Record<string, boolean> {
    return this.handle ? this.handle.getPressedMap() : {};
  }

  setPressed(itemId: string, pressed: boolean): void {
    this.handle?.setPressed(itemId, pressed);
  }

  update(nextOptions: Partial<ToolbarOptions>): void {
    this.options = { ...this.options, ...nextOptions };
    this.render();
  }

  destroy(): void {
    this.handle?.destroy();
    this.handle = null;
    this.container.innerHTML = '';
  }
}

export class ToolbarElement extends (typeof HTMLElement !== 'undefined' ? HTMLElement : class {} as typeof HTMLElement) {
  static get observedAttributes(): string[] {
    return ['aria-label', 'orientation', 'theme', 'dir', 'config'];
  }
  private _ctrl: Toolbar | null = null;
  private _opts: ToolbarOptions | null = null;
  set options(next: ToolbarOptions) {
    this._opts = next;
    if (this._ctrl) this._ctrl.update(next);
    else if (this.isConnected) this.mount();
  }
  get options(): ToolbarOptions | null {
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
    const cfg = rawCfg ? parseUiSpec<Partial<UiToolbarSpec>>(rawCfg) : null;
    const orient = this.getAttribute('orientation');
    const opts: ToolbarOptions = {
      ...(cfg ?? {}),
      ...(this._opts ?? {}),
      groups: this._opts?.groups ?? cfg?.groups ?? [],
      ...(this.getAttribute('aria-label') ? { ariaLabel: this.getAttribute('aria-label')! } : {}),
      ...(orient === 'vertical' || orient === 'horizontal' ? { orientation: orient } : {}),
    };
    if (this._ctrl) this._ctrl.update(opts);
    else this._ctrl = new Toolbar(this, opts);
  }
}

export function registerToolbarElement(tagName = 'pallattu-toolbar'): void {
  if (typeof customElements === 'undefined' || customElements.get(tagName)) return;
  customElements.define(tagName, ToolbarElement);
}

/** @deprecated Use `Toolbar` instead. */
export { Toolbar as PallattuToolbar };
/** @deprecated Use `ToolbarElement` instead. */
export { ToolbarElement as PallattuToolbarElement };
/** @deprecated Use `registerToolbarElement` instead. */
export { registerToolbarElement as registerPallattuToolbarElement };
/** @deprecated Use `ToolbarOptions` instead. */
export type PallattuToolbarOptions = ToolbarOptions;
/** @deprecated Use `ToolbarHandle` instead. */
export type PallattuToolbarHandle = ToolbarHandle;
/** @deprecated Use `ToolbarElementAttributes` instead. */
export type PallattuToolbarElementAttributes = ToolbarElementAttributes;
