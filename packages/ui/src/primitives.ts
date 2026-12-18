import { escapeHtml, parseUiSpec, renderAttrs, safeHref, safeId } from './html.js';
import { renderUiIconSvg } from './icons.js';
import { injectUiStyles } from './tokens.js';
import type {
  UiActionSpec,
  UiAvatarGroupSpec,
  UiAvatarSize,
  UiAvatarSpec,
  UiAvatarStatus,
  UiBadgeSpec,
  UiBannerSpec,
  UiCalloutSpec,
  UiCardGridSpec,
  UiCardSpec,
  UiCodeSnippetSpec,
  UiDescriptionListSpec,
  UiDirection,
  UiDividerSpec,
  UiEmptyStateIconName,
  UiEmptyStateSpec,
  UiIconName,
  UiKbdSpec,
  UiProgressSpec,
  UiSkeletonSpec,
  UiSkeletonVariant,
  UiStatStripSpec,
  UiSwitchSpec,
  UiTheme,
  UiTone,
} from './types.js';

export type {
  UiActionSpec,
  UiAvatarGroupSpec,
  UiAvatarSize,
  UiAvatarSpec,
  UiAvatarStatus,
  UiBadgeIconName,
  UiBadgeSpec,
  UiBannerSpec,
  UiCalloutSpec,
  UiCardGridSpec,
  UiCardMetaItem,
  UiCardSpec,
  UiCodeSnippetSpec,
  UiDescriptionListItemSpec,
  UiDescriptionListSpec,
  UiDirection,
  UiDividerSpec,
  UiEmptyStateIconName,
  UiEmptyStateSpec,
  UiIconName,
  UiKbdSpec,
  UiProgressSpec,
  UiSkeletonSpec,
  UiSkeletonVariant,
  UiStatItemSpec,
  UiStatStripSpec,
  UiSwitchSpec,
  UiTheme,
  UiTone,
  UiValidationIssue,
  UiValidationResult,
} from './types.js';

export {
  validateActionSpec,
  validateAvatarGroupSpec,
  validateAvatarSpec,
  validateBadgeSpec,
  validateBannerSpec,
  validateCalloutSpec,
  validateCardGridSpec,
  validateCardSpec,
  validateCodeSnippetSpec,
  validateDescriptionListSpec,
  validateDividerSpec,
  validateEmptyStateSpec,
  validateKbdSpec,
  validateProgressSpec,
  validateSkeletonSpec,
  validateStatStripSpec,
  validateSwitchSpec,
} from './validate.js';

const VALID_TONES = new Set<UiTone>(['neutral', 'accent', 'info', 'success', 'warning', 'danger']);

function resolveTone(tone?: UiTone): UiTone {
  return tone && VALID_TONES.has(tone) ? tone : 'neutral';
}

function surfaceWrapperAttrs(spec: { id?: string; theme?: string; dir?: string; ariaLabel?: string }): Record<string, string | undefined> {
  return {
    id: safeId(spec.id),
    'data-theme': spec.theme === 'dark' || spec.theme === 'light' ? spec.theme : undefined,
    dir: spec.dir === 'rtl' || spec.dir === 'ltr' ? spec.dir : undefined,
    'aria-label': spec.ariaLabel,
  };
}

/**
 * Renders a progressive-enhancement action control as a link, inline form submit button, or button.
 */
export function renderActionHtml(action: UiActionSpec): string {
  const variant = action.variant && ['primary', 'secondary', 'ghost', 'danger'].includes(action.variant)
    ? action.variant
    : 'secondary';
  const cls = `pui-btn pui-btn--${variant}`;
  const label = escapeHtml(action.label);
  const href = safeHref(action.href);
  const formAction = safeHref(action.formAction);

  if (href && !action.disabled) {
    return `<a${renderAttrs({
      id: safeId(action.id),
      class: cls,
      href,
      'aria-label': action.ariaLabel,
      'data-pui-action': action.dataAction,
    })}>${label}</a>`;
  }

  if (formAction && !action.disabled) {
    const method = action.formMethod === 'get' ? 'get' : 'post';
    return (
      `<form${renderAttrs({ class: 'pui-inline-form', method, action: formAction })}>` +
      `<button${renderAttrs({
        id: safeId(action.id),
        type: 'submit',
        class: cls,
        'aria-label': action.ariaLabel,
        'data-pui-action': action.dataAction,
      })}>${label}</button></form>`
    );
  }

  return `<button${renderAttrs({
    id: safeId(action.id),
    type: 'button',
    class: cls,
    disabled: action.disabled ? true : undefined,
    'aria-disabled': action.disabled ? 'true' : undefined,
    'aria-label': action.ariaLabel,
    'data-pui-action': action.dataAction,
  })}>${label}</button>`;
}

/**
 * Renders an accessible semantic status or category badge.
 */
export function renderBadgeHtml(spec: UiBadgeSpec): string {
  const tone = resolveTone(spec.tone);
  const variant = spec.variant && ['subtle', 'solid', 'outline'].includes(spec.variant)
    ? spec.variant
    : 'subtle';
  const sizeClass = spec.size === 'sm' ? ' pui-badge--sm' : '';
  const cls = `pui-badge pui-badge--${variant} pui-tone-${tone}${sizeClass}`;
  const dot = spec.dot ? '<span class="pui-badge-dot" aria-hidden="true"></span>' : '';
  const icon = spec.icon ? renderUiIconSvg(spec.icon, spec.size === 'sm' ? 12 : 13) : '';
  return `<span${renderAttrs({
    id: safeId(spec.id),
    class: cls,
    'aria-label': spec.ariaLabel,
  })}>${dot}${icon}<span>${escapeHtml(spec.label)}</span></span>`;
}

function calloutIconForTone(tone: UiTone): UiIconName {
  if (tone === 'success') return 'check';
  if (tone === 'warning') return 'warning';
  if (tone === 'danger') return 'error';
  return 'info';
}

function calloutRoleFor(spec: UiCalloutSpec, tone: UiTone): string | undefined {
  if (spec.role === 'alert' || spec.role === 'status' || spec.role === 'note') {
    return spec.role;
  }
  if (tone === 'danger') return 'alert';
  if (tone === 'warning' || tone === 'success' || tone === 'info') return 'status';
  return 'note';
}

/**
 * Renders an accessible callout banner with tone icon, optional heading, body, and optional action.
 */
export function renderCalloutHtml(spec: UiCalloutSpec): string {
  const tone = resolveTone(spec.tone);
  const role = calloutRoleFor(spec, tone);
  const icon = renderUiIconSvg(calloutIconForTone(tone), 16, 'pui-callout-icon');
  const titleHtml = spec.title ? `<p class="pui-callout-title">${escapeHtml(spec.title)}</p>` : '';
  const actionHtml = spec.action
    ? `<div class="pui-callout-action">${renderActionHtml(spec.action)}</div>`
    : '';
  return (
    `<div${renderAttrs({
      ...surfaceWrapperAttrs(spec),
      class: `pui-surface pui-callout pui-tone-${tone}`,
      role,
    })}>` +
    `<div class="pui-callout-main">${icon}<div class="pui-callout-content">${titleHtml}` +
    `<p class="pui-callout-body">${escapeHtml(spec.body)}</p></div></div>` +
    `${actionHtml}</div>`
  );
}

function trendIconFor(dir?: 'up' | 'down' | 'flat'): { icon: UiIconName; srLabel: string } {
  if (dir === 'up') return { icon: 'trendUp', srLabel: 'Up' };
  if (dir === 'down') return { icon: 'trendDown', srLabel: 'Down' };
  return { icon: 'trendFlat', srLabel: 'Unchanged' };
}

/**
 * Renders a responsive strip of KPI / summary metric cards.
 */
