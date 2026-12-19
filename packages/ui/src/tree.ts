import { escapeHtml, parseUiSpec, renderAttrs } from './html.js';
import { renderUiIconSvg } from './icons.js';
import { injectUiStyles } from './tokens.js';
import type {
  UiDirection,
  UiTheme,
  UiTreeNodeSpec,
  UiTreeSpec,
  UiValidationIssue,
  UiValidationResult,
} from './types.js';

export type { UiTreeNodeSpec, UiTreeSpec } from './types.js';

export interface UiFlatTreeRow {
  id: string;
  node: UiTreeNodeSpec;
  depth: number;
  parentId: string | null;
  hasChildren: boolean;
  isExpanded: boolean;
  posInSet: number;
  setSize: number;
}

export interface UiTreeVirtualWindow {
  startIndex: number;
  endIndex: number;
  topSpacerPx: number;
  bottomSpacerPx: number;
  totalHeightPx: number;
}

export interface UiTreeSelectEvent {
  selectedIds: string[];
  node: UiTreeNodeSpec;
}

export interface UiTreeToggleEvent {
  id: string;
  expanded: boolean;
}

export interface TreeOptions extends UiTreeSpec {
  onSelect?: (detail: UiTreeSelectEvent) => void;
  onToggle?: (detail: UiTreeToggleEvent) => void;
}

export interface TreeElementAttributes {
  theme?: UiTheme;
  dir?: UiDirection;
  'selection-mode'?: 'single' | 'multiple';
  config?: string;
}

function isRecord(val: unknown): val is Record<string, unknown> {
  return Boolean(val) && typeof val === 'object' && !Array.isArray(val);
}

/**
 * Validates recursive UiTreeSpec nodes cleanly without DOM access.
 */
export function validateTreeSpec(spec: unknown): UiValidationResult {
  const issues: UiValidationIssue[] = [];
  if (!isRecord(spec)) {
    return {
      valid: false,
      issues: [{ path: '', code: 'INVALID_SPEC', message: 'Tree spec must be an object.' }],
    };
  }
  if (!Array.isArray(spec.nodes)) {
    return {
      valid: false,
      issues: [{ path: 'nodes', code: 'REQUIRED_ARRAY', message: 'nodes must be an array.' }],
    };
  }

  const seenIds = new Set<string>();
  const walk = (nodes: unknown[], pathPrefix: string): void => {
    nodes.forEach((raw, idx) => {
      const prefix = `${pathPrefix}[${idx}]`;
      if (!isRecord(raw)) {
        issues.push({ path: prefix, code: 'INVALID_ITEM', message: 'Tree node must be an object.' });
        return;
      }
      if (typeof raw.id !== 'string' || !raw.id.trim()) {
        issues.push({ path: `${prefix}.id`, code: 'REQUIRED_STRING', message: 'Node id must be non-empty.' });
      } else if (seenIds.has(raw.id)) {
        issues.push({ path: `${prefix}.id`, code: 'DUPLICATE_ID', message: `Duplicate node id "${raw.id}".` });
      } else {
        seenIds.add(raw.id);
      }
      if (typeof raw.label !== 'string' || !raw.label.trim()) {
        issues.push({ path: `${prefix}.label`, code: 'REQUIRED_STRING', message: 'Node label must be non-empty.' });
      }
      if (raw.children !== undefined) {
        if (!Array.isArray(raw.children)) {
          issues.push({ path: `${prefix}.children`, code: 'INVALID_ITEM', message: 'children must be an array.' });
        } else {
          walk(raw.children, `${prefix}.children`);
        }
      }
    });
  };
  walk(spec.nodes, 'nodes');
  return { valid: issues.length === 0, issues };
}

/**
 * Collects all branch node IDs in the tree for Expand All helpers.
 */
export function collectBranchIds(nodes: readonly UiTreeNodeSpec[]): string[] {
  const result: string[] = [];
  const walk = (items: readonly UiTreeNodeSpec[]): void => {
    for (const node of items) {
      if (node.children && node.children.length > 0) {
        result.push(node.id);
        walk(node.children);
      }
    }
  };
  walk(nodes);
  return result;
}

/**
 * Flattens visible tree nodes according to expandedIds into WAI-ARIA metadata rows.
 */
