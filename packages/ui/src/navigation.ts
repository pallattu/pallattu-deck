import { escapeHtml, parseUiSpec, renderAttrs, safeHref, safeId } from './html.js';
import { renderUiIconSvg } from './icons.js';
import { injectUiStyles } from './tokens.js';
import type {
  UiBreadcrumbItemSpec,
  UiBreadcrumbsSpec,
  UiPaginationSpec,
  UiValidationIssue,
  UiValidationResult,
} from './types.js';

export type {
  UiBreadcrumbItemSpec,
  UiBreadcrumbsSpec,
  UiDirection,
  UiPaginationSpec,
  UiTheme,
  UiValidationIssue,
  UiValidationResult,
} from './types.js';

export interface BreadcrumbsOptions extends UiBreadcrumbsSpec {
  onNavigate?: (item: UiBreadcrumbItemSpec, index: number) => void;
  onExpand?: () => void;
}

export interface UiPaginationChangeEvent {
  page: number;
  pageSize: number;
}

export interface PaginationOptions extends UiPaginationSpec {
  onChange?: (event: UiPaginationChangeEvent) => void;
}

export type PaginationRangeEntry =
  | { type: 'page'; page: number }
  | { type: 'ellipsis'; key: string };

const THEMES = new Set(['light', 'dark']);
const DIRS = new Set(['ltr', 'rtl']);

function isRecord(val: unknown): val is Record<string, unknown> {
  return Boolean(val) && typeof val === 'object' && !Array.isArray(val);
}

export function validateBreadcrumbsSpec(spec: UiBreadcrumbsSpec): UiValidationResult {
  const issues: UiValidationIssue[] = [];
  if (!isRecord(spec)) {
    issues.push({ path: 'breadcrumbs', code: 'INVALID_OBJECT', message: 'Breadcrumbs spec must be an object.' });
    return { valid: false, issues };
  }
  if (spec.theme !== undefined && !THEMES.has(String(spec.theme))) {
    issues.push({ path: 'breadcrumbs.theme', code: 'INVALID_ENUM', message: 'theme must be "light" or "dark".' });
  }
  if (spec.dir !== undefined && !DIRS.has(String(spec.dir))) {
    issues.push({ path: 'breadcrumbs.dir', code: 'INVALID_ENUM', message: 'dir must be "ltr" or "rtl".' });
  }
  if (spec.maxItems !== undefined && (typeof spec.maxItems !== 'number' || !Number.isInteger(spec.maxItems) || spec.maxItems < 2)) {
    issues.push({ path: 'breadcrumbs.maxItems', code: 'INVALID_NUMBER', message: 'maxItems must be an integer >= 2.' });
  }
  if (!Array.isArray(spec.items) || spec.items.length === 0) {
    issues.push({ path: 'breadcrumbs.items', code: 'REQUIRED_ARRAY', message: 'items must be a non-empty array.' });
    return { valid: false, issues };
  }
  spec.items.forEach((item, idx) => {
    if (!isRecord(item)) {
      issues.push({ path: `breadcrumbs.items[${idx}]`, code: 'INVALID_OBJECT', message: 'Breadcrumb item must be an object.' });
      return;
    }
    if (typeof item.label !== 'string' || !item.label.trim()) {
      issues.push({ path: `breadcrumbs.items[${idx}].label`, code: 'REQUIRED_STRING', message: 'label is required.' });
    }
    if (item.href !== undefined && safeHref(item.href) === null) {
      issues.push({ path: `breadcrumbs.items[${idx}].href`, code: 'UNSAFE_URL', message: 'Unsafe URL in href.' });
    }
  });
  return { valid: issues.length === 0, issues };
}

export function validatePaginationSpec(spec: UiPaginationSpec): UiValidationResult {
  const issues: UiValidationIssue[] = [];
  if (!isRecord(spec)) {
    issues.push({ path: 'pagination', code: 'INVALID_OBJECT', message: 'Pagination spec must be an object.' });
    return { valid: false, issues };
  }
  if (typeof spec.page !== 'number' || !Number.isInteger(spec.page) || spec.page < 1) {
    issues.push({ path: 'pagination.page', code: 'INVALID_NUMBER', message: 'page must be an integer >= 1.' });
  }
  if (spec.totalPages !== undefined && (typeof spec.totalPages !== 'number' || !Number.isInteger(spec.totalPages) || spec.totalPages < 1)) {
    issues.push({ path: 'pagination.totalPages', code: 'INVALID_NUMBER', message: 'totalPages must be an integer >= 1.' });
  }
  if (spec.totalItems !== undefined && (typeof spec.totalItems !== 'number' || !Number.isInteger(spec.totalItems) || spec.totalItems < 0)) {
    issues.push({ path: 'pagination.totalItems', code: 'INVALID_NUMBER', message: 'totalItems must be a non-negative integer.' });
  }
  if (spec.pageSize !== undefined && (typeof spec.pageSize !== 'number' || !Number.isInteger(spec.pageSize) || spec.pageSize < 1)) {
    issues.push({ path: 'pagination.pageSize', code: 'INVALID_NUMBER', message: 'pageSize must be an integer >= 1.' });
  }
  return { valid: issues.length === 0, issues };
}