export function renderStatStripHtml(spec: UiStatStripSpec): string {
  const cols = typeof spec.columns === 'number' && Number.isInteger(spec.columns) && spec.columns > 0
    ? String(spec.columns)
    : undefined;
  const style = cols ? `--pui-cols: ${cols};` : undefined;

  const cards = (spec.items ?? []).map((item) => {
    const tone = resolveTone(item.tone);
    const href = safeHref(item.href);
    const tag = href ? 'a' : 'article';
    const cls = href ? 'pui-stat-card pui-stat-card--link' : 'pui-stat-card';
    let deltaHtml = '';
    if (item.delta) {
      const trend = trendIconFor(item.deltaDirection);
      deltaHtml =
        `<span class="pui-stat-delta pui-tone-${tone}">` +
        `${renderUiIconSvg(trend.icon, 13)}` +
        `<span class="pui-sr-only">${trend.srLabel}: </span>` +
        `<span>${escapeHtml(item.delta)}</span></span>`;
    }
    const captionHtml = item.caption ? `<span class="pui-stat-caption">${escapeHtml(item.caption)}</span>` : '';
    return (
      `<${tag}${renderAttrs({
        id: safeId(item.id),
        class: cls,
        href: href ?? undefined,
      })}>` +
      `<span class="pui-stat-label">${escapeHtml(item.label)}</span>` +
      `<div class="pui-stat-value-row"><span class="pui-stat-value">${escapeHtml(item.value)}</span>${deltaHtml}</div>` +
      `${captionHtml}</${tag}>`
    );
  }).join('');

  return `<section${renderAttrs({
    ...surfaceWrapperAttrs(spec),
    class: 'pui-surface pui-stat-strip',
    style,
  })}>${cards}</section>`;
}

/**
 * Renders a centered empty-state placeholder with optional icon, description, and actions.
 */
export function renderEmptyStateHtml(spec: UiEmptyStateSpec): string {
  const icon = spec.icon
    ? `<div class="pui-empty-icon">${renderUiIconSvg(spec.icon, 20)}</div>`
    : '';
  const desc = spec.description
    ? `<p class="pui-empty-desc">${escapeHtml(spec.description)}</p>`
    : '';
  const actions: string[] = [];
  if (spec.primaryAction) {
    actions.push(renderActionHtml({ variant: 'primary', ...spec.primaryAction }));
  }
  if (spec.secondaryAction) {
    actions.push(renderActionHtml({ variant: 'secondary', ...spec.secondaryAction }));
  }
  const actionsHtml = actions.length ? `<div class="pui-empty-actions">${actions.join('')}</div>` : '';

  return (
    `<section${renderAttrs({
      ...surfaceWrapperAttrs(spec),
      class: 'pui-surface pui-empty-state',
    })}>${icon}<h3 class="pui-empty-title">${escapeHtml(spec.title)}</h3>${desc}${actionsHtml}</section>`
  );
}

/**
 * Renders a structured content card with optional link, badge, metadata pairs, and actions.
 */
export function renderCardHtml(spec: UiCardSpec): string {
  const tone = resolveTone(spec.tone);
  const href = safeHref(spec.href);
  const titleInner = href
    ? `<a${renderAttrs({ class: 'pui-card-link', href })}>${escapeHtml(spec.title)}</a>`
    : escapeHtml(spec.title);
  const subtitleHtml = spec.subtitle
    ? `<p class="pui-card-subtitle">${escapeHtml(spec.subtitle)}</p>`
    : '';
  const badgeHtml = spec.badge ? renderBadgeHtml(spec.badge) : '';
  const bodyHtml = spec.body ? `<p class="pui-card-body">${escapeHtml(spec.body)}</p>` : '';

  const metaHtml = spec.meta && spec.meta.length
    ? `<dl class="pui-card-meta">${spec.meta.map((item) => {
        const metaTone = resolveTone(item.tone);
        return (
          `<div class="pui-card-meta-item pui-tone-${metaTone}">` +
          `<dt class="pui-card-meta-label">${escapeHtml(item.label)}</dt>` +
          `<dd class="pui-card-meta-value">${escapeHtml(item.value)}</dd></div>`
        );
      }).join('')}</dl>`
    : '';

  const actionsHtml = spec.actions && spec.actions.length
    ? `<div class="pui-card-actions">${spec.actions.map((act) => renderActionHtml(act)).join('')}</div>`
    : '';

  return (
    `<article${renderAttrs({
      id: safeId(spec.id),
      class: `pui-card pui-tone-${tone}`,
    })}>` +
    `<header class="pui-card-header"><div class="pui-card-title-group">` +
    `<h3 class="pui-card-title">${titleInner}</h3>${subtitleHtml}</div>${badgeHtml}</header>` +
    `${bodyHtml}${metaHtml}${actionsHtml}</article>`
  );
}

/**
 * Renders a responsive grid of cards, falling back to an empty state when cards are empty.
 */
export function renderCardGridHtml(spec: UiCardGridSpec): string {
  const cards = Array.isArray(spec.cards) ? spec.cards : [];
  if (cards.length === 0 && spec.emptyState) {
    return renderEmptyStateHtml({
      theme: spec.theme,
      dir: spec.dir,
      ...spec.emptyState,
      id: spec.emptyState.id ?? spec.id,
    });
  }

  const styleParts: string[] = [];
  if (typeof spec.columns === 'number' && Number.isInteger(spec.columns) && spec.columns > 0) {
    styleParts.push(`--pui-cols: ${spec.columns}`);
  }
  if (typeof spec.minColumnWidth === 'number' && Number.isFinite(spec.minColumnWidth) && spec.minColumnWidth >= 120) {
    styleParts.push(`--pui-min-col: ${Math.round(spec.minColumnWidth)}px`);
  }

  const cardsHtml = cards.map((card) => renderCardHtml(card)).join('');
  return (
    `<div${renderAttrs({
      ...surfaceWrapperAttrs(spec),
      class: 'pui-surface pui-card-grid',
      style: styleParts.length ? `${styleParts.join('; ')};` : undefined,
    })}>${cardsHtml}</div>`
  );
}

/**
 * Renders SSR-ready loading skeletons with reduced-motion support.
 */
export function renderSkeletonHtml(spec: UiSkeletonSpec): string {
  const variant = spec.variant ?? 'text';
  const lines = typeof spec.lines === 'number' && spec.lines > 0 ? Math.min(12, Math.floor(spec.lines)) : 3;
  const rows = typeof spec.rows === 'number' && spec.rows > 0 ? Math.min(12, Math.floor(spec.rows)) : 3;
  const columns = typeof spec.columns === 'number' && spec.columns > 0 ? Math.min(8, Math.floor(spec.columns)) : 4;
  const label = spec.ariaLabel ?? 'Loading content';

  let inner = '';
  if (variant === 'card') {
    const lineHtml = Array.from({ length: lines }, (_, i) =>
      `<div class="pui-skeleton-line${i === lines - 1 ? ' pui-skeleton-line--short' : ''}"></div>`
    ).join('');
    inner = `<div class="pui-skeleton-card"><div class="pui-skeleton-line pui-skeleton-line--title"></div>${lineHtml}</div>`;
  } else if (variant === 'chart') {
    const heights = [45, 78, 56, 92, 68, 84];
    inner = `<div class="pui-skeleton-chart">${heights.map((h) => `<div class="pui-skeleton-bar" style="height:${h}%;"></div>`).join('')}</div>`;
  } else if (variant === 'table-row') {
    const rowHtml = Array.from({ length: rows }, () =>
      `<div class="pui-skeleton-row">${Array.from({ length: columns }, () => '<div class="pui-skeleton-line"></div>').join('')}</div>`
    ).join('');
    inner = `<div class="pui-skeleton-table" style="--pui-skel-cols:${columns};">${rowHtml}</div>`;
  } else {
    inner = Array.from({ length: lines }, (_, i) =>
      `<div class="pui-skeleton-line${i === lines - 1 && lines > 1 ? ' pui-skeleton-line--short' : ''}"></div>`
    ).join('');
  }

  return `<div${renderAttrs({
    ...surfaceWrapperAttrs(spec),
    class: 'pui-surface pui-skeleton',
    role: 'status',
    'aria-busy': 'true',
    'aria-label': label,
  })}>${inner}</div>`;
}

/**
 * Renders determinate or indeterminate progress indicators (linear bar or circular SVG ring).
 */
