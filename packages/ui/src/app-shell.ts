import { escapeHtml, parseUiSpec, renderAttrs, safeHref, safeId } from './html.js';
import { renderUiIconSvg } from './icons.js';
import { injectUiStyles } from './tokens.js';
import type {
  UiAppShellSpec,
  UiDirection,
  UiNavItemSpec,
  UiTheme,
  UiValidationIssue,
  UiValidationResult,
} from './types.js';

export type {
  UiAppShellSpec,
  UiDirection,
  UiNavGroupSpec,
  UiNavItemSpec,
  UiTheme,
  UiValidationIssue,
  UiValidationResult,
} from './types.js';

export interface AppShellOptions extends UiAppShellSpec {
  onNavSelect?: (item: UiNavItemSpec, groupId: string) => void;
  onCollapseChange?: (collapsed: boolean) => void;
  onMobileDrawerChange?: (open: boolean) => void;
}

export interface AppShellElementAttributes {
  'brand-title'?: string;
  collapsed?: boolean | string;
  'active-nav-id'?: string;
  theme?: UiTheme;
  dir?: UiDirection;
  config?: string;
}

let shellCounter = 0;

const THEMES = new Set(['light', 'dark']);
const DIRS = new Set(['ltr', 'rtl']);

function isRecord(val: unknown): val is Record<string, unknown> {
  return Boolean(val) && typeof val === 'object' && !Array.isArray(val);
}

export function validateAppShellSpec(spec: UiAppShellSpec): UiValidationResult {
  const issues: UiValidationIssue[] = [];
  if (!isRecord(spec)) {
    issues.push({ path: 'appShell', code: 'INVALID_OBJECT', message: 'AppShell spec must be an object.' });
    return { valid: false, issues };
  }
  if (typeof spec.brandTitle !== 'string' || !spec.brandTitle.trim()) {
    issues.push({ path: 'appShell.brandTitle', code: 'REQUIRED_STRING', message: 'brandTitle is required.' });
  }
  if (spec.brandHref !== undefined && safeHref(spec.brandHref) === null) {
    issues.push({ path: 'appShell.brandHref', code: 'UNSAFE_URL', message: 'Unsafe URL in brandHref.' });
  }
  if (spec.theme !== undefined && !THEMES.has(String(spec.theme))) {
    issues.push({ path: 'appShell.theme', code: 'INVALID_ENUM', message: 'theme must be "light" or "dark".' });
  }
  if (spec.dir !== undefined && !DIRS.has(String(spec.dir))) {
    issues.push({ path: 'appShell.dir', code: 'INVALID_ENUM', message: 'dir must be "ltr" or "rtl".' });
  }
  if (!Array.isArray(spec.navGroups)) {
    issues.push({ path: 'appShell.navGroups', code: 'INVALID_ARRAY', message: 'navGroups must be an array.' });
    return { valid: false, issues };
  }
  spec.navGroups.forEach((group, gIdx) => {
    if (!isRecord(group)) {
      issues.push({ path: `appShell.navGroups[${gIdx}]`, code: 'INVALID_OBJECT', message: 'Nav group must be an object.' });
      return;
    }
    if (typeof group.id !== 'string' || !group.id.trim()) {
      issues.push({ path: `appShell.navGroups[${gIdx}].id`, code: 'REQUIRED_STRING', message: 'Group id is required.' });
    }
    if (typeof group.label !== 'string' || !group.label.trim()) {
      issues.push({ path: `appShell.navGroups[${gIdx}].label`, code: 'REQUIRED_STRING', message: 'Group label is required.' });
    }
    if (!Array.isArray(group.items)) {
      issues.push({ path: `appShell.navGroups[${gIdx}].items`, code: 'INVALID_ARRAY', message: 'Group items must be an array.' });
      return;
    }
    group.items.forEach((item, iIdx) => {
      if (!isRecord(item)) {
        issues.push({ path: `appShell.navGroups[${gIdx}].items[${iIdx}]`, code: 'INVALID_OBJECT', message: 'Nav item must be an object.' });
        return;
      }
      if (typeof item.id !== 'string' || !item.id.trim()) {
        issues.push({ path: `appShell.navGroups[${gIdx}].items[${iIdx}].id`, code: 'REQUIRED_STRING', message: 'Nav item id is required.' });
      }
      if (typeof item.label !== 'string' || !item.label.trim()) {
        issues.push({ path: `appShell.navGroups[${gIdx}].items[${iIdx}].label`, code: 'REQUIRED_STRING', message: 'Nav item label is required.' });
      }
      if (item.href !== undefined && safeHref(item.href) === null) {
        issues.push({ path: `appShell.navGroups[${gIdx}].items[${iIdx}].href`, code: 'UNSAFE_URL', message: 'Unsafe URL in nav item href.' });
      }
    });
  });
  return { valid: issues.length === 0, issues };
}