export function flattenVisibleTree(
  nodes: readonly UiTreeNodeSpec[],
  expandedIds: ReadonlySet<string>,
): UiFlatTreeRow[] {
  const rows: UiFlatTreeRow[] = [];
  const walk = (items: readonly UiTreeNodeSpec[], depth: number, parentId: string | null): void => {
    const setSize = items.length;
    items.forEach((node, idx) => {
      const hasChildren = Boolean(node.children && node.children.length > 0);
      const isExpanded = hasChildren && expandedIds.has(node.id);
      rows.push({
        id: node.id,
        node,
        depth,
        parentId,
        hasChildren,
        isExpanded,
        posInSet: idx + 1,
        setSize,
      });
      if (hasChildren && isExpanded && node.children) {
        walk(node.children, depth + 1, node.id);
      }
    });
  };
  walk(nodes, 1, null);
  return rows;
}

/**
 * Computes virtualized row window and spacer heights for tree viewports.
 */
export function computeTreeVirtualWindow(
  totalCount: number,
  scrollTop: number,
  viewportHeight: number,
  itemHeight: number,
  overscan = 5,
): UiTreeVirtualWindow {
  const count = Math.max(0, Math.floor(totalCount));
  const rowH = Math.max(20, Math.floor(itemHeight));
  const viewH = Math.max(rowH, Math.floor(viewportHeight));
  if (count === 0) {
    return { startIndex: 0, endIndex: -1, topSpacerPx: 0, bottomSpacerPx: 0, totalHeightPx: 0 };
  }
  const totalHeightPx = count * rowH;
  const safeScroll = Math.max(0, Math.min(scrollTop, Math.max(0, totalHeightPx - viewH)));
  const firstVisible = Math.floor(safeScroll / rowH);
  const visibleCount = Math.ceil(viewH / rowH);
  const startIndex = Math.max(0, firstVisible - overscan);
  const endIndex = Math.min(count - 1, firstVisible + visibleCount + overscan);
  return {
    startIndex,
    endIndex,
    topSpacerPx: startIndex * rowH,
    bottomSpacerPx: Math.max(0, (count - 1 - endIndex) * rowH),
    totalHeightPx,
  };
}

function renderTreeRowsHtml(
  visibleRows: readonly UiFlatTreeRow[],
  selectedIds: ReadonlySet<string>,
  focusedId: string | null,
  scrollTop: number,
  viewportHeight: number,
  itemHeight: number,
): string {
  if (visibleRows.length === 0) {
    return `<div style="padding:16px;text-align:center;font-size:13px;">No tree items.</div>`;
  }
  const win = computeTreeVirtualWindow(visibleRows.length, scrollTop, viewportHeight, itemHeight);
  const parts: string[] = [];
  if (win.topSpacerPx > 0) {
    parts.push(`<div class="pui-tree-spacer" style="height:${win.topSpacerPx}px;" aria-hidden="true"></div>`);
  }
  for (let i = win.startIndex; i <= win.endIndex; i++) {
    const row = visibleRows[i]!;
    const isSelected = selectedIds.has(row.id);
    const isFocused = focusedId === row.id || (!focusedId && i === 0);
    const indentPx = 8 + (row.depth - 1) * 18;
    const toggleHtml = row.hasChildren
      ? `<span${renderAttrs({
          class: 'pui-tree-toggle',
          'data-pui-tree-toggle': row.id,
          'aria-hidden': 'true',
        })}>${row.isExpanded ? 'v' : '>'}</span>`
      : `<span class="pui-tree-toggle" aria-hidden="true"></span>`;

    const iconHtml = row.node.icon
      ? `<span aria-hidden="true" style="display:inline-flex;align-items:center;">${renderUiIconSvg(
          row.node.icon,
          14,
        )}</span>`
      : row.hasChildren
        ? `<span aria-hidden="true" style="display:inline-flex;align-items:center;">${renderUiIconSvg(
            'folder',
            14,
          )}</span>`
        : '';

    const badgeHtml = row.node.badge
      ? `<span class="pui-badge pui-badge--sm pui-badge--subtle pui-tone-neutral">${escapeHtml(row.node.badge)}</span>`
      : '';

    parts.push(
      `<div${renderAttrs({
        role: 'treeitem',
        class: 'pui-tree-item',
        style: `height:${itemHeight}px;padding-inline-start:${indentPx}px;`,
        tabindex: isFocused ? '0' : '-1',
        'data-pui-tree-id': row.id,
        'aria-level': String(row.depth),
        'aria-posinset': String(row.posInSet),
        'aria-setsize': String(row.setSize),
        'aria-expanded': row.hasChildren ? (row.isExpanded ? 'true' : 'false') : undefined,
        'aria-selected': isSelected ? 'true' : 'false',
        'aria-disabled': row.node.disabled ? 'true' : undefined,
      })}>` +
        `${toggleHtml}${iconHtml}<span class="pui-tree-label">${escapeHtml(row.node.label)}</span>${badgeHtml}</div>`,
    );
  }
  if (win.bottomSpacerPx > 0) {
    parts.push(`<div class="pui-tree-spacer" style="height:${win.bottomSpacerPx}px;" aria-hidden="true"></div>`);
  }
  return parts.join('');
}