export function renderProgressHtml(spec: UiProgressSpec): string {
  const tone = resolveTone(spec.tone);
  const max = typeof spec.max === 'number' && Number.isFinite(spec.max) && spec.max > 0 ? spec.max : 100;
  const indeterminate = Boolean(spec.indeterminate) || typeof spec.value !== 'number' || !Number.isFinite(spec.value);
  const clampedVal = indeterminate ? 0 : Math.max(0, Math.min(max, spec.value!));
  const pct = indeterminate ? 0 : Math.round((clampedVal / max) * 100);
  const showValue = spec.showValue !== false && !indeterminate;
  const labelText = spec.label ?? spec.ariaLabel ?? 'Progress';

  if (spec.variant === 'circular') {
    const r = 16;
    const circ = 2 * Math.PI * r;
    const dashOffset = indeterminate ? circ * 0.72 : circ * (1 - pct / 100);
    return (
      `<div${renderAttrs({
        ...surfaceWrapperAttrs(spec),
        class: `pui-surface pui-progress pui-progress--circular pui-tone-${tone}`,
        role: 'progressbar',
        'aria-label': spec.ariaLabel ?? labelText,
        'aria-valuemin': '0',
        'aria-valuemax': String(max),
        'aria-valuenow': indeterminate ? undefined : String(clampedVal),
      })}>` +
      `<svg class="pui-progress-ring" width="40" height="40" viewBox="0 0 40 40" aria-hidden="true">` +
      `<circle class="pui-progress-ring-bg" cx="20" cy="20" r="${r}" fill="none" stroke-width="4"/>` +
      `<circle class="pui-progress-ring-fg" cx="20" cy="20" r="${r}" fill="none" stroke-width="4" stroke-dasharray="${circ.toFixed(2)}" stroke-dashoffset="${dashOffset.toFixed(2)}" stroke-linecap="round"/>` +
      `</svg>` +
      `<div class="pui-progress-header">${spec.label ? `<span class="pui-progress-label">${escapeHtml(spec.label)}</span>` : ''}` +
      `${showValue ? `<span class="pui-progress-val">${pct}%</span>` : ''}</div></div>`
    );
  }

  return (
    `<div${renderAttrs({
      ...surfaceWrapperAttrs(spec),
      class: `pui-surface pui-progress pui-tone-${tone}`,
    })}>` +
    (spec.label || showValue
      ? `<div class="pui-progress-header"><span class="pui-progress-label">${escapeHtml(spec.label ?? '')}</span>` +
        `${showValue ? `<span class="pui-progress-val">${pct}%</span>` : ''}</div>`
      : '') +
    `<div${renderAttrs({
      class: 'pui-progress-track',
      role: 'progressbar',
      'aria-label': spec.ariaLabel ?? labelText,
      'aria-valuemin': '0',
      'aria-valuemax': String(max),
      'aria-valuenow': indeterminate ? undefined : String(clampedVal),
    })}><div class="pui-progress-fill${indeterminate ? ' pui-progress-fill--indeterminate' : ''}"${indeterminate ? '' : ` style="width:${pct}%;"`}></div></div></div>`
  );
}

function initialsForName(name: string): string {
  const parts = String(name ?? '').trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return '?';
  if (parts.length === 1) return parts[0]!.slice(0, 2).toUpperCase();
  return `${parts[0]!.charAt(0)}${parts[parts.length - 1]!.charAt(0)}`.toUpperCase();
}

/**
 * Renders an accessible avatar with image fallback to initials and optional status indicator.
 */
export function renderAvatarHtml(spec: UiAvatarSpec): string {
  const tone = resolveTone(spec.tone);
  const size = spec.size === 'sm' || spec.size === 'lg' ? spec.size : 'md';
  const safeSrc = safeHref(spec.src);
  const altText = spec.alt ?? spec.name;
  const body = safeSrc
    ? `<img${renderAttrs({ class: 'pui-avatar-img', src: safeSrc, alt: altText })}/>`
    : `<span aria-hidden="true">${escapeHtml(initialsForName(spec.name))}</span>`;
  const statusDot = spec.status
    ? `<span class="pui-avatar-status pui-avatar-status--${spec.status}" title="${escapeHtml(spec.status)}" aria-hidden="true"></span>`
    : '';
  return `<span${renderAttrs({
    ...surfaceWrapperAttrs(spec),
    class: `pui-avatar pui-avatar--${size} pui-tone-${tone}`,
    role: safeSrc ? undefined : 'img',
    'aria-label': safeSrc ? undefined : `${spec.name}${spec.status ? ` (${spec.status})` : ''}`,
  })}>${body}${statusDot}</span>`;
}

/**
 * Renders an overlapping group of avatars with an overflow `+N` badge.
 */
export function renderAvatarGroupHtml(spec: UiAvatarGroupSpec): string {
  const items = Array.isArray(spec.avatars) ? spec.avatars : [];
  const max = typeof spec.max === 'number' && spec.max > 0 ? Math.floor(spec.max) : 4;
  const visible = items.slice(0, max);
  const overflow = Math.max(0, items.length - visible.length);
  const size = spec.size === 'sm' || spec.size === 'lg' ? spec.size : 'md';
  const overflowHtml = overflow > 0
    ? `<span class="pui-avatar-overflow" aria-label="${overflow} more members">+${overflow}</span>`
    : '';
  return `<div${renderAttrs({
    ...surfaceWrapperAttrs(spec),
    class: 'pui-surface pui-avatar-group',
    role: 'group',
    'aria-label': spec.ariaLabel ?? 'Team members',
  })}>${visible.map((av) => renderAvatarHtml({ size, ...av })).join('')}${overflowHtml}</div>`;
}

/**
 * Renders a semantic description list (`<dl>`) for key/value metadata pairs.
 */
export function renderDescriptionListHtml(spec: UiDescriptionListSpec): string {
  const cols = spec.columns === 1 || spec.columns === 3 ? spec.columns : 2;
  const cls = [
    'pui-surface',
    'pui-dl',
    spec.striped ? 'pui-dl--striped' : '',
    spec.compact ? 'pui-dl--compact' : '',
  ]
    .filter(Boolean)
    .join(' ');
  const rowsHtml = (spec.items ?? [])
    .map((item) => {
      const tone = resolveTone(item.tone);
      return (
        `<div class="pui-dl-item pui-tone-${tone}">` +
        `<dt class="pui-dl-term">${escapeHtml(item.term)}</dt>` +
        `<dd class="pui-dl-desc${item.mono ? ' pui-dl-desc--mono' : ''}">${escapeHtml(item.description)}</dd>` +
        `</div>`
      );
    })
    .join('');

  return `<dl${renderAttrs({
    ...surfaceWrapperAttrs(spec),
    class: cls,
    style: `--pui-dl-cols: ${cols};`,
  })}>${rowsHtml}</dl>`;
}

let primitiveSwitchCounter = 0;

/**
 * Renders an SSR-safe accessible switch backed by `<input type="checkbox" switch>`.
 */
export function renderSwitchHtml(spec: UiSwitchSpec): string {
  const inputId = safeId(spec.id) ?? `pui-switch-${++primitiveSwitchCounter}`;
  const descId = spec.description ? `${inputId}-desc` : undefined;
  return (
    `<label${renderAttrs({
      class: `pui-surface pui-switch${spec.disabled ? ' pui-switch--disabled' : ''}`,
      'data-theme': spec.theme,
      dir: spec.dir,
      for: inputId,
      'data-pui-switch': 'true',
    })}>` +
    `<span class="pui-switch-copy"><span class="pui-switch-label">${escapeHtml(spec.label)}</span>` +
    `${spec.description ? `<span class="pui-switch-desc" id="${descId}">${escapeHtml(spec.description)}</span>` : ''}</span>` +
    `<input${renderAttrs({
      id: inputId,
      name: spec.name,
      value: spec.value,
      type: 'checkbox',
      role: 'switch',
      switch: true,
      class: 'pui-switch-input',
      checked: spec.checked ? true : undefined,
      disabled: spec.disabled ? true : undefined,
      'aria-describedby': descId,
    })}/></label>`
  );
}

export interface UiSwitchChangeEvent {
  checked: boolean;
}

export interface PallattuSwitchOptions extends UiSwitchSpec {
  onChange?: (event: UiSwitchChangeEvent) => void;
}

export interface PallattuSwitchHandle {
  isChecked: () => boolean;
  setChecked: (checked: boolean) => void;
  toggle: () => boolean;
  destroy: () => void;
}

export function enhanceSwitch(
  root: HTMLElement,
  options?: { onChange?: (event: UiSwitchChangeEvent) => void }
): PallattuSwitchHandle {
  const input = root.matches('input[type="checkbox"]')
    ? (root as HTMLInputElement)
    : root.querySelector<HTMLInputElement>('input[type="checkbox"]');
  const handleChange = (): void => {
    if (!input) return;
    options?.onChange?.({ checked: input.checked });
  };
  input?.addEventListener('change', handleChange);
  return {
    isChecked: () => Boolean(input?.checked),
    setChecked(checked: boolean) {
      if (!input || input.disabled) return;
      input.checked = Boolean(checked);
      options?.onChange?.({ checked: input.checked });
    },
    toggle() {
      if (!input || input.disabled) return Boolean(input?.checked);
      input.checked = !input.checked;
      options?.onChange?.({ checked: input.checked });
      return input.checked;
    },
    destroy() {
      input?.removeEventListener('change', handleChange);
    },
  };
}

