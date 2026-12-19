import { escapeHtml, parseUiSpec, renderAttrs, safeId } from './html.js';
import { renderUiIconSvg } from './icons.js';
import { injectUiStyles } from './tokens.js';
import type {
  UiDirection,
  UiTheme,
  UiTransferItemSpec,
  UiTransferSpec,
  UiValidationIssue,
  UiValidationResult,
} from './types.js';

export type {
  UiDirection,
  UiTheme,
  UiTransferItemSpec,
  UiTransferSpec,
  UiValidationIssue,
  UiValidationResult,
} from './types.js';

export interface UiTransferChangeEvent {
  selectedIds: string[];
  movedIds: string[];
  direction: 'to-selected' | 'to-available';
}

export interface TransferOptions extends UiTransferSpec {
  onChange?: (event: UiTransferChangeEvent) => void;
}

export interface TransferElementAttributes {
  'available-title'?: string;
  'selected-title'?: string;
  theme?: UiTheme;
  dir?: UiDirection;
  config?: string;
}

let transferCounter = 0;

function isRecord(val: unknown): val is Record<string, unknown> {
  return Boolean(val) && typeof val === 'object' && !Array.isArray(val);
}

/**
 * Validates a dual-list transfer specification before rendering or mounting.
 */
export function validateTransferSpec(spec: UiTransferSpec): UiValidationResult {
  const issues: UiValidationIssue[] = [];
  if (!isRecord(spec)) {
    issues.push({ path: 'transfer', code: 'INVALID_OBJECT', message: 'Transfer spec must be an object.' });
    return { valid: false, issues };
  }
  if (spec.theme !== undefined && spec.theme !== 'light' && spec.theme !== 'dark') {
    issues.push({ path: 'transfer.theme', code: 'INVALID_ENUM', message: 'theme must be "light" or "dark".' });
  }
  if (spec.dir !== undefined && spec.dir !== 'ltr' && spec.dir !== 'rtl') {
    issues.push({ path: 'transfer.dir', code: 'INVALID_ENUM', message: 'dir must be "ltr" or "rtl".' });
  }
  if (!Array.isArray(spec.items)) {
    issues.push({ path: 'transfer.items', code: 'INVALID_ARRAY', message: 'items must be an array.' });
    return { valid: false, issues };
  }
  const seen = new Set<string>();
  spec.items.forEach((item, idx) => {
    if (!isRecord(item)) {
      issues.push({ path: `transfer.items[${idx}]`, code: 'INVALID_OBJECT', message: 'Item must be an object.' });
      return;
    }
    if (typeof item.id !== 'string' || !item.id.trim()) {
      issues.push({ path: `transfer.items[${idx}].id`, code: 'REQUIRED_STRING', message: 'Item id is required.' });
    } else if (seen.has(item.id)) {
      issues.push({ path: `transfer.items[${idx}].id`, code: 'DUPLICATE_ID', message: `Duplicate item id "${item.id}".` });
    } else {
      seen.add(item.id);
    }
    if (typeof item.label !== 'string' || !item.label.trim()) {
      issues.push({ path: `transfer.items[${idx}].label`, code: 'REQUIRED_STRING', message: 'Item label is required.' });
    }
  });
  return { valid: issues.length === 0, issues };
}

/**
 * Pure helper computing the updated selected IDs after transferring items between panes.
 */
export function moveTransferItems(
  items: UiTransferItemSpec[],
  currentSelectedIds: string[],
  targetIds: string[],
  direction: 'to-selected' | 'to-available',
): string[] {
  const validSet = new Set(items.filter((i) => !i.disabled).map((i) => i.id));
  const selectedSet = new Set(currentSelectedIds);
  for (const id of targetIds) {
    if (!validSet.has(id)) continue;
    if (direction === 'to-selected') selectedSet.add(id);
    else selectedSet.delete(id);
  }
  return items.filter((i) => selectedSet.has(i.id)).map((i) => i.id);
}

/**
 * Renders SSR-ready HTML for the dual-listbox Transfer control.
 */