/**
 * Renders SSR-first accessible virtualized TreeView HTML with WAI-ARIA treeitem semantics.
 */
export function renderTreeHtml(
  spec: UiTreeSpec,
  override?: { expandedIds?: Set<string>; selectedIds?: Set<string>; focusedId?: string | null; scrollTop?: number; announcement?: string },
): string {
  const expanded = override?.expandedIds ?? new Set(spec.expandedIds ?? []);
  const selected = override?.selectedIds ?? new Set(spec.selectedIds ?? []);
  const nodes = Array.isArray(spec.nodes) ? spec.nodes : [];
  const visible = flattenVisibleTree(nodes, expanded);
  const focusedId = override?.focusedId ?? visible[0]?.id ?? null;
  const itemHeight = Math.max(24, Math.floor(spec.itemHeight ?? 32));
  const viewportHeight = Math.max(120, Math.floor(spec.viewportHeight ?? 280));

  const inner = renderTreeRowsHtml(
    visible,
    selected,
    focusedId,
    override?.scrollTop ?? 0,
    viewportHeight,
    itemHeight,
  );

  return (
    `<div${renderAttrs({
      id: spec.id,
      class: 'pui-surface pui-tree',
      'data-pui-tree': 'true',
      'data-theme': spec.theme,
      dir: spec.dir,
    })}>` +
    `<div${renderAttrs({
      role: 'tree',
      class: 'pui-tree-viewport',
      style: `max-height:${viewportHeight}px;`,
      'aria-label': spec.ariaLabel ?? 'Hierarchy explorer',
      'aria-multiselectable': spec.selectionMode === 'multiple' ? 'true' : undefined,
      'data-pui-tree-viewport': 'true',
    })}>${inner}</div>` +
    `<div class="pui-sr-only" aria-live="polite" data-pui-tree-live>${escapeHtml(
      override?.announcement ?? '',
    )}</div>` +
    `</div>`
  );
}

/**
 * Interactive accessible virtualized TreeView controller with WAI-ARIA keyboard navigation.
 */
export class Tree {
  private container: HTMLElement;
  private options: TreeOptions;
  private expandedIds: Set<string>;
  private selectedIds: Set<string>;
  private focusedId: string | null;
  private visibleRows: UiFlatTreeRow[] = [];
  private scrollTop = 0;
  private announcement = '';
  private destroyed = false;

  private readonly onClickBound = (e: MouseEvent): void => {
    this.handleClick(e);
  };
  private readonly onKeyDownBound = (e: KeyboardEvent): void => {
    this.handleKeyDown(e);
  };
  private readonly onScrollBound = (): void => {
    const vp = this.getViewport();
    if (!vp) return;
    this.scrollTop = vp.scrollTop;
    this.refreshRows(false);
  };

  constructor(target: HTMLElement | string, options: TreeOptions) {
    const el = typeof target === 'string' ? document.querySelector<HTMLElement>(target) : target;
    if (!el) throw new Error('Tree target element not found.');
    this.container = el;
    this.options = { ...options, nodes: [...options.nodes] };
    this.expandedIds = new Set(options.expandedIds ?? []);
    this.selectedIds = new Set(options.selectedIds ?? []);
    this.visibleRows = flattenVisibleTree(this.options.nodes, this.expandedIds);
    this.focusedId = this.visibleRows[0]?.id ?? null;

    injectUiStyles(this.container.getRootNode() as Document | ShadowRoot);
    this.container.addEventListener('click', this.onClickBound);
    this.container.addEventListener('keydown', this.onKeyDownBound);
    this.mount();
  }