export class PallattuSwitch {
  private container: HTMLElement;
  private options: PallattuSwitchOptions;
  private handle: PallattuSwitchHandle | null = null;

  constructor(container: HTMLElement, options: PallattuSwitchOptions) {
    this.container = container;
    this.options = { ...options };
    this.render();
  }

  private render(): void {
    this.handle?.destroy();
    if (typeof document !== 'undefined') injectUiStyles(this.container.getRootNode() as Document | ShadowRoot);
    this.container.innerHTML = renderSwitchHtml(this.options);
    this.handle = enhanceSwitch(this.container, { onChange: this.options.onChange });
  }

  isChecked(): boolean {
    return this.handle?.isChecked() ?? Boolean(this.options.checked);
  }

  setChecked(checked: boolean): void {
    this.options.checked = Boolean(checked);
    this.handle?.setChecked(this.options.checked);
  }

  toggle(): boolean {
    const next = this.handle?.toggle() ?? !this.options.checked;
    this.options.checked = next;
    return next;
  }

  update(nextOptions: Partial<PallattuSwitchOptions>): void {
    this.options = { ...this.options, ...nextOptions };
    this.render();
  }

  destroy(): void {
    this.handle?.destroy();
    this.handle = null;
    this.container.innerHTML = '';
  }
}

export class PallattuSwitchElement extends (typeof HTMLElement !== 'undefined' ? HTMLElement : class {} as typeof HTMLElement) {
  static get observedAttributes(): string[] {
    return ['label', 'description', 'checked', 'disabled', 'theme', 'dir', 'config'];
  }
  private _ctrl: PallattuSwitch | null = null;
  private _opts: PallattuSwitchOptions | null = null;
  set options(next: PallattuSwitchOptions) {
    this._opts = next;
    if (this._ctrl) this._ctrl.update(next);
    else if (this.isConnected) this.mount();
  }
  get options(): PallattuSwitchOptions | null {
    return this._opts;
  }
  connectedCallback(): void {
    this.mount();
  }
  disconnectedCallback(): void {
    if (this._ctrl) this._opts = { ...(this._opts ?? { label: 'Switch' }), checked: this._ctrl.isChecked() };
    this._ctrl?.destroy();
    this._ctrl = null;
  }
  attributeChangedCallback(): void {
    if (this.isConnected) this.mount();
  }
  private mount(): void {
    const rawCfg = this.getAttribute('config');
    const cfg = rawCfg ? parseUiSpec<Partial<UiSwitchSpec>>(rawCfg) : null;
    const opts: PallattuSwitchOptions = {
      ...(cfg ?? {}),
      ...(this._opts ?? {}),
      label: this._opts?.label ?? cfg?.label ?? this.getAttribute('label') ?? 'Toggle option',
      ...(this.hasAttribute('checked') ? { checked: this.getAttribute('checked') !== 'false' } : {}),
      ...(this.hasAttribute('disabled') ? { disabled: this.getAttribute('disabled') !== 'false' } : {}),
      ...(this.getAttribute('theme') === 'light' || this.getAttribute('theme') === 'dark'
        ? { theme: this.getAttribute('theme') as 'light' | 'dark' }
        : {}),
    };
    if (this._ctrl) this._ctrl.update(opts);
    else this._ctrl = new PallattuSwitch(this, opts);
  }
}

export function registerPallattuSwitchElement(tagName = 'pallattu-switch'): void {
  if (typeof customElements === 'undefined' || customElements.get(tagName)) return;
  customElements.define(tagName, PallattuSwitchElement);
}

/**
 * Renders an SSR-ready copyable code or identifier snippet with polite live status.
 */
export function renderCodeSnippetHtml(spec: UiCodeSnippetSpec): string {
  const copyLabel = spec.copyLabel ?? 'Copy';
  const copiedLabel = spec.copiedLabel ?? 'Copied';
  const codeText = escapeHtml(spec.code ?? '');
  const copyBtn =
    `<button${renderAttrs({
      type: 'button',
      class: 'pui-btn pui-btn--ghost pui-snippet-copy',
      'data-pui-copy': 'true',
      'data-copy-label': copyLabel,
      'data-copied-label': copiedLabel,
      'aria-label': spec.label ? `${copyLabel} ${spec.label}` : copyLabel,
    })}>${renderUiIconSvg('copy', 14)}<span>${escapeHtml(copyLabel)}</span></button>` +
    `<span class="pui-sr-only" aria-live="polite" data-pui-copy-live="true"></span>`;

  if (spec.inline) {
    return `<span${renderAttrs({
      ...surfaceWrapperAttrs(spec),
      class: 'pui-surface pui-snippet pui-snippet--inline',
      'data-pui-snippet': 'true',
      'data-code': spec.code ?? '',
    })}><code class="pui-snippet-code">${codeText}</code>${copyBtn}</span>`;
  }

  return (
    `<div${renderAttrs({
      ...surfaceWrapperAttrs(spec),
      class: 'pui-surface pui-snippet',
      'data-pui-snippet': 'true',
      'data-code': spec.code ?? '',
    })}>` +
    `<div class="pui-snippet-header"><span class="pui-snippet-label">${escapeHtml(spec.label ?? spec.language ?? 'Snippet')}</span>${copyBtn}</div>` +
    `<pre class="pui-snippet-pre"><code>${codeText}</code></pre></div>`
  );
}

export interface PallattuCodeSnippetHandle {
  copy: () => Promise<boolean>;
  destroy: () => void;
}

export function enhanceCodeSnippet(
  root: HTMLElement,
  options?: { onCopy?: (code: string) => void }
): PallattuCodeSnippetHandle {
  const container = root.matches('[data-pui-snippet]') ? root : root.querySelector<HTMLElement>('[data-pui-snippet]');
  const btn = container?.querySelector<HTMLButtonElement>('[data-pui-copy]') ?? null;
  const live = container?.querySelector<HTMLElement>('[data-pui-copy-live]') ?? null;
  let resetTimer: ReturnType<typeof setTimeout> | null = null;

  const doCopy = async (): Promise<boolean> => {
    const code = container?.getAttribute('data-code') ?? '';
    let ok = false;
    try {
      if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(code);
        ok = true;
      }
    } catch {
      ok = false;
    }
    if (!ok && typeof document !== 'undefined') {
      const ta = document.createElement('textarea');
      ta.value = code;
      ta.setAttribute('readonly', '');
      ta.style.position = 'fixed';
      ta.style.opacity = '0';
      document.body.appendChild(ta);
      ta.select();
      try {
        ok = document.execCommand('copy');
      } catch {
        ok = false;
      }
      ta.remove();
    }
    const copiedLabel = btn?.getAttribute('data-copied-label') ?? 'Copied';
    const copyLabel = btn?.getAttribute('data-copy-label') ?? 'Copy';
    const span = btn?.querySelector('span');
    if (span) span.textContent = copiedLabel;
    if (live) live.textContent = copiedLabel;
    options?.onCopy?.(code);
    if (resetTimer) clearTimeout(resetTimer);
    resetTimer = setTimeout(() => {
      if (span) span.textContent = copyLabel;
      if (live) live.textContent = '';
    }, 1800);
    return ok;
  };

  const onClick = (): void => {
    void doCopy();
  };
  btn?.addEventListener('click', onClick);

  return {
    copy: doCopy,
    destroy() {
      btn?.removeEventListener('click', onClick);
      if (resetTimer) clearTimeout(resetTimer);
    },
  };
}

export interface PallattuCodeSnippetOptions extends UiCodeSnippetSpec {
  onCopy?: (code: string) => void;
}

export class PallattuCodeSnippet {
  private container: HTMLElement;
  private options: PallattuCodeSnippetOptions;
  private handle: PallattuCodeSnippetHandle | null = null;

  constructor(container: HTMLElement, options: PallattuCodeSnippetOptions) {
    this.container = container;
    this.options = { ...options };
    this.render();
  }

  private render(): void {
    this.handle?.destroy();
    if (typeof document !== 'undefined') injectUiStyles(this.container.getRootNode() as Document | ShadowRoot);
    this.container.innerHTML = renderCodeSnippetHtml(this.options);
    this.handle = enhanceCodeSnippet(this.container, { onCopy: this.options.onCopy });
  }

  copy(): Promise<boolean> {
    return this.handle ? this.handle.copy() : Promise.resolve(false);
  }