export function computeTotalPages(spec: UiPaginationSpec): number {
  if (typeof spec.totalPages === 'number' && Number.isFinite(spec.totalPages) && spec.totalPages >= 1) {
    return Math.floor(spec.totalPages);
  }
  const pageSize = typeof spec.pageSize === 'number' && spec.pageSize >= 1 ? Math.floor(spec.pageSize) : 25;
  const totalItems = typeof spec.totalItems === 'number' && spec.totalItems >= 0 ? Math.floor(spec.totalItems) : 0;
  return Math.max(1, Math.ceil(totalItems / pageSize));
}

export function computePaginationRange(
  currentPage: number,
  totalPages: number,
  siblingCount = 1
): PaginationRangeEntry[] {
  const total = Math.max(1, Math.floor(totalPages));
  const current = Math.max(1, Math.min(total, Math.floor(currentPage)));
  const siblings = Math.max(0, Math.floor(siblingCount));
  const totalNumbers = siblings * 2 + 5;
  if (total <= totalNumbers) {
    return Array.from({ length: total }, (_, i) => ({ type: 'page', page: i + 1 }));
  }

  const leftSibling = Math.max(current - siblings, 2);
  const rightSibling = Math.min(current + siblings, total - 1);
  const showLeftDots = leftSibling > 2;
  const showRightDots = rightSibling < total - 1;
  const entries: PaginationRangeEntry[] = [{ type: 'page', page: 1 }];

  if (showLeftDots) {
    entries.push({ type: 'ellipsis', key: 'left' });
  } else {
    for (let p = 2; p < leftSibling; p++) entries.push({ type: 'page', page: p });
  }
  for (let p = leftSibling; p <= rightSibling; p++) {
    entries.push({ type: 'page', page: p });
  }
  if (showRightDots) {
    entries.push({ type: 'ellipsis', key: 'right' });
  } else {
    for (let p = rightSibling + 1; p < total; p++) entries.push({ type: 'page', page: p });
  }
  entries.push({ type: 'page', page: total });
  return entries;
}

/**
 * Renders SSR-ready breadcrumbs with optional automatic middle-item collapse.
 */
export function renderBreadcrumbsHtml(
  spec: UiBreadcrumbsSpec,
  expanded = false
): string {
  const items = Array.isArray(spec.items) ? spec.items : [];
  const maxItems = typeof spec.maxItems === 'number' && spec.maxItems >= 2 ? Math.floor(spec.maxItems) : items.length;
  const shouldCollapse = !expanded && items.length > maxItems;

  const visible: Array<UiBreadcrumbItemSpec | { __collapsed: true }> = shouldCollapse
    ? [items[0]!, { __collapsed: true }, ...items.slice(-(maxItems - 1))]
    : items;

  const listHtml = visible
    .map((entry, idx) => {
      const sep = idx > 0 ? `<span class="pui-breadcrumbs-sep" aria-hidden="true">${renderUiIconSvg('chevronRight', 13)}</span>` : '';
      if ('__collapsed' in entry) {
        return (
          `<li class="pui-breadcrumbs-item">${sep}` +
          `<button type="button" class="pui-breadcrumbs-expand" aria-label="${escapeHtml(spec.expandLabel ?? 'Show all breadcrumb items')}" data-pui-crumb-expand="true">...</button></li>`
        );
      }
      const isLast = idx === visible.length - 1;
      const isCurrent = Boolean(entry.current) || isLast;
      const href = !isCurrent ? safeHref(entry.href) : null;
      const origIndex = items.indexOf(entry);
      const node = isCurrent
        ? `<span class="pui-breadcrumbs-current" aria-current="page">${escapeHtml(entry.label)}</span>`
        : href
          ? `<a${renderAttrs({ class: 'pui-breadcrumbs-link', href, 'data-pui-crumb-idx': String(origIndex) })}>${escapeHtml(entry.label)}</a>`
          : `<button${renderAttrs({ type: 'button', class: 'pui-breadcrumbs-expand', 'data-pui-crumb-idx': String(origIndex) })}>${escapeHtml(entry.label)}</button>`;
      return `<li class="pui-breadcrumbs-item">${sep}${node}</li>`;
    })
    .join('');

  return `<nav${renderAttrs({
    id: safeId(spec.id),
    class: 'pui-surface pui-breadcrumbs',
    'data-theme': spec.theme,
    dir: spec.dir,
    'aria-label': spec.ariaLabel ?? 'Breadcrumb',
    'data-pui-breadcrumbs': 'true',
  })}><ol class="pui-breadcrumbs-list">${listHtml}</ol></nav>`;
}