  private getViewport(): HTMLElement | null {
    return this.container.querySelector<HTMLElement>('[data-pui-tree-viewport]');
  }

  private isRtl(): boolean {
    if (this.options.dir === 'rtl') return true;
    const root = this.container.querySelector<HTMLElement>('[data-pui-tree]');
    return root ? getComputedStyle(root).direction === 'rtl' : false;
  }

  private refreshRows(restoreFocus = false): void {
    if (this.destroyed) return;
    this.visibleRows = flattenVisibleTree(this.options.nodes, this.expandedIds);
    if (!this.focusedId || !this.visibleRows.some((r) => r.id === this.focusedId)) {
      this.focusedId = this.visibleRows[0]?.id ?? null;
    }

    const vp = this.getViewport();
    if (!vp) return;
    const itemHeight = Math.max(24, Math.floor(this.options.itemHeight ?? 32));
    const viewportHeight = Math.max(120, Math.floor(this.options.viewportHeight ?? 280));

    if (restoreFocus && this.focusedId) {
      const idx = this.visibleRows.findIndex((r) => r.id === this.focusedId);
      if (idx >= 0) {
        const top = idx * itemHeight;
        const bottom = top + itemHeight;
        if (top < vp.scrollTop) {
          vp.scrollTop = top;
        } else if (bottom > vp.scrollTop + viewportHeight) {
          vp.scrollTop = bottom - viewportHeight;
        }
        this.scrollTop = vp.scrollTop;
      }
    }

    vp.innerHTML = renderTreeRowsHtml(
      this.visibleRows,
      this.selectedIds,
      this.focusedId,
      this.scrollTop,
      viewportHeight,
      itemHeight,
    );

    const liveEl = this.container.querySelector<HTMLElement>('[data-pui-tree-live]');
    if (liveEl) liveEl.textContent = this.announcement;

    if (restoreFocus && this.focusedId) {
      const el = vp.querySelector<HTMLElement>(`[data-pui-tree-id="${CSS.escape(this.focusedId)}"]`);
      el?.focus();
    }
  }

  private mount(): void {
    if (this.destroyed) return;
    this.getViewport()?.removeEventListener('scroll', this.onScrollBound);
    this.container.innerHTML = renderTreeHtml(this.options, {
      expandedIds: this.expandedIds,
      selectedIds: this.selectedIds,
      focusedId: this.focusedId,
      scrollTop: this.scrollTop,
      announcement: this.announcement,
    });
    this.visibleRows = flattenVisibleTree(this.options.nodes, this.expandedIds);
    this.getViewport()?.addEventListener('scroll', this.onScrollBound);
  }

  private findRow(id: string): UiFlatTreeRow | undefined {
    return this.visibleRows.find((r) => r.id === id);
  }

  private handleClick(e: MouseEvent): void {
    const target = e.target as HTMLElement | null;
    if (!target) return;

    const toggleEl = target.closest<HTMLElement>('[data-pui-tree-toggle]');
    if (toggleEl) {
      const id = toggleEl.getAttribute('data-pui-tree-toggle');
      if (id) {
        this.focusedId = id;
        this.toggleExpand(id, true);
      }
      return;
    }

    const rowEl = target.closest<HTMLElement>('[data-pui-tree-id]');
    if (rowEl) {
      const id = rowEl.getAttribute('data-pui-tree-id');
      if (!id) return;
      const row = this.findRow(id);
      if (!row || row.node.disabled) return;
      this.focusedId = id;
      this.select(id, true);
    }
  }