  update(nextOptions: Partial<PallattuCodeSnippetOptions>): void {
    this.options = { ...this.options, ...nextOptions };
    this.render();
  }

  destroy(): void {
    this.handle?.destroy();
    this.handle = null;
    this.container.innerHTML = '';
  }
}

export class PallattuCodeSnippetElement extends (typeof HTMLElement !== 'undefined' ? HTMLElement : class {} as typeof HTMLElement) {
  static get observedAttributes(): string[] {
    return ['code', 'label', 'language', 'inline', 'theme', 'dir', 'config'];
  }
  private _ctrl: PallattuCodeSnippet | null = null;
  private _opts: PallattuCodeSnippetOptions | null = null;
  set options(next: PallattuCodeSnippetOptions) {
    this._opts = next;
    if (this._ctrl) this._ctrl.update(next);
    else if (this.isConnected) this.mount();
  }
  get options(): PallattuCodeSnippetOptions | null {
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
    const cfg = rawCfg ? parseUiSpec<Partial<UiCodeSnippetSpec>>(rawCfg) : null;
    const opts: PallattuCodeSnippetOptions = {
      ...(cfg ?? {}),
      ...(this._opts ?? {}),
      code: this._opts?.code ?? cfg?.code ?? this.getAttribute('code') ?? '',
      ...(this.getAttribute('label') ? { label: this.getAttribute('label')! } : {}),
      ...(this.getAttribute('language') ? { language: this.getAttribute('language')! } : {}),
      ...(this.hasAttribute('inline') ? { inline: this.getAttribute('inline') !== 'false' } : {}),
    };
    if (this._ctrl) this._ctrl.update(opts);
    else this._ctrl = new PallattuCodeSnippet(this, opts);
  }
}

export function registerPallattuCodeSnippetElement(tagName = 'pallattu-code-snippet'): void {
  if (typeof customElements === 'undefined' || customElements.get(tagName)) return;
  customElements.define(tagName, PallattuCodeSnippetElement);
}

/**
 * Renders an accessible keyboard shortcut group using native <kbd> elements.
 */
export function renderKbdHtml(spec: UiKbdSpec): string {
  const keys = Array.isArray(spec.keys) ? spec.keys : [];
  const sep = spec.separator ?? '+';
  const sizeClass = spec.size === 'sm' ? ' pui-kbd-group--sm' : '';
  const itemsHtml = keys
    .map((key, idx) => {
      const sepHtml = idx > 0 && sep ? `<span class="pui-kbd-sep" aria-hidden="true">${escapeHtml(sep)}</span>` : '';
      return `${sepHtml}<kbd class="pui-kbd">${escapeHtml(key)}</kbd>`;
    })
    .join('');
  return (
    `<span${renderAttrs({
      ...surfaceWrapperAttrs(spec),
      class: `pui-surface pui-kbd-group${sizeClass}`,
    })}>${itemsHtml}</span>`
  );
}

/**
 * Renders a semantic horizontal or vertical section divider with optional inline label.
 */
export function renderDividerHtml(spec: UiDividerSpec): string {
  const orientation = spec.orientation === 'vertical' ? 'vertical' : 'horizontal';
  const align = spec.align === 'start' || spec.align === 'end' ? spec.align : 'center';
  if (orientation === 'vertical') {
    return (
      `<span${renderAttrs({
        ...surfaceWrapperAttrs(spec),
        class: 'pui-surface pui-divider pui-divider--vertical',
        role: 'separator',
        'aria-orientation': 'vertical',
      })}></span>`
    );
  }
  const labelHtml = spec.label ? `<span class="pui-divider-label">${escapeHtml(spec.label)}</span>` : '';
  return (
    `<div${renderAttrs({
      ...surfaceWrapperAttrs(spec),
      class: `pui-surface pui-divider pui-divider--${align}`,
      role: 'separator',
      'aria-orientation': 'horizontal',
    })}>${labelHtml}</div>`
  );
}

/**
 * Renders a full-width notification banner with optional action button and dismiss trigger.
 */
export function renderBannerHtml(spec: UiBannerSpec): string {
  const tone = resolveTone(spec.tone);
  const iconName = spec.icon ?? (tone === 'success' ? 'check' : tone === 'warning' ? 'warning' : tone === 'danger' ? 'error' : 'info');
  const titleHtml = spec.title ? `<strong class="pui-banner-title">${escapeHtml(spec.title)}</strong>` : '';
  const actionHtml = spec.action ? `<div class="pui-banner-actions">${renderActionHtml(spec.action)}</div>` : '';
  const dismissHtml = spec.dismissible
    ? `<button type="button" class="pui-btn pui-btn--ghost pui-banner-dismiss" aria-label="${escapeHtml(spec.dismissLabel ?? 'Dismiss banner')}" data-pui-banner-dismiss="true">${renderUiIconSvg('close', 14)}</button>`
    : '';
  const stickyClass = spec.sticky ? ' pui-banner--sticky' : '';
  const role = tone === 'danger' || tone === 'warning' ? 'alert' : 'status';
  return (
    `<div${renderAttrs({
      ...surfaceWrapperAttrs(spec),
      class: `pui-surface pui-banner pui-tone-${tone}${stickyClass}`,
      role,
      'data-pui-banner': 'true',
    })}>` +
    `<span class="pui-banner-icon" aria-hidden="true">${renderUiIconSvg(iconName, 16)}</span>` +
    `<div class="pui-banner-body">${titleHtml}<span class="pui-banner-message">${escapeHtml(spec.message)}</span></div>` +
    `${actionHtml}${dismissHtml}` +
    `<span class="pui-sr-only" aria-live="polite" data-pui-banner-live="true"></span>` +
    `</div>`
  );
}

export interface PallattuBannerOptions extends UiBannerSpec {
  onDismiss?: () => void;
}

export interface PallattuBannerHandle {
  dismiss: () => void;
  restore: () => void;
  destroy: () => void;
}

export function enhanceBanner(
  root: HTMLElement,
  options?: { onDismiss?: () => void },
): PallattuBannerHandle {
  const banner = root.matches('[data-pui-banner]') ? root : root.querySelector<HTMLElement>('[data-pui-banner]');
  const btn = banner?.querySelector<HTMLButtonElement>('[data-pui-banner-dismiss]') ?? null;
  const live = banner?.querySelector<HTMLElement>('[data-pui-banner-live]') ?? null;
  const dismiss = (): void => {
    if (!banner) return;
    banner.hidden = true;
    banner.setAttribute('data-dismissed', 'true');
    if (live) live.textContent = 'Banner dismissed';
    options?.onDismiss?.();
  };
  const restore = (): void => {
    if (!banner) return;
    banner.hidden = false;
    banner.removeAttribute('data-dismissed');
  };
  const onClick = (): void => dismiss();
  btn?.addEventListener('click', onClick);
  return {
    dismiss,
    restore,
    destroy() {
      btn?.removeEventListener('click', onClick);
    },
  };
}

export class PallattuBanner {
  private container: HTMLElement;
  private options: PallattuBannerOptions;
  private handle: PallattuBannerHandle | null = null;

  constructor(container: HTMLElement | string, options: PallattuBannerOptions) {
    const el = typeof container === 'string' ? document.querySelector<HTMLElement>(container) : container;
    if (!el) throw new Error('PallattuBanner: container element not found.');
    this.container = el;
    this.options = { ...options };
    this.render();
  }

  private render(): void {
    this.handle?.destroy();
    if (typeof document !== 'undefined') injectUiStyles(this.container.getRootNode() as Document | ShadowRoot);
    this.container.innerHTML = renderBannerHtml(this.options);
    this.handle = enhanceBanner(this.container, { onDismiss: this.options.onDismiss });
  }

  dismiss(): void {
    this.handle?.dismiss();
  }

  restore(): void {
    this.handle?.restore();
  }

  update(nextOptions: Partial<PallattuBannerOptions>): void {
    this.options = { ...this.options, ...nextOptions };
    this.render();
  }

  destroy(): void {
    this.handle?.destroy();
    this.handle = null;
    this.container.innerHTML = '';
  }
}

