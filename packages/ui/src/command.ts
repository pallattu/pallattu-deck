import { escapeHtml, parseUiSpec, renderAttrs, safeHref } from './html.js';
import { renderUiIconSvg } from './icons.js';
import { injectUiStyles } from './tokens.js';
import type {
  UiActionSpec,
  UiCommandItemSpec,
  UiCommandSpec,
  UiDirection,
  UiTheme,
  UiValidationIssue,
  UiValidationResult,
} from './types.js';

export type { UiCommandItemSpec, UiCommandSpec } from './types.js';

export interface UiCommandSelectEvent {
  item: UiCommandItemSpec;
  query: string;
}

export interface CommandOptions extends UiCommandSpec {
  onSelect?: (detail: UiCommandSelectEvent) => void;
  onOpenChange?: (open: boolean) => void;
  onQueryChange?: (query: string) => void;
}

export interface CommandElementAttributes {
  theme?: UiTheme;
  dir?: UiDirection;
  open?: boolean | string;
  config?: string;
}

const VALID_TRIGGER_VARIANTS = new Set<UiActionSpec['variant']>(['primary', 'secondary', 'ghost', 'danger']);

function isRecord(val: unknown): val is Record<string, unknown> {
  return Boolean(val) && typeof val === 'object' && !Array.isArray(val);
}

/**
 * Validates a UiCommandSpec structurally without DOM access.
 */
export function validateCommandSpec(spec: unknown): UiValidationResult {
  const issues: UiValidationIssue[] = [];
  if (!isRecord(spec)) {
    return {
      valid: false,
      issues: [{ path: '', code: 'INVALID_SPEC', message: 'Command spec must be an object.' }],
    };
  }
  if (!Array.isArray(spec.items)) {
    return {
      valid: false,
      issues: [{ path: 'items', code: 'REQUIRED_ARRAY', message: 'items must be an array.' }],
    };
  }

  const seenIds = new Set<string>();
  spec.items.forEach((raw, idx) => {
    const prefix = `items[${idx}]`;
    if (!isRecord(raw)) {
      issues.push({ path: prefix, code: 'INVALID_ITEM', message: 'Command item must be an object.' });
      return;
    }
    if (typeof raw.id !== 'string' || !raw.id.trim()) {
      issues.push({ path: `${prefix}.id`, code: 'REQUIRED_STRING', message: 'Command id must be a non-empty string.' });
    } else if (seenIds.has(raw.id)) {
      issues.push({ path: `${prefix}.id`, code: 'DUPLICATE_ID', message: `Duplicate command id "${raw.id}".` });
    } else {
      seenIds.add(raw.id);
    }
    if (typeof raw.label !== 'string' || !raw.label.trim()) {
      issues.push({ path: `${prefix}.label`, code: 'REQUIRED_STRING', message: 'Command label must be a non-empty string.' });
    }
    if (typeof raw.href === 'string' && raw.href.trim() && !safeHref(raw.href)) {
      issues.push({ path: `${prefix}.href`, code: 'UNSAFE_URL', message: 'Command href uses a blocked protocol.' });
    }
  });

  return { valid: issues.length === 0, issues };
}

function scoreField(haystack: string, query: string): number {
  const h = haystack.toLowerCase();
  if (!h || !query) return 0;
  if (h === query) return 200;
  if (h.startsWith(query)) return 140;
  const words = h.split(/[\s\-_/]+/);
  if (words.some((w) => w.startsWith(query))) return 110;
  const subIdx = h.indexOf(query);
  if (subIdx >= 0) return Math.max(40, 90 - subIdx);

  // Ordered subsequence match
  let qi = 0;
  let gapPenalty = 0;
  let lastIdx = -1;
  for (let i = 0; i < h.length && qi < query.length; i++) {
    if (h[i] === query[qi]) {
      if (lastIdx >= 0) {
        gapPenalty += Math.max(0, i - lastIdx - 1);
      }
      lastIdx = i;
      qi++;
    }
  }
  if (qi < query.length) return 0;
  return Math.max(10, 45 - Math.min(35, gapPenalty));
}

/**
 * Computes a deterministic relevance score (> 0 on match, 0 on miss) across label, subtitle, group, and keywords.
 */