export function renderTransferHtml(
  spec: UiTransferSpec,
  checkedAvailable: ReadonlySet<string> = new Set(),
  checkedSelected: ReadonlySet<string> = new Set(),
  availableQuery = '',
  selectedQuery = '',
): string {
  const baseId = safeId(spec.id) ?? `pui-transfer-${++transferCounter}`;
  const items = Array.isArray(spec.items) ? spec.items : [];
  const selectedSet = new Set(spec.selectedIds ?? []);
  const availTitle = spec.availableTitle ?? 'Available';
  const selTitle = spec.selectedTitle ?? 'Selected';
  const searchable = spec.searchable !== false;
  const searchPh = spec.searchPlaceholder ?? 'Filter items...';

  const matchesQuery = (item: UiTransferItemSpec, q: string): boolean => {
    const trimmed = q.trim().toLowerCase();
    if (!trimmed) return true;
    return (
      item.label.toLowerCase().includes(trimmed) ||
      Boolean(item.description?.toLowerCase().includes(trimmed))
    );
  };

  const availItems = items.filter((i) => !selectedSet.has(i.id) && matchesQuery(i, availableQuery));
  const selItems = items.filter((i) => selectedSet.has(i.id) && matchesQuery(i, selectedQuery));

  const renderPane = (
    pane: 'available' | 'selected',
    title: string,
    list: UiTransferItemSpec[],
    checked: ReadonlySet<string>,
    query: string,
  ): string => {
    const searchHtml = searchable
      ? `<div class="pui-transfer-search"><input${renderAttrs({
          type: 'search',
          class: 'pui-input',
          value: query,
          placeholder: searchPh,
          'aria-label': `Filter ${title}`,
          'data-pui-transfer-search': pane,
        })} /></div>`
      : '';
    const rowsHtml =
      list.length > 0
        ? list
            .map((item) => {
              const isChecked = checked.has(item.id);
              const descHtml = item.description
                ? `<span class="pui-transfer-item-desc">${escapeHtml(item.description)}</span>`
                : '';
              return (
                `<li><label class="pui-transfer-item">` +
                `<input${renderAttrs({
                  type: 'checkbox',
                  checked: isChecked ? true : undefined,
                  disabled: item.disabled ? true : undefined,
                  'data-pui-transfer-check': pane,
                  'data-pui-transfer-id': item.id,
                })} />` +
                `<span><span class="pui-transfer-item-label">${escapeHtml(item.label)}</span>${descHtml}</span>` +
                `</label></li>`
              );
            })
            .join('')
        : `<li class="pui-transfer-count" style="padding:12px 8px;">No matching items</li>`;

    return (
      `<div class="pui-transfer-pane" data-pui-transfer-pane="${pane}">` +
      `<div class="pui-transfer-header"><span class="pui-transfer-title">${escapeHtml(title)}</span>` +
      `<span class="pui-transfer-count" data-pui-transfer-count="${pane}">${list.length} items</span></div>` +
      `${searchHtml}` +
      `<ul class="pui-transfer-list" aria-label="${escapeHtml(title)}">${rowsHtml}</ul></div>`
    );
  };

  const checkedAvailCount = Array.from(checkedAvailable).filter((id) => !selectedSet.has(id)).length;
  const checkedSelCount = Array.from(checkedSelected).filter((id) => selectedSet.has(id)).length;

  return (
    `<div${renderAttrs({
      id: baseId,
      class: 'pui-surface pui-transfer',
      role: 'group',
      'aria-label': spec.ariaLabel ?? 'Dual-list transfer',
      'data-theme': spec.theme,
      dir: spec.dir,
      'data-pui-transfer': 'true',
    })}>` +
    `${renderPane('available', availTitle, availItems, checkedAvailable, availableQuery)}` +
    `<div class="pui-transfer-actions">` +
    `<button${renderAttrs({
      type: 'button',
      class: 'pui-btn pui-btn--primary',
      'aria-label': 'Move selected to Selected',
      disabled: checkedAvailCount === 0 ? true : undefined,
      'data-pui-transfer-move': 'to-selected',
    })}>${renderUiIconSvg('arrowRight', 15)}</button>` +
    `<button${renderAttrs({
      type: 'button',
      class: 'pui-btn',
      'aria-label': 'Move all available to Selected',
      disabled: availItems.every((i) => i.disabled) ? true : undefined,
      'data-pui-transfer-all': 'to-selected',
    })}><span>All</span>${renderUiIconSvg('arrowRight', 14)}</button>` +
    `<button${renderAttrs({
      type: 'button',
      class: 'pui-btn pui-btn--primary',
      'aria-label': 'Move selected back to Available',
      disabled: checkedSelCount === 0 ? true : undefined,
      'data-pui-transfer-move': 'to-available',
    })}>${renderUiIconSvg('arrowLeft', 15)}</button>` +
    `<button${renderAttrs({
      type: 'button',
      class: 'pui-btn',
      'aria-label': 'Move all selected back to Available',
      disabled: selItems.every((i) => i.disabled) ? true : undefined,
      'data-pui-transfer-all': 'to-available',
    })}>${renderUiIconSvg('arrowLeft', 14)}<span>All</span></button>` +
    `</div>` +
    `${renderPane('selected', selTitle, selItems, checkedSelected, selectedQuery)}` +
    `<span class="pui-sr-only" role="status" aria-live="polite" data-pui-transfer-live="true"></span>` +
    `</div>`
  );
}