/**
 * Renders SSR-ready application shell chrome with skip link, header, collapsible sidebar, and main landmark.
 */
export function renderAppShellHtml(spec: UiAppShellSpec): string {
  const baseId = safeId(spec.id) ?? `pui-shell-${++shellCounter}`;
  const mainId = `${baseId}-main`;
  const sidebarId = `${baseId}-sidebar`;
  const collapsed = Boolean(spec.collapsed);
  const mobileOpen = Boolean(spec.mobileOpen);
  const minH = typeof spec.minHeight === 'number' && spec.minHeight >= 200 ? Math.round(spec.minHeight) : 420;
  const brandHref = safeHref(spec.brandHref);
  const brandHtml = brandHref
    ? `<a${renderAttrs({ class: 'pui-shell-brand', href: brandHref })}>${escapeHtml(spec.brandTitle)}</a>`
    : `<span class="pui-shell-brand">${escapeHtml(spec.brandTitle)}</span>`;

  const groupsHtml = (spec.navGroups ?? [])
    .map((group) => {
      const groupCollapsed = Boolean(group.collapsed);
      const listId = `${baseId}-grp-${safeId(group.id) ?? 'g'}`;
      const itemsHtml = (group.items ?? [])
        .map((item) => {
          const active = spec.activeNavId ? spec.activeNavId === item.id : Boolean(item.active);
          const href = !item.disabled ? safeHref(item.href) : null;
          const iconHtml = item.icon ? renderUiIconSvg(item.icon, 16) : '';
          const badgeHtml = item.badge ? `<span class="pui-seg-badge pui-shell-nav-badge">${escapeHtml(item.badge)}</span>` : '';
          const inner = `<span style="display:inline-flex;align-items:center;gap:8px;min-width:0;">${iconHtml}<span class="pui-shell-nav-text">${escapeHtml(item.label)}</span></span>${badgeHtml}`;
          if (href) {
            return `<li><a${renderAttrs({
              class: 'pui-shell-nav-link',
              href,
              'aria-current': active ? 'page' : undefined,
              'data-pui-nav-id': item.id,
              'data-pui-nav-group': group.id,
            })}>${inner}</a></li>`;
          }
          return `<li><button${renderAttrs({
            type: 'button',
            class: 'pui-shell-nav-link',
            disabled: item.disabled ? true : undefined,
            'aria-current': active ? 'page' : undefined,
            'data-pui-nav-id': item.id,
            'data-pui-nav-group': group.id,
          })}>${inner}</button></li>`;
        })
        .join('');

      const heading = group.collapsible !== false
        ? `<button${renderAttrs({
            type: 'button',
            class: 'pui-shell-group-btn',
            'aria-expanded': groupCollapsed ? 'false' : 'true',
            'aria-controls': listId,
            'data-pui-group-toggle': group.id,
          })}><span class="pui-shell-group-label">${escapeHtml(group.label)}</span>${renderUiIconSvg(groupCollapsed ? 'chevronRight' : 'chevronDown', 13)}</button>`
        : `<div class="pui-shell-group-btn"><span class="pui-shell-group-label">${escapeHtml(group.label)}</span></div>`;

      return `<section>${heading}<ul class="pui-shell-nav-list" id="${listId}"${groupCollapsed ? ' hidden' : ''}>${itemsHtml}</ul></section>`;
    })
    .join('');

  const mainContent = spec.mainHtml ?? (spec.mainText ? `<p>${escapeHtml(spec.mainText)}</p>` : '');
  const shellCls = [
    'pui-surface',
    'pui-shell',
    collapsed ? 'pui-shell--collapsed' : '',
    mobileOpen ? 'pui-shell--mobile-open' : '',
  ]
    .filter(Boolean)
    .join(' ');

  return (
    `<div${renderAttrs({
      id: safeId(spec.id),
      class: shellCls,
      'data-theme': spec.theme,
      dir: spec.dir,
      style: `--pui-shell-min-h:${minH}px;`,
      'data-pui-shell': 'true',
    })}>` +
    `<a class="pui-shell-skip" href="#${mainId}">${escapeHtml(spec.skipToContentLabel ?? 'Skip to main content')}</a>` +
    `<header class="pui-shell-header">` +
    `<div class="pui-shell-brand-row">` +
    `<button type="button" class="pui-btn pui-btn--ghost pui-shell-mobile-btn" aria-label="Open navigation" aria-expanded="${mobileOpen ? 'true' : 'false'}" aria-controls="${sidebarId}" data-pui-mobile-toggle="true">${renderUiIconSvg('menu', 16)}</button>` +
    `<button type="button" class="pui-btn pui-btn--ghost pui-shell-desktop-btn" aria-label="${collapsed ? 'Expand sidebar' : 'Collapse sidebar'}" aria-expanded="${collapsed ? 'false' : 'true'}" aria-controls="${sidebarId}" data-pui-collapse-toggle="true">${renderUiIconSvg('panelLeft', 16)}</button>` +
    `${brandHtml}${spec.headerSubtitle ? `<span class="pui-shell-subtitle">${escapeHtml(spec.headerSubtitle)}</span>` : ''}` +
    `</div></header>` +
    `<div class="pui-shell-body">` +
    `${mobileOpen ? '<div class="pui-shell-backdrop" data-pui-shell-backdrop="true"></div>' : ''}` +
    `<aside${renderAttrs({
      id: sidebarId,
      class: 'pui-shell-sidebar',
      role: mobileOpen ? 'dialog' : undefined,
      'aria-modal': mobileOpen ? 'true' : undefined,
      'aria-label': spec.navAriaLabel ?? 'Navigation',
    })}><nav aria-label="${escapeHtml(spec.navAriaLabel ?? 'Primary navigation')}">${groupsHtml}</nav></aside>` +
    `<main id="${mainId}" class="pui-shell-main" tabindex="-1">${mainContent}</main>` +
    `</div></div>`
  );
}