  private handleKeyDown(e: KeyboardEvent): void {
    if (e.defaultPrevented) return;
    const raw = (e.composedPath()[0] as HTMLElement | null) ?? (e.target as HTMLElement | null);
    const id = raw?.getAttribute('data-pui-tree-id');
    if (!id) return;
    const currentIdx = this.visibleRows.findIndex((r) => r.id === id);
    if (currentIdx < 0) return;
    const current = this.visibleRows[currentIdx]!;
    const rtl = this.isRtl();
    const expandKey = rtl ? 'ArrowLeft' : 'ArrowRight';
    const collapseKey = rtl ? 'ArrowRight' : 'ArrowLeft';

    if (e.key === 'ArrowDown') {
      const next = this.visibleRows[currentIdx + 1];
      if (next) {
        e.preventDefault();
        this.focusedId = next.id;
        this.refreshRows(true);
      }
      return;
    }
    if (e.key === 'ArrowUp') {
      const prev = this.visibleRows[currentIdx - 1];
      if (prev) {
        e.preventDefault();
        this.focusedId = prev.id;
        this.refreshRows(true);
      }
      return;
    }
    if (e.key === 'Home') {
      if (this.visibleRows[0]) {
        e.preventDefault();
        this.focusedId = this.visibleRows[0].id;
        this.refreshRows(true);
      }
      return;
    }
    if (e.key === 'End') {
      const last = this.visibleRows[this.visibleRows.length - 1];
      if (last) {
        e.preventDefault();
        this.focusedId = last.id;
        this.refreshRows(true);
      }
      return;
    }
    if (e.key === expandKey) {
      e.preventDefault();
      if (current.hasChildren && !current.isExpanded) {
        this.expand(current.id, true);
      } else if (current.hasChildren && current.isExpanded && this.visibleRows[currentIdx + 1]) {
        this.focusedId = this.visibleRows[currentIdx + 1]!.id;
        this.refreshRows(true);
      }
      return;
    }
    if (e.key === collapseKey) {
      e.preventDefault();
      if (current.hasChildren && current.isExpanded) {
        this.collapse(current.id, true);
      } else if (current.parentId) {
        this.focusedId = current.parentId;
        this.refreshRows(true);
      }
      return;
    }
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      if (!current.node.disabled) {
        this.select(current.id, true);
      }
      return;
    }
    if (e.key.length === 1 && !e.ctrlKey && !e.metaKey && !e.altKey) {
      const ch = e.key.toLowerCase();
      for (let offset = 1; offset <= this.visibleRows.length; offset++) {
        const candidate = this.visibleRows[(currentIdx + offset) % this.visibleRows.length]!;
        if (candidate.node.label.toLowerCase().startsWith(ch)) {
          this.focusedId = candidate.id;
          this.refreshRows(true);
          break;
        }
      }
    }
  }

  public expand(id: string, restoreFocus = false): void {
    if (this.expandedIds.has(id)) return;
    this.expandedIds.add(id);
    this.announcement = `Expanded ${id}`;
    this.refreshRows(restoreFocus);
    this.options.onToggle?.({ id, expanded: true });
  }

  public collapse(id: string, restoreFocus = false): void {
    if (!this.expandedIds.has(id)) return;
    this.expandedIds.delete(id);
    this.announcement = `Collapsed ${id}`;
    this.refreshRows(restoreFocus);
    this.options.onToggle?.({ id, expanded: false });
  }

  public toggleExpand(id: string, restoreFocus = false): void {
    if (this.expandedIds.has(id)) {
      this.collapse(id, restoreFocus);
    } else {
      this.expand(id, restoreFocus);
    }
  }

  public expandAll(): void {
    this.expandedIds = new Set(collectBranchIds(this.options.nodes));
    this.announcement = 'Expanded all groups';
    this.refreshRows(false);
  }

  public collapseAll(): void {
    this.expandedIds.clear();
    this.announcement = 'Collapsed all groups';
    this.refreshRows(false);
  }

  public select(id: string, restoreFocus = false): void {
    const row = this.findRow(id);
    if (!row || row.node.disabled) return;
    if (this.options.selectionMode === 'multiple') {
      if (this.selectedIds.has(id)) this.selectedIds.delete(id);
      else this.selectedIds.add(id);
    } else {
      this.selectedIds = new Set([id]);
    }
    this.focusedId = id;
    this.announcement = `Selected ${row.node.label}`;
    this.refreshRows(restoreFocus);
    this.options.onSelect?.({ selectedIds: Array.from(this.selectedIds), node: row.node });
  }

  public getSelectedIds(): string[] {
    return Array.from(this.selectedIds);
  }

  public getExpandedIds(): string[] {
    return Array.from(this.expandedIds);
  }

  public update(next: Partial<TreeOptions>): void {
    this.options = {
      ...this.options,
      ...next,
      nodes: next.nodes ? [...next.nodes] : this.options.nodes,
    };
    if (next.expandedIds !== undefined) this.expandedIds = new Set(next.expandedIds);
    if (next.selectedIds !== undefined) this.selectedIds = new Set(next.selectedIds);
    this.mount();
  }

  public destroy(): void {
    this.destroyed = true;
    this.getViewport()?.removeEventListener('scroll', this.onScrollBound);
    this.container.removeEventListener('click', this.onClickBound);
    this.container.removeEventListener('keydown', this.onKeyDownBound);
  }
}