export class PallattuBannerElement extends (typeof HTMLElement !== 'undefined' ? HTMLElement : class {} as typeof HTMLElement) {
  static get observedAttributes(): string[] {
    return ['title', 'message', 'tone', 'dismissible', 'sticky', 'theme', 'dir', 'config'];
  }
  private _ctrl: PallattuBanner | null = null;
  private _opts: PallattuBannerOptions | null = null;
  set options(next: PallattuBannerOptions) {
    this._opts = next;
    if (this._ctrl) this._ctrl.update(next);
    else if (this.isConnected) this.mount();
  }
  get options(): PallattuBannerOptions | null {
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
    const cfg = rawCfg ? parseUiSpec<Partial<UiBannerSpec>>(rawCfg) : null;
    const toneAttr = this.getAttribute('tone');
    const opts: PallattuBannerOptions = {
      ...(cfg ?? {}),
      ...(this._opts ?? {}),
      message: this._opts?.message ?? cfg?.message ?? this.getAttribute('message') ?? '',
      ...(this.getAttribute('title') ? { title: this.getAttribute('title')! } : {}),
      ...(toneAttr ? { tone: toneAttr as UiTone } : {}),
      ...(this.hasAttribute('dismissible') ? { dismissible: this.getAttribute('dismissible') !== 'false' } : {}),
      ...(this.hasAttribute('sticky') ? { sticky: this.getAttribute('sticky') !== 'false' } : {}),
    };
    if (this._ctrl) this._ctrl.update(opts);
    else this._ctrl = new PallattuBanner(this, opts);
  }
}

export function registerPallattuBannerElement(tagName = 'pallattu-banner'): void {
  if (typeof customElements === 'undefined' || customElements.get(tagName)) return;
  customElements.define(tagName, PallattuBannerElement);
}

const PrimitiveHtmlElementBase: typeof HTMLElement =
  typeof HTMLElement !== 'undefined' ? HTMLElement : (class {} as typeof HTMLElement);

function readBoolAttr(el: HTMLElement, name: string): boolean | undefined {
  if (!el.hasAttribute(name)) return undefined;
  return el.getAttribute(name) !== 'false';
}

function readNumAttr(el: HTMLElement, name: string): number | undefined {
  const raw = el.getAttribute(name);
  if (raw === null || raw === '') return undefined;
  const num = Number(raw);
  return Number.isFinite(num) ? num : undefined;
}

function readThemeAttr(el: HTMLElement): UiTheme | undefined {
  const val = el.getAttribute('theme');
  return val === 'light' || val === 'dark' ? val : undefined;
}

function readDirAttr(el: HTMLElement): UiDirection | undefined {
  const val = el.getAttribute('dir');
  return val === 'ltr' || val === 'rtl' ? val : undefined;
}

function registerElementIfSupported(tagName: string, ctor: CustomElementConstructor): void {
  if (typeof customElements === 'undefined' || customElements.get(tagName)) return;
  customElements.define(tagName, ctor);
}

class BasePrimitiveController<TOptions extends object> {
  protected container: HTMLElement;
  protected options: TOptions;
  private renderHtml: (spec: TOptions) => string;

  constructor(
    container: HTMLElement | string,
    options: TOptions,
    renderHtml: (spec: TOptions) => string,
    componentName: string,
  ) {
    const el = typeof container === 'string' ? document.querySelector<HTMLElement>(container) : container;
    if (!el) throw new Error(`${componentName}: container element not found.`);
    this.container = el;
    this.options = { ...options };
    this.renderHtml = renderHtml;
    this.render();
  }

  protected render(): void {
    if (typeof document !== 'undefined') injectUiStyles(this.container.getRootNode() as Document | ShadowRoot);
    this.container.innerHTML = this.renderHtml(this.options);
  }

  update(nextOptions: Partial<TOptions>): void {
    this.options = { ...this.options, ...nextOptions };
    this.render();
  }

  destroy(): void {
    this.container.innerHTML = '';
  }
}

export interface PallattuPrimitiveElement<TOptions> extends HTMLElement {
  options: TOptions | null;
}

export interface PallattuPrimitiveElementConstructor<TOptions> {
  readonly observedAttributes: string[];
  new (): PallattuPrimitiveElement<TOptions>;
}

function createPrimitiveElementClass<TOptions extends object>(config: {
  observedAttributes: string[];
  createController: (host: HTMLElement, options: TOptions) => BasePrimitiveController<TOptions>;
  resolveOptions: (el: HTMLElement, propOpts: TOptions | null, configOpts: Partial<TOptions> | null) => TOptions;
}): PallattuPrimitiveElementConstructor<TOptions> {
  return class extends PrimitiveHtmlElementBase {
    static get observedAttributes(): string[] {
      return config.observedAttributes;
    }
    private _ctrl: BasePrimitiveController<TOptions> | null = null;
    private _opts: TOptions | null = null;

    set options(next: TOptions | null) {
      this._opts = next;
      if (next && this._ctrl) this._ctrl.update(next);
      else if (next && this.isConnected) this.mount();
    }

    get options(): TOptions | null {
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
      const cfg = rawCfg ? parseUiSpec<Partial<TOptions>>(rawCfg) : null;
      const opts = config.resolveOptions(this, this._opts, cfg);
      if (this._ctrl) this._ctrl.update(opts);
      else this._ctrl = config.createController(this, opts);
    }
  } as unknown as PallattuPrimitiveElementConstructor<TOptions>;
}

export type PallattuBadgeOptions = UiBadgeSpec;
export class PallattuBadge extends BasePrimitiveController<PallattuBadgeOptions> {
  constructor(container: HTMLElement | string, options: PallattuBadgeOptions) {
    super(container, options, renderBadgeHtml, 'PallattuBadge');
  }
}
export const PallattuBadgeElement = createPrimitiveElementClass<PallattuBadgeOptions>({
  observedAttributes: ['label', 'tone', 'variant', 'size', 'dot', 'aria-label', 'config'],
  createController: (host, opts) => new PallattuBadge(host, opts),
  resolveOptions: (el, propOpts, cfg) => {
    const tone = el.getAttribute('tone');
    const variant = el.getAttribute('variant');
    const size = el.getAttribute('size');
    const dot = readBoolAttr(el, 'dot');
    const ariaLabel = el.getAttribute('aria-label');
    return {
      ...(cfg ?? {}),
      ...(propOpts ?? {}),
      label: propOpts?.label ?? cfg?.label ?? el.getAttribute('label') ?? '',
      ...(tone ? { tone: tone as UiTone } : {}),
      ...(variant === 'subtle' || variant === 'solid' || variant === 'outline' ? { variant } : {}),
      ...(size === 'sm' || size === 'md' ? { size } : {}),
      ...(dot !== undefined ? { dot } : {}),
      ...(ariaLabel ? { ariaLabel } : {}),
    };
  },
});
export function registerPallattuBadgeElement(tagName = 'pallattu-badge'): void {
  registerElementIfSupported(tagName, PallattuBadgeElement);
}

export type PallattuCalloutOptions = UiCalloutSpec;
export class PallattuCallout extends BasePrimitiveController<PallattuCalloutOptions> {
  constructor(container: HTMLElement | string, options: PallattuCalloutOptions) {
    super(container, options, renderCalloutHtml, 'PallattuCallout');
  }
}
export const PallattuCalloutElement = createPrimitiveElementClass<PallattuCalloutOptions>({
  observedAttributes: ['title', 'body', 'tone', 'role', 'theme', 'dir', 'config'],
  createController: (host, opts) => new PallattuCallout(host, opts),
  resolveOptions: (el, propOpts, cfg) => {
    const title = el.getAttribute('title');
    const tone = el.getAttribute('tone');
    const role = el.getAttribute('role');
    const theme = readThemeAttr(el);
    const dir = readDirAttr(el);
    return {
      ...(cfg ?? {}),
      ...(propOpts ?? {}),
      body: propOpts?.body ?? cfg?.body ?? el.getAttribute('body') ?? '',
      ...(title ? { title } : {}),
      ...(tone ? { tone: tone as UiTone } : {}),
      ...(role === 'status' || role === 'alert' || role === 'note' ? { role } : {}),
      ...(theme ? { theme } : {}),
      ...(dir ? { dir } : {}),
    };
  },
});
export function registerPallattuCalloutElement(tagName = 'pallattu-callout'): void {
  registerElementIfSupported(tagName, PallattuCalloutElement);
}