export class AppShell {
  private container: HTMLElement;
  private options: AppShellOptions;

  constructor(container: HTMLElement, options: AppShellOptions) {
    this.container = container;
    this.options = {
      ...options,
      navGroups: (options.navGroups ?? []).map((g) => ({
        ...g,
        items: (g.items ?? []).map((i) => ({ ...i })),
      })),
    };
    this.onClickBound = this.onClick.bind(this);
    this.onKeyDownBound = this.onKeyDown.bind(this);
    this.container.addEventListener('click', this.onClickBound);
    this.container.addEventListener('keydown', this.onKeyDownBound);
    this.render();
  }

  private onClickBound: (ev: MouseEvent) => void;
  private onKeyDownBound: (ev: KeyboardEvent) => void;

  private render(restoreSelector?: string): void {
    if (typeof document !== 'undefined') injectUiStyles(this.container.getRootNode() as Document | ShadowRoot);
    this.container.innerHTML = renderAppShellHtml(this.options);
    const mainEl = this.container.querySelector<HTMLElement>('main.pui-shell-main') as (HTMLElement & { inert?: boolean }) | null;
    if (mainEl && 'inert' in mainEl) {
      mainEl.inert = Boolean(this.options.mobileOpen);
    }
    if (restoreSelector) {
      this.container.querySelector<HTMLElement>(restoreSelector)?.focus();
    }
  }

  isCollapsed(): boolean {
    return Boolean(this.options.collapsed);
  }

  setCollapsed(collapsed: boolean): void {
    this.options.collapsed = Boolean(collapsed);
    this.render('[data-pui-collapse-toggle]');
    this.options.onCollapseChange?.(this.options.collapsed);
  }

  openMobileDrawer(): void {
    this.options.mobileOpen = true;
    this.render('.pui-shell-sidebar [data-pui-nav-id]');
    this.options.onMobileDrawerChange?.(true);
  }

  closeMobileDrawer(): void {
    if (!this.options.mobileOpen) return;
    this.options.mobileOpen = false;
    this.render('[data-pui-mobile-toggle]');
    this.options.onMobileDrawerChange?.(false);
  }

  setActiveNav(navId: string): void {
    this.options.activeNavId = navId;
    this.render();
  }