export class Breadcrumbs {
  private container: HTMLElement;
  private options: BreadcrumbsOptions;
  private expanded = false;

  constructor(container: HTMLElement, options: BreadcrumbsOptions) {
    this.container = container;
    this.options = { ...options };
    this.onClickBound = this.onClick.bind(this);
    this.container.addEventListener('click', this.onClickBound);
    this.render();
  }

  private onClickBound: (ev: MouseEvent) => void;

  private render(): void {
    if (typeof document !== 'undefined') injectUiStyles(this.container.getRootNode() as Document | ShadowRoot);
    this.container.innerHTML = renderBreadcrumbsHtml(this.options, this.expanded);
  }

  private onClick(ev: MouseEvent): void {
    const target = ev.target as HTMLElement | null;
    if (target?.closest('[data-pui-crumb-expand]')) {
      this.expand();
      return;
    }
    const itemEl = target?.closest<HTMLElement>('[data-pui-crumb-idx]');
    if (!itemEl) return;
    const idx = Number(itemEl.getAttribute('data-pui-crumb-idx'));
    const item = this.options.items[idx];
    if (item && this.options.onNavigate) {
      if (itemEl.tagName === 'A') ev.preventDefault();
      this.options.onNavigate(item, idx);
    }
  }

  expand(): void {
    this.expanded = true;
    this.render();
    this.options.onExpand?.();
  }

  isExpanded(): boolean {
    return this.expanded;
  }

  update(nextOptions: Partial<BreadcrumbsOptions>): void {
    this.options = { ...this.options, ...nextOptions };
    this.render();
  }

  destroy(): void {
    this.container.removeEventListener('click', this.onClickBound);
    this.container.innerHTML = '';
  }
}

export class BreadcrumbsElement extends (typeof HTMLElement !== 'undefined' ? HTMLElement : class {} as typeof HTMLElement) {
  static get observedAttributes(): string[] {
    return ['max-items', 'theme', 'dir', 'config'];
  }
  private _ctrl: Breadcrumbs | null = null;
  private _opts: BreadcrumbsOptions | null = null;
  set options(next: BreadcrumbsOptions) {
    this._opts = next;
    if (this._ctrl) this._ctrl.update(next);
    else if (this.isConnected) this.mount();
  }
  get options(): BreadcrumbsOptions | null {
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
    const cfg = rawCfg ? parseUiSpec<Partial<UiBreadcrumbsSpec>>(rawCfg) : null;
    const maxAttr = this.getAttribute('max-items');
    const opts: BreadcrumbsOptions = {
      ...(cfg ?? {}),
      ...(this._opts ?? {}),
      items: this._opts?.items ?? cfg?.items ?? [],
      ...(maxAttr && Number.isInteger(Number(maxAttr)) ? { maxItems: Number(maxAttr) } : {}),
    };
    if (this._ctrl) this._ctrl.update(opts);
    else this._ctrl = new Breadcrumbs(this, opts);
  }
}

export function registerBreadcrumbsElement(tagName = 'pallattu-breadcrumbs'): void {
  if (typeof customElements === 'undefined' || customElements.get(tagName)) return;
  customElements.define(tagName, BreadcrumbsElement);
}

/**
 * Renders SSR-ready accessible pagination controls with optional page-size selector.
 */