export function scoreCommandMatch(item: UiCommandItemSpec, rawQuery: string): number {
  const query = rawQuery.trim().toLowerCase();
  if (!query) return 1;

  let best = scoreField(item.label, query) * 2;
  if (item.subtitle) best = Math.max(best, scoreField(item.subtitle, query));
  if (item.group) best = Math.max(best, scoreField(item.group, query));
  if (Array.isArray(item.keywords)) {
    for (const kw of item.keywords) {
      best = Math.max(best, Math.round(scoreField(kw, query) * 1.25));
    }
  }
  return best;
}

/**
 * Filters and ranks command items by fuzzy query match while preserving declaration order on ties.
 */
export function filterCommandItems(
  items: readonly UiCommandItemSpec[],
  query: string,
): UiCommandItemSpec[] {
  const trimmed = query.trim();
  if (!trimmed) return items.map((item) => ({ ...item }));

  const scored: Array<{ item: UiCommandItemSpec; score: number; index: number }> = [];
  items.forEach((item, index) => {
    const score = scoreCommandMatch(item, trimmed);
    if (score > 0) {
      scored.push({ item: { ...item }, score, index });
    }
  });
  scored.sort((a, b) => (b.score !== a.score ? b.score - a.score : a.index - b.index));
  return scored.map((entry) => entry.item);
}

function renderCommandListInner(
  baseId: string,
  items: readonly UiCommandItemSpec[],
  activeIndex: number,
  emptyMessage: string,
): string {
  if (items.length === 0) {
    return `<div class="pui-command-empty">${escapeHtml(emptyMessage)}</div>`;
  }

  let html = '';
  let lastGroup: string | undefined;
  items.forEach((item, idx) => {
    const groupLabel = item.group?.trim() || 'Commands';
    if (groupLabel !== lastGroup) {
      lastGroup = groupLabel;
      html += `<div class="pui-command-group-label" role="presentation">${escapeHtml(groupLabel)}</div>`;
    }
    const isSelected = idx === activeIndex && !item.disabled;
    const optionId = `${baseId}-opt-${idx}`;
    const kbdHtml = item.shortcut
      ? `<kbd class="pui-command-kbd">${escapeHtml(item.shortcut)}</kbd>`
      : '';
    const iconHtml = item.icon
      ? `<span aria-hidden="true" style="display:inline-flex;align-items:center;">${renderUiIconSvg(item.icon, 15)}</span>`
      : '';
    const subHtml = item.subtitle
      ? `<span class="pui-command-option-sub">${escapeHtml(item.subtitle)}</span>`
      : '';

    const inner =
      `<span style="display:flex;align-items:center;gap:8px;min-width:0;">${iconHtml}` +
      `<span class="pui-command-option-main"><span class="pui-command-option-label">${escapeHtml(item.label)}</span>${subHtml}</span>` +
      `</span>${kbdHtml}`;

    const href = safeHref(item.href);
    if (href && !item.disabled) {
      html += `<a${renderAttrs({
        id: optionId,
        role: 'option',
        class: 'pui-command-option',
        href,
        'data-pui-command-item': item.id,
        'data-pui-command-index': String(idx),
        'aria-selected': isSelected ? 'true' : 'false',
      })}>${inner}</a>`;
    } else {
      html += `<button${renderAttrs({
        id: optionId,
        type: 'button',
        role: 'option',
        class: 'pui-command-option',
        'data-pui-command-item': item.id,
        'data-pui-command-index': String(idx),
        'aria-selected': isSelected ? 'true' : 'false',
        'aria-disabled': item.disabled ? 'true' : undefined,
        disabled: item.disabled ? true : undefined,
      })}>${inner}</button>`;
    }
  });
  return html;
}

/**
 * Renders an SSR-first Command Palette trigger button + native `<dialog>` combobox listbox.
 */