export type PallattuStatStripOptions = UiStatStripSpec;
export class PallattuStatStrip extends BasePrimitiveController<PallattuStatStripOptions> {
  constructor(container: HTMLElement | string, options: PallattuStatStripOptions) {
    super(container, options, renderStatStripHtml, 'PallattuStatStrip');
  }
}
export const PallattuStatStripElement = createPrimitiveElementClass<PallattuStatStripOptions>({
  observedAttributes: ['columns', 'aria-label', 'theme', 'dir', 'config'],
  createController: (host, opts) => new PallattuStatStrip(host, opts),
  resolveOptions: (el, propOpts, cfg) => {
    const columns = readNumAttr(el, 'columns');
    const ariaLabel = el.getAttribute('aria-label');
    const theme = readThemeAttr(el);
    const dir = readDirAttr(el);
    return {
      ...(cfg ?? {}),
      ...(propOpts ?? {}),
      items: propOpts?.items ?? cfg?.items ?? [],
      ...(columns !== undefined ? { columns } : {}),
      ...(ariaLabel ? { ariaLabel } : {}),
      ...(theme ? { theme } : {}),
      ...(dir ? { dir } : {}),
    };
  },
});
export function registerPallattuStatStripElement(tagName = 'pallattu-stat-strip'): void {
  registerElementIfSupported(tagName, PallattuStatStripElement);
}

export type PallattuCardOptions = UiCardSpec;
export class PallattuCard extends BasePrimitiveController<PallattuCardOptions> {
  constructor(container: HTMLElement | string, options: PallattuCardOptions) {
    super(container, options, renderCardHtml, 'PallattuCard');
  }
}
export const PallattuCardElement = createPrimitiveElementClass<PallattuCardOptions>({
  observedAttributes: ['title', 'subtitle', 'body', 'href', 'tone', 'config'],
  createController: (host, opts) => new PallattuCard(host, opts),
  resolveOptions: (el, propOpts, cfg) => {
    const subtitle = el.getAttribute('subtitle');
    const body = el.getAttribute('body');
    const href = el.getAttribute('href');
    const tone = el.getAttribute('tone');
    return {
      ...(cfg ?? {}),
      ...(propOpts ?? {}),
      title: propOpts?.title ?? cfg?.title ?? el.getAttribute('title') ?? '',
      ...(subtitle ? { subtitle } : {}),
      ...(body ? { body } : {}),
      ...(href ? { href } : {}),
      ...(tone ? { tone: tone as UiTone } : {}),
    };
  },
});
export function registerPallattuCardElement(tagName = 'pallattu-card'): void {
  registerElementIfSupported(tagName, PallattuCardElement);
}

export type PallattuCardGridOptions = UiCardGridSpec;
export class PallattuCardGrid extends BasePrimitiveController<PallattuCardGridOptions> {
  constructor(container: HTMLElement | string, options: PallattuCardGridOptions) {
    super(container, options, renderCardGridHtml, 'PallattuCardGrid');
  }
}
export const PallattuCardGridElement = createPrimitiveElementClass<PallattuCardGridOptions>({
  observedAttributes: ['columns', 'min-column-width', 'aria-label', 'theme', 'dir', 'config'],
  createController: (host, opts) => new PallattuCardGrid(host, opts),
  resolveOptions: (el, propOpts, cfg) => {
    const columns = readNumAttr(el, 'columns');
    const minColumnWidth = readNumAttr(el, 'min-column-width');
    const ariaLabel = el.getAttribute('aria-label');
    const theme = readThemeAttr(el);
    const dir = readDirAttr(el);
    return {
      ...(cfg ?? {}),
      ...(propOpts ?? {}),
      cards: propOpts?.cards ?? cfg?.cards ?? [],
      ...(columns !== undefined ? { columns } : {}),
      ...(minColumnWidth !== undefined ? { minColumnWidth } : {}),
      ...(ariaLabel ? { ariaLabel } : {}),
      ...(theme ? { theme } : {}),
      ...(dir ? { dir } : {}),
    };
  },
});
export function registerPallattuCardGridElement(tagName = 'pallattu-card-grid'): void {
  registerElementIfSupported(tagName, PallattuCardGridElement);
}

export type PallattuEmptyStateOptions = UiEmptyStateSpec;
export class PallattuEmptyState extends BasePrimitiveController<PallattuEmptyStateOptions> {
  constructor(container: HTMLElement | string, options: PallattuEmptyStateOptions) {
    super(container, options, renderEmptyStateHtml, 'PallattuEmptyState');
  }
}
export const PallattuEmptyStateElement = createPrimitiveElementClass<PallattuEmptyStateOptions>({
  observedAttributes: ['title', 'description', 'icon', 'theme', 'dir', 'config'],
  createController: (host, opts) => new PallattuEmptyState(host, opts),
  resolveOptions: (el, propOpts, cfg) => {
    const description = el.getAttribute('description');
    const icon = el.getAttribute('icon');
    const theme = readThemeAttr(el);
    const dir = readDirAttr(el);
    return {
      ...(cfg ?? {}),
      ...(propOpts ?? {}),
      title: propOpts?.title ?? cfg?.title ?? el.getAttribute('title') ?? '',
      ...(description ? { description } : {}),
      ...(icon ? { icon: icon as UiEmptyStateIconName } : {}),
      ...(theme ? { theme } : {}),
      ...(dir ? { dir } : {}),
    };
  },
});
export function registerPallattuEmptyStateElement(tagName = 'pallattu-empty-state'): void {
  registerElementIfSupported(tagName, PallattuEmptyStateElement);
}

export type PallattuSkeletonOptions = UiSkeletonSpec;
export class PallattuSkeleton extends BasePrimitiveController<PallattuSkeletonOptions> {
  constructor(container: HTMLElement | string, options: PallattuSkeletonOptions = {}) {
    super(container, options, renderSkeletonHtml, 'PallattuSkeleton');
  }
}
export const PallattuSkeletonElement = createPrimitiveElementClass<PallattuSkeletonOptions>({
  observedAttributes: ['variant', 'lines', 'rows', 'columns', 'aria-label', 'theme', 'dir', 'config'],
  createController: (host, opts) => new PallattuSkeleton(host, opts),
  resolveOptions: (el, propOpts, cfg) => {
    const variant = el.getAttribute('variant');
    const lines = readNumAttr(el, 'lines');
    const rows = readNumAttr(el, 'rows');
    const columns = readNumAttr(el, 'columns');
    const ariaLabel = el.getAttribute('aria-label');
    const theme = readThemeAttr(el);
    const dir = readDirAttr(el);
    return {
      ...(cfg ?? {}),
      ...(propOpts ?? {}),
      ...(variant === 'text' || variant === 'card' || variant === 'chart' || variant === 'table-row'
        ? { variant: variant as UiSkeletonVariant }
        : {}),
      ...(lines !== undefined ? { lines } : {}),
      ...(rows !== undefined ? { rows } : {}),
      ...(columns !== undefined ? { columns } : {}),
      ...(ariaLabel ? { ariaLabel } : {}),
      ...(theme ? { theme } : {}),
      ...(dir ? { dir } : {}),
    };
  },
});
export function registerPallattuSkeletonElement(tagName = 'pallattu-skeleton'): void {
  registerElementIfSupported(tagName, PallattuSkeletonElement);
}

export type PallattuProgressOptions = UiProgressSpec;
export class PallattuProgress extends BasePrimitiveController<PallattuProgressOptions> {
  constructor(container: HTMLElement | string, options: PallattuProgressOptions = {}) {
    super(container, options, renderProgressHtml, 'PallattuProgress');
  }
}
export const PallattuProgressElement = createPrimitiveElementClass<PallattuProgressOptions>({
  observedAttributes: ['label', 'value', 'max', 'indeterminate', 'variant', 'tone', 'show-value', 'aria-label', 'theme', 'dir', 'config'],
  createController: (host, opts) => new PallattuProgress(host, opts),
  resolveOptions: (el, propOpts, cfg) => {
    const label = el.getAttribute('label');
    const value = readNumAttr(el, 'value');
    const max = readNumAttr(el, 'max');
    const indeterminate = readBoolAttr(el, 'indeterminate');
    const variant = el.getAttribute('variant');
    const tone = el.getAttribute('tone');
    const showValue = readBoolAttr(el, 'show-value');
    const ariaLabel = el.getAttribute('aria-label');
    const theme = readThemeAttr(el);
    const dir = readDirAttr(el);
    return {
      ...(cfg ?? {}),
      ...(propOpts ?? {}),
      ...(label ? { label } : {}),
      ...(value !== undefined ? { value } : {}),
      ...(max !== undefined ? { max } : {}),
      ...(indeterminate !== undefined ? { indeterminate } : {}),
      ...(variant === 'linear' || variant === 'circular' ? { variant } : {}),
      ...(tone ? { tone: tone as UiTone } : {}),
      ...(showValue !== undefined ? { showValue } : {}),
      ...(ariaLabel ? { ariaLabel } : {}),
      ...(theme ? { theme } : {}),
      ...(dir ? { dir } : {}),
    };
  },
});
export function registerPallattuProgressElement(tagName = 'pallattu-progress'): void {
  registerElementIfSupported(tagName, PallattuProgressElement);
}