const SsrSafeHTMLElement: typeof HTMLElement =
  typeof HTMLElement !== 'undefined' ? HTMLElement : (class {} as typeof HTMLElement);

/**
 * Custom Element wrapper `<pallattu-tree>` preserving expansion & selection across reconnects.
 */
export class TreeElement extends SsrSafeHTMLElement {
  static get observedAttributes(): string[] {
    return ['theme', 'dir', 'selection-mode', 'config'];
  }

  private _options: TreeOptions = { nodes: [] };
  private _controller: Tree | null = null;
  private _preserved: { expanded: string[]; selected: string[] } | null = null;

  public get options(): TreeOptions {
    return this._options;
  }

  public set options(value: TreeOptions) {
    this._options = value;
    this._preserved = null;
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
      this._preserved = {
        expanded: this._controller.getExpandedIds(),
        selected: this._controller.getSelectedIds(),
      };
      this._controller.destroy();
      this._controller = null;
    }
  }

  public attributeChangedCallback(name: string): void {
    if (this.isConnected) {
      if (name === 'config') {
        this._preserved = null;
        this.mountController(false);
      } else {
        this.mountController(true);
      }
    }
  }

  private readSpecFromAttributes(): TreeOptions {
    const rawConfig = this.getAttribute('config');
    let parsed: UiTreeSpec = { nodes: [] };
    if (rawConfig) {
      const candidate = parseUiSpec<UiTreeSpec>(rawConfig);
      if (candidate && Array.isArray(candidate.nodes)) parsed = candidate;
    }
    const theme = this.getAttribute('theme');
    const dir = this.getAttribute('dir');
    const mode = this.getAttribute('selection-mode');
    const base = this._options.nodes.length > 0 ? this._options : parsed;

    return {
      ...base,
      theme: theme === 'light' || theme === 'dark' ? theme : base.theme,
      dir: dir === 'ltr' || dir === 'rtl' ? dir : base.dir,
      selectionMode: mode === 'single' || mode === 'multiple' ? mode : base.selectionMode,
      expandedIds: this._preserved?.expanded ?? base.expandedIds,
      selectedIds: this._preserved?.selected ?? base.selectedIds,
    };
  }

  private mountController(preserveExisting = false): void {
    if (this._controller) {
      if (preserveExisting) {
        this._preserved = {
          expanded: this._controller.getExpandedIds(),
          selected: this._controller.getSelectedIds(),
        };
      }
      this._controller.destroy();
      this._controller = null;
    }
    const spec = this.readSpecFromAttributes();
    this._preserved = null;
    this._controller = new Tree(this, {
      ...spec,
      onSelect: (detail) => {
        spec.onSelect?.(detail);
        this.dispatchEvent(new CustomEvent('pui-tree-select', { detail, bubbles: true }));
      },
      onToggle: (detail) => {
        spec.onToggle?.(detail);
        this.dispatchEvent(new CustomEvent('pui-tree-toggle', { detail, bubbles: true }));
      },
    });
  }
}

/**
 * Registers `<pallattu-tree>` once in browsers; safe no-op during SSR.
 */
export function registerTreeElement(tagName = 'pallattu-tree'): boolean {
  if (typeof customElements === 'undefined' || typeof HTMLElement === 'undefined') {
    return false;
  }
  if (!customElements.get(tagName)) {
    customElements.define(tagName, TreeElement);
  }
  return true;
}

/** @deprecated Use `Tree` instead. */
export { Tree as PallattuTree };
/** @deprecated Use `TreeElement` instead. */
export { TreeElement as PallattuTreeElement };
/** @deprecated Use `registerTreeElement` instead. */
export { registerTreeElement as registerPallattuTreeElement };
/** @deprecated Use `TreeOptions` instead. */
export type PallattuTreeOptions = TreeOptions;
/** @deprecated Use `TreeElementAttributes` instead. */
export type PallattuTreeElementAttributes = TreeElementAttributes;
