import { escapeHtml, renderAttrs, safeHref, safeId } from './html.js';
import { renderUiIconSvg } from './icons.js';
import type {
  UiActionSpec,
  UiBadgeSpec,
  UiCalloutSpec,
  UiCardGridSpec,
  UiCardSpec,
  UiEmptyStateSpec,
  UiIconName,
  UiStatStripSpec,
  UiTone,
} from './types.js';

export type {
  UiActionSpec,
  UiBadgeIconName,
  UiBadgeSpec,
  UiCalloutSpec,
  UiCardGridSpec,
  UiCardMetaItem,
  UiCardSpec,
  UiDirection,
  UiEmptyStateIconName,
  UiEmptyStateSpec,
  UiIconName,
  UiStatItemSpec,
  UiStatStripSpec,
  UiTheme,
  UiTone,
  UiValidationIssue,
  UiValidationResult,
} from './types.js';

export {
  validateActionSpec,
  validateBadgeSpec,
  validateCalloutSpec,
  validateCardGridSpec,
  validateCardSpec,
  validateEmptyStateSpec,
  validateStatStripSpec,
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