/**
 * Interactive dual-list Transfer controller supporting search filters and batch transfers.
 */
export class Transfer {
  private container: HTMLElement;
  private options: TransferOptions;
  private checkedAvail = new Set<string>();
  private checkedSel = new Set<string>();
  private availQuery = '';
  private selQuery = '';

  constructor(container: HTMLElement | string, options: TransferOptions) {
    const el = typeof container === 'string' ? document.querySelector<HTMLElement>(container) : container;
    if (!el) throw new Error('Transfer: container element not found.');
    this.container = el;
    this.options = { ...options, selectedIds: [...(options.selectedIds ?? [])] };
    this.onClick = this.onClick.bind(this);
    this.onInput = this.onInput.bind(this);
    this.onChangeEvent = this.onChangeEvent.bind(this);
    this.container.addEventListener('click', this.onClick);
    this.container.addEventListener('input', this.onInput);
    this.container.addEventListener('change', this.onChangeEvent);
    this.render();
  }

  private render(restoreSearchFocus?: 'available' | 'selected', selStart?: number): void {
    if (typeof document !== 'undefined') injectUiStyles(this.container.getRootNode() as Document | ShadowRoot);
    this.container.innerHTML = renderTransferHtml(
      this.options,
      this.checkedAvail,
      this.checkedSel,
      this.availQuery,
      this.selQuery,
    );
    if (restoreSearchFocus) {
      const input = this.container.querySelector<HTMLInputElement>(`[data-pui-transfer-search="${restoreSearchFocus}"]`);
      if (input) {
        input.focus();
        if (typeof selStart === 'number') input.setSelectionRange(selStart, selStart);
      }
    }
  }

  private commitMove(targetIds: string[], direction: 'to-selected' | 'to-available'): void {
    const before = new Set(this.options.selectedIds ?? []);
    const next = moveTransferItems(this.options.items, this.options.selectedIds ?? [], targetIds, direction);
    this.options.selectedIds = next;
    const after = new Set(next);
    const movedIds = targetIds.filter((id) => before.has(id) !== after.has(id));
    movedIds.forEach((id) => {
      this.checkedAvail.delete(id);
      this.checkedSel.delete(id);
    });
    this.render();
    const live = this.container.querySelector<HTMLElement>('[data-pui-transfer-live]');
    if (live) live.textContent = `Moved ${movedIds.length} items`;
    if (movedIds.length > 0) {
      this.options.onChange?.({ selectedIds: [...next], movedIds, direction });
    }
  }

  private onChangeEvent(ev: Event): void {
    const cb = (ev.target as Element | null)?.closest<HTMLInputElement>('[data-pui-transfer-check]');
    if (!cb) return;
    const pane = cb.getAttribute('data-pui-transfer-check');
    const id = cb.getAttribute('data-pui-transfer-id') ?? '';
    const set = pane === 'selected' ? this.checkedSel : this.checkedAvail;
    if (cb.checked) set.add(id);
    else set.delete(id);
    this.render();
  }