export function renderCommandHtml(
  spec: UiCommandSpec,
  internal?: { query?: string; activeIndex?: number; announcement?: string },
): string {
  const baseId = escapeHtml(spec.id ?? 'pui-command');
  const query = internal?.query ?? '';
  const items = filterCommandItems(Array.isArray(spec.items) ? spec.items : [], query);
  const firstEnabled = items.findIndex((item) => !item.disabled);
  const activeIndex =
    typeof internal?.activeIndex === 'number' && internal.activeIndex >= 0 && internal.activeIndex < items.length
      ? internal.activeIndex
      : firstEnabled;
  const activeOptId = activeIndex >= 0 ? `${baseId}-opt-${activeIndex}` : undefined;
  const variant =
    spec.triggerVariant && VALID_TRIGGER_VARIANTS.has(spec.triggerVariant)
      ? spec.triggerVariant
      : 'secondary';
  const inputId = `${baseId}-input`;
  const listId = `${baseId}-list`;
  const titleId = `${baseId}-title`;

  const triggerHtml =
    spec.triggerLabel !== undefined
      ? `<button${renderAttrs({
          type: 'button',
          class: `pui-btn pui-btn--${variant}`,
          'data-pui-command-trigger': baseId,
        })}>${renderUiIconSvg('search', 14)}<span>${escapeHtml(spec.triggerLabel)}</span></button>`
      : '';

  return (
    `<div${renderAttrs({
      class: 'pui-surface pui-command-root',
      'data-pui-command': baseId,
      'data-theme': spec.theme,
      dir: spec.dir,
    })}>` +
    `${triggerHtml}` +
    `<dialog${renderAttrs({
      id: baseId,
      class: 'pui-surface pui-command-dialog',
      closedby: 'any',
      'aria-labelledby': titleId,
      'data-pui-command-dialog': baseId,
      open: spec.open ? true : undefined,
      'data-theme': spec.theme,
      dir: spec.dir,
    })}>` +
    `<span id="${titleId}" class="pui-sr-only">${escapeHtml(spec.title ?? 'Command palette')}</span>` +
    `<div class="pui-command-search">` +
    `<span aria-hidden="true">${renderUiIconSvg('search', 16)}</span>` +
    `<label for="${inputId}" class="pui-sr-only">${escapeHtml(spec.title ?? 'Search commands')}</label>` +
    `<input${renderAttrs({
      id: inputId,
      type: 'search',
      class: 'pui-command-input',
      placeholder: spec.placeholder ?? 'Type a command or search...',
      value: query,
      role: 'combobox',
      'aria-expanded': 'true',
      'aria-autocomplete': 'list',
      'aria-controls': listId,
      'aria-activedescendant': activeOptId,
      'data-pui-command-input': 'true',
    })} />` +
    `<button${renderAttrs({
      type: 'button',
      class: 'pui-btn pui-btn--ghost',
      style: 'min-height:28px;padding:2px 8px;font-size:12px;',
      'data-pui-command-close': 'true',
      'aria-label': 'Close command palette',
    })}>Esc</button>` +
    `</div>` +
    `<div${renderAttrs({
      id: listId,
      class: 'pui-command-list',
      role: 'listbox',
      'aria-label': spec.title ?? 'Available commands',
      'data-pui-command-list': 'true',
    })}>${renderCommandListInner(
      baseId,
      items,
      activeIndex,
      spec.emptyMessage ?? 'No matching commands found.',
    )}</div>` +
    `<div class="pui-sr-only" aria-live="polite" data-pui-command-live>${escapeHtml(
      internal?.announcement ?? '',
    )}</div>` +
    `</dialog></div>`
  );
}

/**
 * Interactive controller for @pallattu/ui/command providing fuzzy search,
 * native `<dialog>` top-layer focus management, IME-safe Enter, and optional Cmd/Ctrl+K.
 */
export class Command {
  private container: HTMLElement;
  private options: CommandOptions;
  private baseId: string;
  private query = '';
  private activeIndex = -1;
  private visibleItems: UiCommandItemSpec[] = [];
  private openerEl: HTMLElement | null = null;
  private destroyed = false;