export function renderPaginationHtml(spec: UiPaginationSpec): string {
  const total = computeTotalPages(spec);
  const current = Math.max(1, Math.min(total, Math.floor(spec.page || 1)));
  const pageSize = typeof spec.pageSize === 'number' && spec.pageSize >= 1 ? Math.floor(spec.pageSize) : 25;
  const entries = computePaginationRange(current, total, spec.siblingCount ?? 1);

  const renderPageCtrl = (page: number, label: string, disabled = false, active = false, ariaLabel?: string): string => {
    const href = !disabled && spec.hrefTemplate ? safeHref(spec.hrefTemplate.replace('{page}', String(page))) : null;
    if (href && !active) {
      return `<a${renderAttrs({
        class: 'pui-page-btn',
        href,
        'aria-label': ariaLabel ?? `Page ${page}`,
        'data-pui-page': String(page),
      })}>${label}</a>`;
    }
    return `<button${renderAttrs({
      type: 'button',
      class: 'pui-page-btn',
      disabled: disabled ? true : undefined,
      'aria-current': active ? 'page' : undefined,
      'aria-label': ariaLabel ?? `Page ${page}`,
      'data-pui-page': disabled ? undefined : String(page),
    })}>${label}</button>`;
  };

  const listItems: string[] = [];
  if (spec.showFirstLast) {
    listItems.push(`<li>${renderPageCtrl(1, '«', current <= 1, false, 'First page')}</li>`);
  }
  listItems.push(`<li>${renderPageCtrl(Math.max(1, current - 1), renderUiIconSvg('arrowLeft', 14), current <= 1, false, 'Previous page')}</li>`);
  for (const entry of entries) {
    if (entry.type === 'ellipsis') {
      listItems.push(`<li><span class="pui-pagination-ellipsis" aria-hidden="true">...</span></li>`);
    } else {
      listItems.push(`<li>${renderPageCtrl(entry.page, String(entry.page), false, entry.page === current)}</li>`);
    }
  }
  listItems.push(`<li>${renderPageCtrl(Math.min(total, current + 1), renderUiIconSvg('arrowRight', 14), current >= total, false, 'Next page')}</li>`);
  if (spec.showFirstLast) {
    listItems.push(`<li>${renderPageCtrl(total, '»', current >= total, false, 'Last page')}</li>`);
  }

  let sizeHtml = '';
  if (Array.isArray(spec.pageSizeOptions) && spec.pageSizeOptions.length > 0) {
    const optsHtml = spec.pageSizeOptions
      .filter((n) => typeof n === 'number' && Number.isInteger(n) && n > 0)
      .map((n) => `<option value="${n}"${n === pageSize ? ' selected' : ''}>${n}</option>`)
      .join('');
    sizeHtml = `<label class="pui-pagination-size"><span>Rows per page</span><select class="pui-input" style="width:auto;" data-pui-page-size="true">${optsHtml}</select></label>`;
  }

  return (
    `<nav${renderAttrs({
      id: safeId(spec.id),
      class: 'pui-surface pui-pagination',
      'data-theme': spec.theme,
      dir: spec.dir,
      'aria-label': spec.ariaLabel ?? 'Pagination',
      'data-pui-pagination': 'true',
    })}><ul class="pui-pagination-list">${listItems.join('')}</ul>${sizeHtml}</nav>`
  );
}

export class Pagination {
  private container: HTMLElement;
  private options: PaginationOptions;

  constructor(container: HTMLElement, options: PaginationOptions) {
    this.container = container;
    this.options = { ...options };
    this.onClickBound = this.onClick.bind(this);
    this.onChangeBound = this.onSizeChange.bind(this);
    this.container.addEventListener('click', this.onClickBound);
    this.container.addEventListener('change', this.onChangeBound);
    this.render();
  }

  private onClickBound: (ev: MouseEvent) => void;
  private onChangeBound: (ev: Event) => void;

  private render(): void {
    if (typeof document !== 'undefined') injectUiStyles(this.container.getRootNode() as Document | ShadowRoot);
    this.container.innerHTML = renderPaginationHtml(this.options);
  }

  private onClick(ev: MouseEvent): void {
    const btn = (ev.target as HTMLElement | null)?.closest<HTMLElement>('[data-pui-page]');
    if (!btn || (btn as HTMLButtonElement).disabled) return;
    if (btn.tagName === 'A' && this.options.onChange) ev.preventDefault();
    const page = Number(btn.getAttribute('data-pui-page'));
    if (Number.isInteger(page)) this.setPage(page);
  }

  private onSizeChange(ev: Event): void {
    const sel = (ev.target as HTMLElement | null)?.closest<HTMLSelectElement>('[data-pui-page-size]');
    if (!sel) return;
    const nextSize = Number(sel.value);
    if (Number.isInteger(nextSize) && nextSize >= 1) this.setPageSize(nextSize);
  }