  private onClick(ev: MouseEvent): void {
    const target = ev.target as HTMLElement | null;
    if (target?.closest('[data-pui-shell-backdrop]')) {
      this.closeMobileDrawer();
      return;
    }
    if (target?.closest('[data-pui-mobile-toggle]')) {
      if (this.options.mobileOpen) this.closeMobileDrawer();
      else this.openMobileDrawer();
      return;
    }
    if (target?.closest('[data-pui-collapse-toggle]')) {
      this.setCollapsed(!this.options.collapsed);
      return;
    }
    const grpBtn = target?.closest<HTMLElement>('[data-pui-group-toggle]');
    if (grpBtn) {
      const grpId = grpBtn.getAttribute('data-pui-group-toggle') ?? '';
      const grp = this.options.navGroups.find((g) => g.id === grpId);
      if (grp) {
        grp.collapsed = !grp.collapsed;
        this.render(`[data-pui-group-toggle="${grpId}"]`);
      }
      return;
    }
    const navEl = target?.closest<HTMLElement>('[data-pui-nav-id]');
    if (navEl) {
      const navId = navEl.getAttribute('data-pui-nav-id') ?? '';
      const grpId = navEl.getAttribute('data-pui-nav-group') ?? '';
      const group = this.options.navGroups.find((g) => g.id === grpId);
      const item = group?.items.find((i) => i.id === navId);
      if (item && !item.disabled) {
        if (navEl.tagName === 'A' && this.options.onNavSelect) ev.preventDefault();
        this.options.activeNavId = navId;
        this.options.mobileOpen = false;
        this.render();
        this.options.onNavSelect?.(item, grpId);
      }
    }
  }

  private onKeyDown(ev: KeyboardEvent): void {
    if (ev.key === 'Escape' && this.options.mobileOpen) {
      ev.preventDefault();
      this.closeMobileDrawer();
    }
  }

  update(nextOptions: Partial<AppShellOptions>): void {
    this.options = {
      ...this.options,
      ...nextOptions,
      navGroups: nextOptions.navGroups
        ? nextOptions.navGroups.map((g) => ({ ...g, items: g.items.map((i) => ({ ...i })) }))
        : this.options.navGroups,
    };
    this.render();
  }

  destroy(): void {
    this.container.removeEventListener('click', this.onClickBound);
    this.container.removeEventListener('keydown', this.onKeyDownBound);
    this.container.innerHTML = '';
  }
}

export class AppShellElement extends (typeof HTMLElement !== 'undefined' ? HTMLElement : class {} as typeof HTMLElement) {
  static get observedAttributes(): string[] {
    return ['brand-title', 'collapsed', 'active-nav-id', 'theme', 'dir', 'config'];
  }
  private _ctrl: AppShell | null = null;
  private _opts: AppShellOptions | null = null;
  set options(next: AppShellOptions) {
    this._opts = next;
    if (this._ctrl) this._ctrl.update(next);
    else if (this.isConnected) this.mount();
  }
  get options(): AppShellOptions | null {
    return this._opts;
  }
  connectedCallback(): void {
    this.mount();
  }
  disconnectedCallback(): void {
    if (this._ctrl) {
      this._opts = { ...(this._opts ?? { brandTitle: 'App', navGroups: [] }), collapsed: this._ctrl.isCollapsed() };
    }
    this._ctrl?.destroy();
    this._ctrl = null;
  }
  attributeChangedCallback(): void {
    if (this.isConnected) this.mount();
  }
  private mount(): void {
    const rawCfg = this.getAttribute('config');
    const cfg = rawCfg ? parseUiSpec<Partial<UiAppShellSpec>>(rawCfg) : null;
    const opts: AppShellOptions = {
      ...(cfg ?? {}),
      ...(this._opts ?? {}),
      brandTitle: this._opts?.brandTitle ?? cfg?.brandTitle ?? this.getAttribute('brand-title') ?? 'Workspace',
      navGroups: this._opts?.navGroups ?? cfg?.navGroups ?? [],
      ...(this.hasAttribute('collapsed') ? { collapsed: this.getAttribute('collapsed') !== 'false' } : {}),
      ...(this.getAttribute('active-nav-id') ? { activeNavId: this.getAttribute('active-nav-id')! } : {}),
    };
    if (this._ctrl) this._ctrl.update(opts);
    else this._ctrl = new AppShell(this, opts);
  }
}

export function registerAppShellElement(tagName = 'pallattu-app-shell'): void {
  if (typeof customElements === 'undefined' || customElements.get(tagName)) return;
  customElements.define(tagName, AppShellElement);
}

/** @deprecated Use `AppShell` instead. */
export { AppShell as PallattuAppShell };
/** @deprecated Use `AppShellElement` instead. */
export { AppShellElement as PallattuAppShellElement };
/** @deprecated Use `registerAppShellElement` instead. */
export { registerAppShellElement as registerPallattuAppShellElement };
/** @deprecated Use `AppShellOptions` instead. */
export type PallattuAppShellOptions = AppShellOptions;
/** @deprecated Use `AppShellElementAttributes` instead. */
export type PallattuAppShellElementAttributes = AppShellElementAttributes;