  private readonly onClickBound = (e: MouseEvent): void => {
    this.handleClick(e);
  };
  private readonly onInputBound = (e: Event): void => {
    this.handleInput(e);
  };
  private readonly onKeyDownBound = (e: KeyboardEvent): void => {
    this.handleKeyDown(e);
  };
  private readonly onGlobalKeyDownBound = (e: KeyboardEvent): void => {
    if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
      e.preventDefault();
      this.toggle();
    }
  };
  private readonly onDialogCloseBound = (): void => {
    this.options.onOpenChange?.(false);
    if (this.openerEl && typeof this.openerEl.focus === 'function') {
      this.openerEl.focus();
    }
  };

  constructor(target: HTMLElement | string, options: CommandOptions) {
    const el = typeof target === 'string' ? document.querySelector<HTMLElement>(target) : target;
    if (!el) throw new Error('Command target element not found.');
    this.container = el;
    this.options = { ...options, items: [...options.items] };
    this.baseId = this.options.id ?? `pui-cmd-${Math.random().toString(36).slice(2, 8)}`;
    injectUiStyles(this.container.getRootNode() as Document | ShadowRoot);
    this.container.addEventListener('click', this.onClickBound);
    this.container.addEventListener('input', this.onInputBound);
    this.container.addEventListener('keydown', this.onKeyDownBound);
    if (this.options.globalShortcut && typeof document !== 'undefined') {
      document.addEventListener('keydown', this.onGlobalKeyDownBound);
    }
    this.mount();
  }

  private getDialog(): HTMLDialogElement | null {
    return this.container.querySelector<HTMLDialogElement>('dialog[data-pui-command-dialog]');
  }

  private getInput(): HTMLInputElement | null {
    return this.container.querySelector<HTMLInputElement>('[data-pui-command-input]');
  }

  private syncVisibleItems(): void {
    this.visibleItems = filterCommandItems(this.options.items, this.query);
    if (this.visibleItems.length === 0) {
      this.activeIndex = -1;
      return;
    }
    if (
      this.activeIndex < 0 ||
      this.activeIndex >= this.visibleItems.length ||
      this.visibleItems[this.activeIndex]?.disabled
    ) {
      this.activeIndex = this.visibleItems.findIndex((item) => !item.disabled);
    }
  }

  private refreshListDom(): void {
    this.syncVisibleItems();
    const listEl = this.container.querySelector<HTMLElement>('[data-pui-command-list]');
    if (!listEl) return;
    listEl.innerHTML = renderCommandListInner(
      this.baseId,
      this.visibleItems,
      this.activeIndex,
      this.options.emptyMessage ?? 'No matching commands found.',
    );

    const inputEl = this.getInput();
    if (inputEl) {
      if (this.activeIndex >= 0) {
        inputEl.setAttribute('aria-activedescendant', `${this.baseId}-opt-${this.activeIndex}`);
      } else {
        inputEl.removeAttribute('aria-activedescendant');
      }
    }

    const liveEl = this.container.querySelector<HTMLElement>('[data-pui-command-live]');
    if (liveEl) {
      const enabledCount = this.visibleItems.filter((item) => !item.disabled).length;
      liveEl.textContent = `${enabledCount} ${enabledCount === 1 ? 'command' : 'commands'} available`;
    }

    if (this.activeIndex >= 0) {
      const activeEl = listEl.querySelector<HTMLElement>(
        `#${CSS.escape(`${this.baseId}-opt-${this.activeIndex}`)}`,
      );
      activeEl?.scrollIntoView({ block: 'nearest' });
    }
  }

  private mount(): void {
    if (this.destroyed) return;
    const prevDialog = this.getDialog();
    prevDialog?.removeEventListener('close', this.onDialogCloseBound);

    this.syncVisibleItems();
    this.container.innerHTML = renderCommandHtml(
      { ...this.options, id: this.baseId, triggerLabel: this.options.triggerLabel ?? 'Open Command Palette' },
      { query: this.query, activeIndex: this.activeIndex },
    );

    const dialog = this.getDialog();
    dialog?.addEventListener('close', this.onDialogCloseBound);
    if (this.options.open && dialog && !dialog.open) {
      this.open();
    }
  }

  private moveActive(delta: -1 | 1): void {
    const len = this.visibleItems.length;
    if (len === 0) return;
    let idx = this.activeIndex < 0 ? (delta > 0 ? -1 : 0) : this.activeIndex;
    for (let step = 0; step < len; step++) {
      idx = (idx + delta + len) % len;
      if (!this.visibleItems[idx]?.disabled) {
        this.activeIndex = idx;
        this.refreshListDom();
        return;
      }
    }
  }

  private activateItem(item: UiCommandItemSpec): void {
    if (item.disabled) return;
    this.close();
    this.options.onSelect?.({ item: { ...item }, query: this.query });
  }

  private handleClick(e: MouseEvent): void {
    const target = e.target as HTMLElement | null;
    if (!target) return;

    const trigger = target.closest<HTMLElement>('[data-pui-command-trigger]');
    if (trigger) {
      this.openerEl = trigger;
      this.open();
      return;
    }

    if (target.closest('[data-pui-command-close]')) {
      this.close();
      return;
    }

    const optionEl = target.closest<HTMLElement>('[data-pui-command-item]');
    if (optionEl) {
      const idxAttr = Number(optionEl.getAttribute('data-pui-command-index') ?? '-1');
      const item = this.visibleItems[idxAttr];
      if (item) {
        this.activateItem(item);
      }
      return;
    }

    const dialog = this.getDialog();
    if (dialog && e.target === dialog) {
      this.close();
    }
  }

  private handleInput(e: Event): void {
    const target = e.target as HTMLElement | null;
    if (!target?.matches('[data-pui-command-input]')) return;
    this.query = (target as HTMLInputElement).value;
    this.activeIndex = -1;
    this.refreshListDom();
    this.options.onQueryChange?.(this.query);
  }

  private handleKeyDown(e: KeyboardEvent): void {
    const dialog = this.getDialog();
    if (!dialog || !dialog.open) return;

    if (e.key === 'ArrowDown') {
      e.preventDefault();
      this.moveActive(1);
      return;
    }
    if (e.key === 'ArrowUp') {
      e.preventDefault();
      this.moveActive(-1);
      return;
    }
    if (e.key === 'Home') {
      const first = this.visibleItems.findIndex((item) => !item.disabled);
      if (first >= 0) {
        e.preventDefault();
        this.activeIndex = first;
        this.refreshListDom();
      }
      return;
    }
    if (e.key === 'End') {
      for (let i = this.visibleItems.length - 1; i >= 0; i--) {
        if (!this.visibleItems[i]?.disabled) {
          e.preventDefault();
          this.activeIndex = i;
          this.refreshListDom();
          break;
        }
      }
      return;
    }
    if (e.key === 'Enter') {
      if (e.isComposing || e.keyCode === 229) return;
      const item = this.activeIndex >= 0 ? this.visibleItems[this.activeIndex] : undefined;
      if (item && !item.disabled) {
        e.preventDefault();
        this.activateItem(item);
      }
      return;
    }
    if (e.key === 'Escape') {
      e.preventDefault();
      this.close();
    }
  }

  /**
   * Opens the command palette dialog in the top layer and focuses the search input.
   */
  public open(): void {
    const dialog = this.getDialog();
    if (!dialog) return;
    if (!this.openerEl && typeof document !== 'undefined') {
      this.openerEl = this.container.querySelector<HTMLElement>('[data-pui-command-trigger]') ?? (document.activeElement as HTMLElement | null);
    }
    if (!dialog.open) {
      if (typeof dialog.showModal === 'function') {
        dialog.showModal();
      } else {
        dialog.setAttribute('open', '');
      }
      this.options.onOpenChange?.(true);
    }
    this.refreshListDom();
    const inputEl = this.getInput();
    inputEl?.focus();
  }

  /**
   * Closes the command palette dialog and restores focus to the trigger.
   */
  public close(): void {
    const dialog = this.getDialog();
    if (!dialog || !dialog.open) return;
    if (typeof dialog.close === 'function') {
      dialog.close();
    } else {
      dialog.removeAttribute('open');
      this.onDialogCloseBound();
    }
  }

  /**
   * Toggles open/closed state.
   */
  public toggle(): void {
    if (this.isOpen()) {
      this.close();
    } else {
      this.open();
    }
  }

  /**
   * Returns true while the command dialog is open.
   */
  public isOpen(): boolean {
    return Boolean(this.getDialog()?.open);
  }

  /**
   * Updates the search query string programmatically.
   */
  public setQuery(query: string): void {
    this.query = query;
    const inputEl = this.getInput();
    if (inputEl) inputEl.value = query;
    this.activeIndex = -1;
    this.refreshListDom();
    this.options.onQueryChange?.(this.query);
  }

  /**
   * Updates items or options cleanly.
   */
  public update(next: Partial<CommandOptions>): void {
    this.options = {
      ...this.options,
      ...next,
      items: next.items ? [...next.items] : this.options.items,
    };
    this.refreshListDom();
  }

  /**
   * Detaches event listeners and removes optional global shortcut hooks.
   */
  public destroy(): void {
    this.destroyed = true;
    this.getDialog()?.removeEventListener('close', this.onDialogCloseBound);
    this.container.removeEventListener('click', this.onClickBound);
    this.container.removeEventListener('input', this.onInputBound);
    this.container.removeEventListener('keydown', this.onKeyDownBound);
    if (typeof document !== 'undefined') {
      document.removeEventListener('keydown', this.onGlobalKeyDownBound);
    }
  }
}