  private onInput(ev: Event): void {
    const input = (ev.target as Element | null)?.closest<HTMLInputElement>('[data-pui-transfer-search]');
    if (!input) return;
    const pane = input.getAttribute('data-pui-transfer-search') as 'available' | 'selected';
    if (pane === 'available') this.availQuery = input.value;
    else this.selQuery = input.value;
    this.render(pane, input.selectionStart ?? input.value.length);
  }

  private onClick(ev: Event): void {
    const target = ev.target instanceof Element ? ev.target : null;
    const moveBtn = target?.closest<HTMLElement>('[data-pui-transfer-move]');
    if (moveBtn) {
      const dir = moveBtn.getAttribute('data-pui-transfer-move') as 'to-selected' | 'to-available';
      const ids = Array.from(dir === 'to-selected' ? this.checkedAvail : this.checkedSel);
      this.commitMove(ids, dir);
      return;
    }
    const allBtn = target?.closest<HTMLElement>('[data-pui-transfer-all]');
    if (allBtn) {
      const dir = allBtn.getAttribute('data-pui-transfer-all') as 'to-selected' | 'to-available';
      const selectedSet = new Set(this.options.selectedIds ?? []);
      const ids = this.options.items
        .filter((i) => !i.disabled && (dir === 'to-selected' ? !selectedSet.has(i.id) : selectedSet.has(i.id)))
        .map((i) => i.id);
      this.commitMove(ids, dir);
    }
  }

  getSelectedIds(): string[] {
    return [...(this.options.selectedIds ?? [])];
  }

  setSelectedIds(ids: string[]): void {
    this.options.selectedIds = [...ids];
    this.checkedAvail.clear();
    this.checkedSel.clear();
    this.render();
  }

  update(nextOptions: Partial<TransferOptions>): void {
    this.options = {
      ...this.options,
      ...nextOptions,
      selectedIds: nextOptions.selectedIds ? [...nextOptions.selectedIds] : this.options.selectedIds,
    };
    this.render();
  }

  destroy(): void {
    this.container.removeEventListener('click', this.onClick);
    this.container.removeEventListener('input', this.onInput);
    this.container.removeEventListener('change', this.onChangeEvent);
    this.container.innerHTML = '';
  }
}

export class TransferElement extends (typeof HTMLElement !== 'undefined' ? HTMLElement : class {} as typeof HTMLElement) {
  static get observedAttributes(): string[] {
    return ['available-title', 'selected-title', 'theme', 'dir', 'config'];
  }
  private _ctrl: Transfer | null = null;
  private _opts: TransferOptions | null = null;
  set options(next: TransferOptions) {
    this._opts = next;
    if (this._ctrl) this._ctrl.update(next);
    else if (this.isConnected) this.mount();
  }
  get options(): TransferOptions | null {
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
    const cfg = rawCfg ? parseUiSpec<Partial<UiTransferSpec>>(rawCfg) : null;
    const opts: TransferOptions = {
      ...(cfg ?? {}),
      ...(this._opts ?? {}),
      items: this._opts?.items ?? cfg?.items ?? [],
      ...(this.getAttribute('available-title') ? { availableTitle: this.getAttribute('available-title')! } : {}),
      ...(this.getAttribute('selected-title') ? { selectedTitle: this.getAttribute('selected-title')! } : {}),
    };
    if (this._ctrl) this._ctrl.update(opts);
    else this._ctrl = new Transfer(this, opts);
  }
}

export function registerTransferElement(tagName = 'pallattu-transfer'): void {
  if (typeof customElements === 'undefined' || customElements.get(tagName)) return;
  customElements.define(tagName, TransferElement);
}

/** @deprecated Use `Transfer` instead. */
export { Transfer as PallattuTransfer };
/** @deprecated Use `TransferElement` instead. */
export { TransferElement as PallattuTransferElement };
/** @deprecated Use `registerTransferElement` instead. */
export { registerTransferElement as registerPallattuTransferElement };
/** @deprecated Use `TransferOptions` instead. */
export type PallattuTransferOptions = TransferOptions;
/** @deprecated Use `TransferElementAttributes` instead. */
export type PallattuTransferElementAttributes = TransferElementAttributes;