  getPage(): number {
    return Math.max(1, Math.min(computeTotalPages(this.options), Math.floor(this.options.page || 1)));
  }

  setPage(page: number): void {
    const total = computeTotalPages(this.options);
    const nextPage = Math.max(1, Math.min(total, Math.floor(page)));
    if (nextPage === this.options.page) return;
    this.options.page = nextPage;
    this.render();
    this.options.onChange?.({ page: nextPage, pageSize: this.options.pageSize ?? 25 });
  }

  getPageSize(): number {
    return this.options.pageSize ?? 25;
  }

  setPageSize(pageSize: number): void {
    const nextSize = Math.max(1, Math.floor(pageSize));
    this.options.pageSize = nextSize;
    this.options.page = 1;
    this.render();
    this.options.onChange?.({ page: 1, pageSize: nextSize });
  }

  update(nextOptions: Partial<PaginationOptions>): void {
    this.options = { ...this.options, ...nextOptions };
    this.render();
  }

  destroy(): void {
    this.container.removeEventListener('click', this.onClickBound);
    this.container.removeEventListener('change', this.onChangeBound);
    this.container.innerHTML = '';
  }
}

export class PaginationElement extends (typeof HTMLElement !== 'undefined' ? HTMLElement : class {} as typeof HTMLElement) {
  static get observedAttributes(): string[] {
    return ['page', 'total-pages', 'page-size', 'theme', 'dir', 'config'];
  }
  private _ctrl: Pagination | null = null;
  private _opts: PaginationOptions | null = null;
  set options(next: PaginationOptions) {
    this._opts = next;
    if (this._ctrl) this._ctrl.update(next);
    else if (this.isConnected) this.mount();
  }
  get options(): PaginationOptions | null {
    return this._opts;
  }
  connectedCallback(): void {
    this.mount();
  }
  disconnectedCallback(): void {
    if (this._ctrl) {
      this._opts = { ...(this._opts ?? { page: 1 }), page: this._ctrl.getPage(), pageSize: this._ctrl.getPageSize() };
    }
    this._ctrl?.destroy();
    this._ctrl = null;
  }
  attributeChangedCallback(): void {
    if (this.isConnected) this.mount();
  }
  private mount(): void {
    const rawCfg = this.getAttribute('config');
    const cfg = rawCfg ? parseUiSpec<Partial<UiPaginationSpec>>(rawCfg) : null;
    const p = this.getAttribute('page');
    const tp = this.getAttribute('total-pages');
    const ps = this.getAttribute('page-size');
    const opts: PaginationOptions = {
      ...(cfg ?? {}),
      ...(this._opts ?? {}),
      page: p && Number.isInteger(Number(p)) ? Number(p) : (this._opts?.page ?? cfg?.page ?? 1),
      ...(tp && Number.isInteger(Number(tp)) ? { totalPages: Number(tp) } : {}),
      ...(ps && Number.isInteger(Number(ps)) ? { pageSize: Number(ps) } : {}),
    };
    if (this._ctrl) this._ctrl.update(opts);
    else this._ctrl = new Pagination(this, opts);
  }
}

export function registerPaginationElement(tagName = 'pallattu-pagination'): void {
  if (typeof customElements === 'undefined' || customElements.get(tagName)) return;
  customElements.define(tagName, PaginationElement);
}

/** @deprecated Use `Breadcrumbs` instead. */
export { Breadcrumbs as PallattuBreadcrumbs };
/** @deprecated Use `BreadcrumbsElement` instead. */
export { BreadcrumbsElement as PallattuBreadcrumbsElement };
/** @deprecated Use `registerBreadcrumbsElement` instead. */
export { registerBreadcrumbsElement as registerPallattuBreadcrumbsElement };
/** @deprecated Use `Pagination` instead. */
export { Pagination as PallattuPagination };
/** @deprecated Use `PaginationElement` instead. */
export { PaginationElement as PallattuPaginationElement };
/** @deprecated Use `registerPaginationElement` instead. */
export { registerPaginationElement as registerPallattuPaginationElement };
/** @deprecated Use `BreadcrumbsOptions` instead. */
export type PallattuBreadcrumbsOptions = BreadcrumbsOptions;
/** @deprecated Use `PaginationOptions` instead. */
export type PallattuPaginationOptions = PaginationOptions;