const SsrSafeHTMLElement: typeof HTMLElement =
  typeof HTMLElement !== 'undefined' ? HTMLElement : (class {} as typeof HTMLElement);

/**
 * Custom Element wrapper `<pallattu-command>` exposing Command over attributes or `.options`.
 */
export class CommandElement extends SsrSafeHTMLElement {
  static get observedAttributes(): string[] {
    return ['theme', 'dir', 'open', 'config'];
  }

  private _options: CommandOptions = { items: [] };
  private _controller: Command | null = null;
  private _preservedOpen = false;

  public get options(): CommandOptions {
    return this._options;
  }

  public set options(value: CommandOptions) {
    this._options = value;
    this._preservedOpen = false;
    if (this.isConnected) {
      this.mountController(false);
    }
  }

  public open(): void {
    this._controller?.open();
  }

  public close(): void {
    this._controller?.close();
  }

  public connectedCallback(): void {
    injectUiStyles();
    this.mountController(false);
  }

  public disconnectedCallback(): void {
    if (this._controller) {
      this._preservedOpen = this._controller.isOpen();
      this._controller.destroy();
      this._controller = null;
    }
  }

  public attributeChangedCallback(name: string): void {
    if (this.isConnected) {
      if (name === 'open') {
        if (this.hasAttribute('open')) {
          this._controller?.open();
        } else {
          this._controller?.close();
        }
        return;
      }
      this.mountController(true);
    }
  }