export type PallattuAvatarOptions = UiAvatarSpec;
export class PallattuAvatar extends BasePrimitiveController<PallattuAvatarOptions> {
  constructor(container: HTMLElement | string, options: PallattuAvatarOptions) {
    super(container, options, renderAvatarHtml, 'PallattuAvatar');
  }
}
export const PallattuAvatarElement = createPrimitiveElementClass<PallattuAvatarOptions>({
  observedAttributes: ['name', 'src', 'alt', 'size', 'status', 'tone', 'theme', 'dir', 'config'],
  createController: (host, opts) => new PallattuAvatar(host, opts),
  resolveOptions: (el, propOpts, cfg) => {
    const src = el.getAttribute('src');
    const alt = el.getAttribute('alt');
    const size = el.getAttribute('size');
    const status = el.getAttribute('status');
    const tone = el.getAttribute('tone');
    const theme = readThemeAttr(el);
    const dir = readDirAttr(el);
    return {
      ...(cfg ?? {}),
      ...(propOpts ?? {}),
      name: propOpts?.name ?? cfg?.name ?? el.getAttribute('name') ?? '',
      ...(src ? { src } : {}),
      ...(alt ? { alt } : {}),
      ...(size === 'sm' || size === 'md' || size === 'lg' ? { size: size as UiAvatarSize } : {}),
      ...(status === 'online' || status === 'away' || status === 'busy' || status === 'offline'
        ? { status: status as UiAvatarStatus }
        : {}),
      ...(tone ? { tone: tone as UiTone } : {}),
      ...(theme ? { theme } : {}),
      ...(dir ? { dir } : {}),
    };
  },
});
export function registerPallattuAvatarElement(tagName = 'pallattu-avatar'): void {
  registerElementIfSupported(tagName, PallattuAvatarElement);
}

export type PallattuAvatarGroupOptions = UiAvatarGroupSpec;
export class PallattuAvatarGroup extends BasePrimitiveController<PallattuAvatarGroupOptions> {
  constructor(container: HTMLElement | string, options: PallattuAvatarGroupOptions) {
    super(container, options, renderAvatarGroupHtml, 'PallattuAvatarGroup');
  }
}
export const PallattuAvatarGroupElement = createPrimitiveElementClass<PallattuAvatarGroupOptions>({
  observedAttributes: ['max', 'size', 'aria-label', 'theme', 'dir', 'config'],
  createController: (host, opts) => new PallattuAvatarGroup(host, opts),
  resolveOptions: (el, propOpts, cfg) => {
    const max = readNumAttr(el, 'max');
    const size = el.getAttribute('size');
    const ariaLabel = el.getAttribute('aria-label');
    const theme = readThemeAttr(el);
    const dir = readDirAttr(el);
    return {
      ...(cfg ?? {}),
      ...(propOpts ?? {}),
      avatars: propOpts?.avatars ?? cfg?.avatars ?? [],
      ...(max !== undefined ? { max } : {}),
      ...(size === 'sm' || size === 'md' || size === 'lg' ? { size: size as UiAvatarSize } : {}),
      ...(ariaLabel ? { ariaLabel } : {}),
      ...(theme ? { theme } : {}),
      ...(dir ? { dir } : {}),
    };
  },
});
export function registerPallattuAvatarGroupElement(tagName = 'pallattu-avatar-group'): void {
  registerElementIfSupported(tagName, PallattuAvatarGroupElement);
}

export type PallattuDescriptionListOptions = UiDescriptionListSpec;
export class PallattuDescriptionList extends BasePrimitiveController<PallattuDescriptionListOptions> {
  constructor(container: HTMLElement | string, options: PallattuDescriptionListOptions) {
    super(container, options, renderDescriptionListHtml, 'PallattuDescriptionList');
  }
}
export const PallattuDescriptionListElement = createPrimitiveElementClass<PallattuDescriptionListOptions>({
  observedAttributes: ['columns', 'striped', 'compact', 'aria-label', 'theme', 'dir', 'config'],
  createController: (host, opts) => new PallattuDescriptionList(host, opts),
  resolveOptions: (el, propOpts, cfg) => {
    const columns = readNumAttr(el, 'columns');
    const striped = readBoolAttr(el, 'striped');
    const compact = readBoolAttr(el, 'compact');
    const ariaLabel = el.getAttribute('aria-label');
    const theme = readThemeAttr(el);
    const dir = readDirAttr(el);
    return {
      ...(cfg ?? {}),
      ...(propOpts ?? {}),
      items: propOpts?.items ?? cfg?.items ?? [],
      ...(columns === 1 || columns === 2 || columns === 3 ? { columns } : {}),
      ...(striped !== undefined ? { striped } : {}),
      ...(compact !== undefined ? { compact } : {}),
      ...(ariaLabel ? { ariaLabel } : {}),
      ...(theme ? { theme } : {}),
      ...(dir ? { dir } : {}),
    };
  },
});
export function registerPallattuDescriptionListElement(tagName = 'pallattu-description-list'): void {
  registerElementIfSupported(tagName, PallattuDescriptionListElement);
}

export type PallattuKbdOptions = UiKbdSpec;
export class PallattuKbd extends BasePrimitiveController<PallattuKbdOptions> {
  constructor(container: HTMLElement | string, options: PallattuKbdOptions) {
    super(container, options, renderKbdHtml, 'PallattuKbd');
  }
}
export const PallattuKbdElement = createPrimitiveElementClass<PallattuKbdOptions>({
  observedAttributes: ['keys', 'separator', 'size', 'theme', 'dir', 'config'],
  createController: (host, opts) => new PallattuKbd(host, opts),
  resolveOptions: (el, propOpts, cfg) => {
    const keysAttr = el.getAttribute('keys');
    let parsedKeys: string[] | undefined;
    if (keysAttr) {
      const jsonKeys = parseUiSpec<string[]>(keysAttr);
      parsedKeys = Array.isArray(jsonKeys)
        ? jsonKeys.map(String)
        : keysAttr.split(',').map((k) => k.trim()).filter(Boolean);
    }
    const separator = el.getAttribute('separator');
    const size = el.getAttribute('size');
    const theme = readThemeAttr(el);
    const dir = readDirAttr(el);
    return {
      ...(cfg ?? {}),
      ...(propOpts ?? {}),
      keys: propOpts?.keys ?? cfg?.keys ?? parsedKeys ?? [],
      ...(separator !== null ? { separator } : {}),
      ...(size === 'sm' || size === 'md' ? { size } : {}),
      ...(theme ? { theme } : {}),
      ...(dir ? { dir } : {}),
    };
  },
});
export function registerPallattuKbdElement(tagName = 'pallattu-kbd'): void {
  registerElementIfSupported(tagName, PallattuKbdElement);
}

export type PallattuDividerOptions = UiDividerSpec;
export class PallattuDivider extends BasePrimitiveController<PallattuDividerOptions> {
  constructor(container: HTMLElement | string, options: PallattuDividerOptions = {}) {
    super(container, options, renderDividerHtml, 'PallattuDivider');
  }
}
export const PallattuDividerElement = createPrimitiveElementClass<PallattuDividerOptions>({
  observedAttributes: ['label', 'orientation', 'align', 'theme', 'dir', 'config'],
  createController: (host, opts) => new PallattuDivider(host, opts),
  resolveOptions: (el, propOpts, cfg) => {
    const label = el.getAttribute('label');
    const orientation = el.getAttribute('orientation');
    const align = el.getAttribute('align');
    const theme = readThemeAttr(el);
    const dir = readDirAttr(el);
    return {
      ...(cfg ?? {}),
      ...(propOpts ?? {}),
      ...(label ? { label } : {}),
      ...(orientation === 'horizontal' || orientation === 'vertical' ? { orientation } : {}),
      ...(align === 'start' || align === 'center' || align === 'end' ? { align } : {}),
      ...(theme ? { theme } : {}),
      ...(dir ? { dir } : {}),
    };
  },
});
export function registerPallattuDividerElement(tagName = 'pallattu-divider'): void {
  registerElementIfSupported(tagName, PallattuDividerElement);
}