  private readSpecFromAttributes(): CommandOptions {
    const rawConfig = this.getAttribute('config');
    let parsed: UiCommandSpec = { items: [] };
    if (rawConfig) {
      const candidate = parseUiSpec<UiCommandSpec>(rawConfig);
      if (candidate && Array.isArray(candidate.items)) {
        parsed = candidate;
      }
    }

    const theme = this.getAttribute('theme');
    const dir = this.getAttribute('dir');
    const base = this._options.items.length > 0 ? this._options : parsed;

    return {
      ...base,
      theme: theme === 'light' || theme === 'dark' ? theme : base.theme,
      dir: dir === 'ltr' || dir === 'rtl' ? dir : base.dir,
      open: this._preservedOpen || this.hasAttribute('open') || base.open,
    };
  }

  private mountController(preserveExisting = false): void {
    if (this._controller) {
      if (preserveExisting) {
        this._preservedOpen = this._controller.isOpen();
      }
      this._controller.destroy();
      this._controller = null;
    }
    const spec = this.readSpecFromAttributes();
    this._preservedOpen = false;
    this._controller = new Command(this, {
      ...spec,
      onSelect: (detail) => {
        spec.onSelect?.(detail);
        this.dispatchEvent(new CustomEvent('pui-command-select', { detail, bubbles: true }));
      },
      onOpenChange: (isOpen) => {
        spec.onOpenChange?.(isOpen);
        this.dispatchEvent(new CustomEvent('pui-command-open-change', { detail: { open: isOpen }, bubbles: true }));
      },
    });
  }
}

/**
 * Registers `<pallattu-command>` once in browsers; safe no-op during SSR.
 */
export function registerCommandElement(tagName = 'pallattu-command'): boolean {
  if (typeof customElements === 'undefined' || typeof HTMLElement === 'undefined') {
    return false;
  }
  if (!customElements.get(tagName)) {
    customElements.define(tagName, CommandElement);
  }
  return true;
}

/** @deprecated Use `Command` instead. */
export { Command as PallattuCommand };
/** @deprecated Use `CommandElement` instead. */
export { CommandElement as PallattuCommandElement };
/** @deprecated Use `registerCommandElement` instead. */
export { registerCommandElement as registerPallattuCommandElement };
/** @deprecated Use `CommandOptions` instead. */
export type PallattuCommandOptions = CommandOptions;
/** @deprecated Use `CommandElementAttributes` instead. */
export type PallattuCommandElementAttributes = CommandElementAttributes;
