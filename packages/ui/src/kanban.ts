import { escapeHtml, parseUiSpec, renderAttrs, safeHref, safeId } from './html.js';
import { renderUiIconSvg } from './icons.js';
import {
  KanbanHistoryStack,
  cloneKanbanState,
  createKanbanState,
  getKanbanColumnCards,
  moveKanbanCard,
  toggleKanbanColumnCollapse,
  type UiKanbanMoveResult,
  type UiKanbanState,
} from './kanban-model.js';
import { injectUiStyles } from './tokens.js';
import type {
  UiDirection,
  UiKanbanCardSpec,
  UiKanbanColumnSpec,
  UiKanbanMoveReason,
  UiKanbanSpec,
  UiTheme,
  UiTone,
} from './types.js';

export type {
  UiDirection,
  UiKanbanCardSpec,
  UiKanbanColumnSpec,
  UiKanbanMoveReason,
  UiKanbanSpec,
  UiTheme,
  UiTone,
  UiValidationIssue,
  UiValidationResult,
} from './types.js';

export {
  KanbanHistoryStack,
  canMoveKanbanCard,
  cloneKanbanState,
  createKanbanState,
  getKanbanColumnCards,
  moveKanbanCard,
  toggleKanbanColumnCollapse,
  validateKanbanSpec,
  type UiKanbanMoveResult,
  type UiKanbanState,
} from './kanban-model.js';

export interface UiKanbanMoveEvent {
  cardId: string;
  fromColumnId: string;
  toColumnId: string;
  fromIndex: number;
  toIndex: number;
  state: UiKanbanState;
}

export interface UiKanbanRejectEvent {
  cardId: string;
  targetColumnId: string;
  reason: UiKanbanMoveReason;
}

export interface KanbanOptions extends UiKanbanSpec {
  onCardMove?: (event: UiKanbanMoveEvent) => void;
  onMoveRejected?: (event: UiKanbanRejectEvent) => void;
  onCardSelect?: (card: UiKanbanCardSpec) => void;
  onColumnToggle?: (event: { columnId: string; collapsed: boolean }) => void;
}

export interface KanbanElementAttributes {
  theme?: UiTheme;
  dir?: UiDirection;
  'enforce-wip-limit'?: boolean | string;
  config?: string;
}

const VALID_TONES = new Set<UiTone>(['neutral', 'accent', 'info', 'success', 'warning', 'danger']);

function resolveTone(tone?: UiTone): UiTone {
  return tone && VALID_TONES.has(tone) ? tone : 'neutral';
}

function renderCardHtml(
  card: UiKanbanCardSpec,
  colIdx: number,
  columns: UiKanbanColumnSpec[],
  allowDrag: boolean,
  grabbedCardId: string | null,
): string {
  const tone = resolveTone(card.tone);
  const href = safeHref(card.href);
  const isGrabbed = grabbedCardId === card.id;
  const sourceCol = columns[colIdx];
  const prevCol = colIdx > 0 ? columns[colIdx - 1] : undefined;
  const nextCol = colIdx < columns.length - 1 ? columns[colIdx + 1] : undefined;

  const canPrev =
    Boolean(prevCol) &&
    (!sourceCol?.allowedTransitions?.length || sourceCol.allowedTransitions.includes(prevCol!.id));
  const canNext =
    Boolean(nextCol) &&
    (!sourceCol?.allowedTransitions?.length || sourceCol.allowedTransitions.includes(nextCol!.id));

  const titleInner = href
    ? `<a${renderAttrs({ class: 'pui-kanban-card-link', href })}>${escapeHtml(card.title)}</a>`
    : escapeHtml(card.title);

  const handleHtml = allowDrag
    ? `<button${renderAttrs({
        type: 'button',
        class: 'pui-kanban-handle',
        'data-pui-kanban-handle': card.id,
        'aria-pressed': isGrabbed ? 'true' : 'false',
        'aria-label': `Reorder or move ${card.title}`,
      })}>${renderUiIconSvg('grip', 14)}</button>`
    : '';

  const badgeHtml = card.badge
    ? `<span class="pui-badge pui-badge--sm pui-badge--subtle pui-tone-${tone}">${escapeHtml(card.badge)}</span>`
    : '';
  const subtitleHtml = card.subtitle
    ? `<p class="pui-kanban-card-subtitle">${escapeHtml(card.subtitle)}</p>`
    : '';
  const descHtml = card.description
    ? `<p class="pui-kanban-card-desc">${escapeHtml(card.description)}</p>`
    : '';
  const tagsHtml =
    card.tags && card.tags.length > 0
      ? `<div class="pui-kanban-tags">${card.tags
          .map((tag) => `<span class="pui-kanban-tag">${escapeHtml(tag)}</span>`)
          .join('')}</div>`
      : '';
  const hintHtml = allowDrag
    ? `<span class="pui-kanban-hint" aria-hidden="true">${
        isGrabbed ? 'Arrows to move, Space to drop, Esc to cancel' : 'Space to move'
      }</span>`
    : '';

  const prevLabel = prevCol ? `Move ${card.title} to ${prevCol.title}` : 'No previous column';
  const nextLabel = nextCol ? `Move ${card.title} to ${nextCol.title}` : 'No next column';

  const moveFormAction = safeHref(card.moveFormAction);
  const renderMoveControl = (dir: 'prev' | 'next', targetCol: UiKanbanColumnSpec | undefined, enabled: boolean, ariaLabel: string) => {
    const icon = renderUiIconSvg(dir === 'prev' ? 'arrowLeft' : 'arrowRight', 12);
    if (moveFormAction && targetCol && enabled) {
      return (
        `<form${renderAttrs({ class: 'pui-inline-form', method: 'post', action: moveFormAction })}>` +
        `<input type="hidden" name="cardId" value="${escapeHtml(card.id)}" />` +
        `<input type="hidden" name="columnId" value="${escapeHtml(targetCol.id)}" />` +
        `<button${renderAttrs({
          type: 'submit',
          class: 'pui-btn pui-btn--secondary pui-kanban-move-btn',
          'data-pui-move-btn': dir,
          'data-pui-card-id': card.id,
          'data-pui-target-col': targetCol.id,
          'aria-label': ariaLabel,
        })}>${icon}</button></form>`
      );
    }
    return `<button${renderAttrs({
      type: 'button',
      class: 'pui-btn pui-btn--secondary pui-kanban-move-btn',
      'data-pui-move-btn': dir,
      'data-pui-card-id': card.id,
      'data-pui-target-col': targetCol?.id,
      disabled: !enabled ? true : undefined,
      'aria-label': ariaLabel,
    })}>${icon}</button>`;
  };

  const footerHtml =
    `<div class="pui-kanban-card-footer">` +
    (card.assignee ? `<span class="pui-kanban-assignee">${escapeHtml(card.assignee)}</span>` : '') +
    `<div class="pui-kanban-card-actions">` +
    `${renderMoveControl('prev', prevCol, canPrev, prevLabel)}` +
    `${renderMoveControl('next', nextCol, canNext, nextLabel)}` +
    `</div></div>`;

  return (
    `<article${renderAttrs({
      class: `pui-kanban-card pui-tone-${tone}${isGrabbed ? ' pui-kanban-card--grabbed' : ''}`,
      'data-pui-kanban-card': card.id,
      'data-pui-kanban-col': card.columnId,
    })}>` +
    `<div class="pui-kanban-card-top"><h4 class="pui-kanban-card-title">${titleInner}</h4>${handleHtml}</div>` +
    `${badgeHtml}${subtitleHtml}${descHtml}${tagsHtml}${hintHtml}${footerHtml}</article>`
  );
}

/**
 * Renders SSR-ready, accessible Kanban board HTML with single-pointer move controls and drag handles.
 */
export function renderKanbanHtml(
  spec: UiKanbanSpec,
  internal?: { grabbedCardId?: string | null; announcement?: string },
): string {
  const columns = Array.isArray(spec.columns) ? spec.columns : [];
  const cards = Array.isArray(spec.cards) ? spec.cards : [];
  const allowDrag = spec.allowDrag !== false;
  const allowCollapse = spec.allowColumnCollapse !== false;
  const grabbedCardId = internal?.grabbedCardId ?? null;

  const colsHtml = columns
    .map((col, colIdx) => {
      const tone = resolveTone(col.tone);
      const colCards = cards.filter((c) => c.columnId === col.id);
      const wipExceeded =
        typeof col.wipLimit === 'number' && col.wipLimit >= 1 && colCards.length > col.wipLimit;
      const countText =
        typeof col.wipLimit === 'number' && col.wipLimit >= 1
          ? `${colCards.length} / ${col.wipLimit}`
          : String(colCards.length);
      const collapsed = Boolean(col.collapsed);
      const headingId = `pui-kb-col-${escapeHtml(col.id)}`;

      const collapseBtn = allowCollapse
        ? `<button${renderAttrs({
            type: 'button',
            class: 'pui-btn pui-btn--ghost pui-kanban-col-toggle',
            'data-pui-col-toggle': col.id,
            'aria-expanded': collapsed ? 'false' : 'true',
            'aria-label': `${collapsed ? 'Expand' : 'Collapse'} ${col.title}`,
          })}>${collapsed ? '+' : '−'}</button>`
        : '';

      const cardsHtml =
        colCards.length > 0
          ? colCards.map((card) => renderCardHtml(card, colIdx, columns, allowDrag, grabbedCardId)).join('')
          : `<div class="pui-kanban-empty-col">No items</div>`;

      return (
        `<section${renderAttrs({
          class: `pui-kanban-col pui-tone-${tone}${collapsed ? ' pui-kanban-col--collapsed' : ''}${
            wipExceeded ? ' pui-kanban-col--wip-exceeded' : ''
          }`,
          'data-pui-kanban-col': col.id,
          'aria-labelledby': headingId,
        })}>` +
        `<header class="pui-kanban-col-header">` +
        `<div class="pui-kanban-col-title-wrap">` +
        `<h3 id="${headingId}" class="pui-kanban-col-title">${escapeHtml(col.title)}</h3>` +
        `<span class="pui-kanban-col-count" data-pui-kanban-count="${escapeHtml(col.id)}">${escapeHtml(countText)}</span>` +
        `</div>${collapseBtn}</header>` +
        `<div${renderAttrs({
          class: 'pui-kanban-list',
          'data-pui-kanban-list': col.id,
          hidden: collapsed ? true : undefined,
        })}>${cardsHtml}</div>` +
        `</section>`
      );
    })
    .join('');

  return (
    `<section${renderAttrs({
      id: safeId(spec.id),
      class: 'pui-surface pui-kanban',
      'data-pui-kanban': '',
      'aria-label': spec.ariaLabel ?? 'Kanban board',
      'data-theme': spec.theme === 'dark' || spec.theme === 'light' ? spec.theme : undefined,
      dir: spec.dir === 'rtl' || spec.dir === 'ltr' ? spec.dir : undefined,
    })}>` +
    `<div class="pui-sr-only" aria-live="polite" aria-atomic="true" data-pui-kanban-live>${escapeHtml(
      internal?.announcement ?? '',
    )}</div>` +
    `<div class="pui-kanban-board">${colsHtml}</div>` +
    `</section>`
  );
}

/**
 * Interactive Kanban board controller with pointer drag-and-drop, keyboard grab-move-drop,
 * single-pointer move buttons, WIP limits, and undo/redo history.
 */
export class Kanban {
  private readonly container: HTMLElement;
  private options: KanbanOptions;
  private state: UiKanbanState;
  private history = new KanbanHistoryStack(50);
  private grabbedCardId: string | null = null;
  private grabOrigin: { columnId: string; index: number } | null = null;
  private activePointerId: number | null = null;
  private dragCardId: string | null = null;
  private dragStartX = 0;
  private dragStartY = 0;
  private dragStarted = false;
  private dragHandleEl: HTMLElement | null = null;
  private dragCardEl: HTMLElement | null = null;
  private hoveredColumnId: string | null = null;
  private announceTimer: ReturnType<typeof setTimeout> | null = null;

  constructor(container: HTMLElement, options: KanbanOptions) {
    this.container = container;
    this.options = options;
    this.state = createKanbanState(options);
    this.mount();
  }

  private mount(focusRestore?: { cardId: string; selector: string }): void {
    injectUiStyles(this.container.ownerDocument);
    this.detachListeners();
    this.container.innerHTML = renderKanbanHtml(
      {
        ...this.options,
        columns: this.state.columns,
        cards: this.state.cards,
        enforceWipLimit: this.state.enforceWipLimit,
      },
      { grabbedCardId: this.grabbedCardId },
    );
    this.attachListeners();

    if (focusRestore) {
      const cardEl = this.container.querySelector<HTMLElement>(
        `[data-pui-kanban-card="${focusRestore.cardId}"]`,
      );
      const target = cardEl?.querySelector<HTMLElement>(focusRestore.selector);
      if (target && !target.hasAttribute('disabled')) {
        target.focus({ preventScroll: true });
      } else {
        cardEl?.querySelector<HTMLElement>('[data-pui-kanban-handle]')?.focus({ preventScroll: true });
      }
      cardEl?.scrollIntoView?.({ block: 'nearest', inline: 'nearest' });
    }
  }

  private attachListeners(): void {
    const root = this.container;
    const doc = root.ownerDocument;
    root.addEventListener('click', this.onClick);
    root.addEventListener('keydown', this.onKeyDown);
    root.addEventListener('pointerdown', this.onPointerDown);
    root.addEventListener('focusout', this.onFocusOut);
    doc.addEventListener('pointermove', this.onPointerMove);
    doc.addEventListener('pointerup', this.onPointerUp);
    doc.addEventListener('pointercancel', this.onPointerCancel);
  }

  private detachListeners(): void {
    const root = this.container;
    const doc = root.ownerDocument;
    root.removeEventListener('click', this.onClick);
    root.removeEventListener('keydown', this.onKeyDown);
    root.removeEventListener('pointerdown', this.onPointerDown);
    root.removeEventListener('focusout', this.onFocusOut);
    doc.removeEventListener('pointermove', this.onPointerMove);
    doc.removeEventListener('pointerup', this.onPointerUp);
    doc.removeEventListener('pointercancel', this.onPointerCancel);
  }

  private announce(message: string, delayMs = 0): void {
    if (this.announceTimer) {
      clearTimeout(this.announceTimer);
      this.announceTimer = null;
    }
    const update = () => {
      const live = this.container.querySelector<HTMLElement>('[data-pui-kanban-live]');
      if (!live) return;
      live.textContent = '';
      live.textContent = message;
    };
    if (delayMs > 0) {
      this.announceTimer = setTimeout(update, delayMs);
    } else {
      update();
    }
  }

  private isRtl(): boolean {
    const root = this.container.querySelector<HTMLElement>('[data-pui-kanban]');
    const dirAttr = (root ?? this.container).closest('[dir]')?.getAttribute('dir');
    if (dirAttr === 'rtl') return true;
    if (dirAttr === 'ltr') return false;
    return typeof getComputedStyle === 'function' && root
      ? getComputedStyle(root).direction === 'rtl'
      : false;
  }

  getState(): UiKanbanState {
    return cloneKanbanState(this.state);
  }

  canUndo(): boolean {
    return this.history.canUndo();
  }

  canRedo(): boolean {
    return this.history.canRedo();
  }

  undo(): boolean {
    const prev = this.history.undo(this.state);
    if (!prev) return false;
    this.state = prev;
    this.grabbedCardId = null;
    this.grabOrigin = null;
    this.mount();
    this.announce('Undid last board change.');
    return true;
  }

  redo(): boolean {
    const next = this.history.redo(this.state);
    if (!next) return false;
    this.state = next;
    this.grabbedCardId = null;
    this.grabOrigin = null;
    this.mount();
    this.announce('Redid board change.');
    return true;
  }

  toggleColumn(columnId: string): void {
    this.state = toggleKanbanColumnCollapse(this.state, columnId);
    const col = this.state.columns.find((c) => c.id === columnId);
    this.mount();
    if (col) {
      this.options.onColumnToggle?.({ columnId, collapsed: Boolean(col.collapsed) });
      this.announce(`${col.title} ${col.collapsed ? 'collapsed' : 'expanded'}.`);
    }
  }

  moveCard(
    cardId: string,
    targetColumnId: string,
    targetIndex?: number,
    focusRestore?: { cardId: string; selector: string },
  ): UiKanbanMoveResult {
    const result = moveKanbanCard(
      this.state,
      cardId,
      targetColumnId,
      targetIndex,
      this.state.enforceWipLimit,
    );

    if (!result.moved) {
      if (result.reason === 'WIP_LIMIT_REACHED' || result.reason === 'TRANSITION_BLOCKED') {
        this.options.onMoveRejected?.({ cardId, targetColumnId, reason: result.reason });
        const targetCol = this.state.columns.find((c) => c.id === targetColumnId);
        const msg =
          result.reason === 'WIP_LIMIT_REACHED'
            ? `Cannot move card: ${targetCol?.title ?? targetColumnId} reached its WIP limit of ${targetCol?.wipLimit}.`
            : `Cannot move card to ${targetCol?.title ?? targetColumnId}: transition is not allowed.`;
        this.announce(msg);
      }
      return result;
    }

    this.history.push(this.state);
    this.state = result.state;
    this.mount(focusRestore);

    const movedCard = this.state.cards.find((c) => c.id === cardId);
    const targetCol = this.state.columns.find((c) => c.id === targetColumnId);
    if (movedCard && targetCol) {
      this.announce(
        `Moved ${movedCard.title} to ${targetCol.title}, position ${(result.toIndex ?? 0) + 1}.`,
        60,
      );
    }

    this.options.onCardMove?.({
      cardId,
      fromColumnId: result.fromColumnId!,
      toColumnId: result.toColumnId!,
      fromIndex: result.fromIndex!,
      toIndex: result.toIndex!,
      state: this.getState(),
    });
    return result;
  }

  update(nextOptions: Partial<KanbanOptions>): void {
    this.options = { ...this.options, ...nextOptions };
    if (nextOptions.columns || nextOptions.cards) {
      this.state = createKanbanState({
        ...this.options,
        columns: nextOptions.columns ?? this.state.columns,
        cards: nextOptions.cards ?? this.state.cards,
      });
      this.history.clear();
    } else if (nextOptions.enforceWipLimit !== undefined) {
      this.state = { ...this.state, enforceWipLimit: Boolean(nextOptions.enforceWipLimit) };
    }
    this.grabbedCardId = null;
    this.grabOrigin = null;
    this.mount();
  }

  private clearDragVisuals(): void {
    const board = this.container.querySelector<HTMLElement>('[data-pui-kanban]');
    board?.classList.remove('pui-kanban--dragging');
    this.container.querySelectorAll('.pui-kanban-col--over').forEach((el) => {
      el.classList.remove('pui-kanban-col--over');
    });
    if (this.dragCardEl) {
      this.dragCardEl.classList.remove('pui-kanban-card--dragging');
      this.dragCardEl.style.transform = '';
    }
    if (this.dragHandleEl && this.activePointerId !== null) {
      try {
        if (this.dragHandleEl.hasPointerCapture?.(this.activePointerId)) {
          this.dragHandleEl.releasePointerCapture(this.activePointerId);
        }
      } catch {
        // Ignore if pointer capture already ended
      }
    }
    this.activePointerId = null;
    this.dragCardId = null;
    this.dragStarted = false;
    this.dragHandleEl = null;
    this.dragCardEl = null;
    this.hoveredColumnId = null;
  }

  private resolveDropTarget(clientX: number, clientY: number): { columnId: string; index: number } | null {
    const hit = this.container.ownerDocument.elementFromPoint(clientX, clientY);
    const colEl = hit instanceof Element ? hit.closest<HTMLElement>('[data-pui-kanban-col]') : null;
    if (!colEl || !this.container.contains(colEl)) return null;
    const columnId = colEl.getAttribute('data-pui-kanban-col');
    if (!columnId) return null;

    const listEl = colEl.querySelector<HTMLElement>('[data-pui-kanban-list]');
    if (!listEl || listEl.hasAttribute('hidden')) return null;

    const siblings = Array.from(listEl.querySelectorAll<HTMLElement>('[data-pui-kanban-card]')).filter(
      (el) => el.getAttribute('data-pui-kanban-card') !== this.dragCardId,
    );
    let index = siblings.length;
    for (let i = 0; i < siblings.length; i += 1) {
      const rect = siblings[i]!.getBoundingClientRect();
      if (clientY < rect.top + rect.height / 2) {
        index = i;
        break;
      }
    }
    return { columnId, index };
  }

  private onClick = (event: MouseEvent): void => {
    const target = event.target instanceof Element ? event.target : null;
    if (!target) return;

    const colToggle = target.closest<HTMLElement>('[data-pui-col-toggle]');
    if (colToggle) {
      const colId = colToggle.getAttribute('data-pui-col-toggle');
      if (colId) this.toggleColumn(colId);
      return;
    }

    const moveBtn = target.closest<HTMLButtonElement>('[data-pui-move-btn]');
    if (moveBtn && !moveBtn.disabled) {
      const cardId = moveBtn.getAttribute('data-pui-card-id');
      const targetCol = moveBtn.getAttribute('data-pui-target-col');
      const dir = moveBtn.getAttribute('data-pui-move-btn') ?? 'next';
      if (cardId && targetCol) {
        if (moveBtn.type === 'submit') {
          event.preventDefault();
        }
        this.moveCard(cardId, targetCol, undefined, {
          cardId,
          selector: `[data-pui-move-btn="${dir}"]`,
        });
      }
      return;
    }

    const cardEl = target.closest<HTMLElement>('[data-pui-kanban-card]');
    if (cardEl && !target.closest('button, a')) {
      const cardId = cardEl.getAttribute('data-pui-kanban-card');
      const card = this.state.cards.find((c) => c.id === cardId);
      if (card) this.options.onCardSelect?.(card);
    }
  };

  private onPointerDown = (event: PointerEvent): void => {
    if (event.button !== 0 || this.activePointerId !== null) return;
    if (this.options.allowDrag === false) return;
    const handle = event.target instanceof Element ? event.target.closest<HTMLElement>('[data-pui-kanban-handle]') : null;
    if (!handle || !this.container.contains(handle)) return;
    const cardId = handle.getAttribute('data-pui-kanban-handle');
    const cardEl = handle.closest<HTMLElement>('[data-pui-kanban-card]');
    if (!cardId || !cardEl) return;

    this.activePointerId = event.pointerId;
    this.dragCardId = cardId;
    this.dragStartX = event.clientX;
    this.dragStartY = event.clientY;
    this.dragStarted = false;
    this.dragHandleEl = handle;
    this.dragCardEl = cardEl;

    try {
      handle.setPointerCapture?.(event.pointerId);
    } catch {
      // Ignore synthetic pointer events without active capture
    }
  };

  private onPointerMove = (event: PointerEvent): void => {
    if (this.activePointerId === null || event.pointerId !== this.activePointerId) return;
    const dx = event.clientX - this.dragStartX;
    const dy = event.clientY - this.dragStartY;
    if (!this.dragStarted) {
      if (Math.hypot(dx, dy) < 5) return;
      this.dragStarted = true;
      this.container.querySelector<HTMLElement>('[data-pui-kanban]')?.classList.add('pui-kanban--dragging');
      this.dragCardEl?.classList.add('pui-kanban-card--dragging');
    }

    if (this.dragCardEl) {
      this.dragCardEl.style.transform = `translate3d(${Math.round(dx)}px, ${Math.round(dy)}px, 0)`;
    }

    const drop = this.resolveDropTarget(event.clientX, event.clientY);
    if (drop?.columnId !== this.hoveredColumnId) {
      this.container.querySelectorAll('.pui-kanban-col--over').forEach((el) => {
        el.classList.remove('pui-kanban-col--over');
      });
      this.hoveredColumnId = drop?.columnId ?? null;
      if (this.hoveredColumnId) {
        this.container
          .querySelector<HTMLElement>(`[data-pui-kanban-col="${this.hoveredColumnId}"]`)
          ?.classList.add('pui-kanban-col--over');
      }
    }
  };

  private onPointerUp = (event: PointerEvent): void => {
    if (this.activePointerId === null || event.pointerId !== this.activePointerId) return;
    const cardId = this.dragCardId;
    const didDrag = this.dragStarted;
    const drop = didDrag ? this.resolveDropTarget(event.clientX, event.clientY) : null;
    this.clearDragVisuals();

    if (didDrag && cardId && drop) {
      this.moveCard(cardId, drop.columnId, drop.index);
    }
  };

  private onPointerCancel = (event: PointerEvent): void => {
    if (this.activePointerId === null || event.pointerId !== this.activePointerId) return;
    this.clearDragVisuals();
  };

  private onFocusOut = (event: FocusEvent): void => {
    if (!this.grabbedCardId) return;
    const next = event.relatedTarget;
    if (!(next instanceof Node) || !this.container.contains(next)) {
      this.grabbedCardId = null;
      this.grabOrigin = null;
      this.mount();
    }
  };

  private onKeyDown = (event: KeyboardEvent): void => {
    if (this.dragStarted && event.key === 'Escape') {
      event.preventDefault();
      this.clearDragVisuals();
      this.announce('Drag cancelled.');
      return;
    }

    if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'z') {
      event.preventDefault();
      if (event.shiftKey) this.redo();
      else this.undo();
      return;
    }
    if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'y') {
      event.preventDefault();
      this.redo();
      return;
    }

    const handle = event.target instanceof Element ? event.target.closest<HTMLElement>('[data-pui-kanban-handle]') : null;
    if (!handle || !this.container.contains(handle)) return;
    const cardId = handle.getAttribute('data-pui-kanban-handle');
    if (!cardId) return;

    if (event.key === ' ' || event.key === 'Enter') {
      event.preventDefault();
      if (this.grabbedCardId === cardId) {
        this.grabbedCardId = null;
        this.grabOrigin = null;
        this.mount({ cardId, selector: '[data-pui-kanban-handle]' });
        this.announce('Dropped card.');
      } else {
        const card = this.state.cards.find((c) => c.id === cardId);
        if (!card) return;
        const idx = getKanbanColumnCards(this.state, card.columnId).findIndex((c) => c.id === cardId);
        this.grabbedCardId = cardId;
        this.grabOrigin = { columnId: card.columnId, index: Math.max(0, idx) };
        this.mount({ cardId, selector: '[data-pui-kanban-handle]' });
        this.announce(`Picked up ${card.title}. Use arrow keys to move, Space to drop, Escape to cancel.`);
      }
      return;
    }

    if (this.grabbedCardId !== cardId) return;

    const card = this.state.cards.find((c) => c.id === cardId);
    if (!card) return;

    if (event.key === 'Escape') {
      event.preventDefault();
      const origin = this.grabOrigin;
      this.grabbedCardId = null;
      this.grabOrigin = null;
      if (origin) {
        this.moveCard(cardId, origin.columnId, origin.index, {
          cardId,
          selector: '[data-pui-kanban-handle]',
        });
      } else {
        this.mount({ cardId, selector: '[data-pui-kanban-handle]' });
      }
      this.announce('Move cancelled.');
      return;
    }

    const rtl = this.isRtl();
    const colIdx = this.state.columns.findIndex((c) => c.id === card.columnId);
    const colCards = getKanbanColumnCards(this.state, card.columnId);
    const cardIdx = colCards.findIndex((c) => c.id === cardId);

    if (event.key === 'ArrowRight' || event.key === 'ArrowLeft') {
      event.preventDefault();
      const delta = (event.key === 'ArrowRight' ? 1 : -1) * (rtl ? -1 : 1);
      const targetCol = this.state.columns[colIdx + delta];
      if (targetCol) {
        this.moveCard(cardId, targetCol.id, undefined, {
          cardId,
          selector: '[data-pui-kanban-handle]',
        });
      }
    } else if (event.key === 'ArrowUp' && cardIdx > 0) {
      event.preventDefault();
      this.moveCard(cardId, card.columnId, cardIdx - 1, {
        cardId,
        selector: '[data-pui-kanban-handle]',
      });
    } else if (event.key === 'ArrowDown' && cardIdx < colCards.length - 1) {
      event.preventDefault();
      this.moveCard(cardId, card.columnId, cardIdx + 1, {
        cardId,
        selector: '[data-pui-kanban-handle]',
      });
    }
  };

  destroy(): void {
    if (this.announceTimer) {
      clearTimeout(this.announceTimer);
      this.announceTimer = null;
    }
    this.clearDragVisuals();
    this.detachListeners();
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
 * SSR-safe Custom Element wrapper for Kanban (<pallattu-kanban>).
 */
export class KanbanElement extends BaseElement {
  static observedAttributes = ['theme', 'dir', 'enforce-wip-limit', 'config'];

  private _kanban: Kanban | null = null;
  private _options: Partial<KanbanOptions> | undefined;
  private _theme: UiTheme | undefined;
  private _dir: UiDirection | undefined;
  private _enforceWipLimit: boolean | undefined;
  private _snapshot: UiKanbanState | null = null;

  get kanban(): Kanban | null {
    return this._kanban;
  }

  get options(): Partial<KanbanOptions> | undefined {
    return this._options;
  }

  set options(value: Partial<KanbanOptions> | undefined) {
    this._options = value;
    if (this.isConnected) this.mount();
  }

  connectedCallback(): void {
    this.mount();
  }

  disconnectedCallback(): void {
    if (this._kanban) {
      this._snapshot = this._kanban.getState();
      this._kanban.destroy();
      this._kanban = null;
    }
  }

  attributeChangedCallback(name: string, _oldValue: string | null, newValue: string | null): void {
    if (name === 'theme') {
      this._theme = newValue === 'dark' || newValue === 'light' ? newValue : undefined;
    } else if (name === 'dir') {
      this._dir = newValue === 'rtl' || newValue === 'ltr' ? newValue : undefined;
    } else if (name === 'enforce-wip-limit') {
      this._enforceWipLimit = parseBoolAttr(newValue);
    } else if (name === 'config' && newValue) {
      this._options = parseUiSpec<Partial<KanbanOptions>>(newValue);
    }
    if (this.isConnected) {
      this.mount();
    }
  }

  private resolveOptions(): KanbanOptions | null {
    let base: Partial<KanbanOptions> = this._options ? { ...this._options } : {};
    if (!base.columns) {
      const attrConfig = this.getAttribute('config');
      const scriptEl = this.querySelector('script[type="application/json"]');
      const raw = attrConfig ?? scriptEl?.textContent?.trim();
      if (raw) {
        base = { ...parseUiSpec<Partial<KanbanOptions>>(raw), ...base };
      }
    }
    if (!Array.isArray(base.columns) || base.columns.length === 0 || !Array.isArray(base.cards)) {
      return null;
    }

    const columns = this._snapshot ? this._snapshot.columns : base.columns;
    const cards = this._snapshot ? this._snapshot.cards : base.cards;

    return {
      ...base,
      columns,
      cards,
      enforceWipLimit: this._enforceWipLimit ?? base.enforceWipLimit,
      theme: this._theme ?? base.theme,
      dir: this._dir ?? base.dir,
      onCardMove: (event) => {
        base.onCardMove?.(event);
        this.dispatchEvent(
          new CustomEvent<UiKanbanMoveEvent>('pui-kanban-move', {
            detail: event,
            bubbles: true,
            composed: true,
          }),
        );
      },
      onMoveRejected: (event) => {
        base.onMoveRejected?.(event);
        this.dispatchEvent(
          new CustomEvent<UiKanbanRejectEvent>('pui-kanban-reject', {
            detail: event,
            bubbles: true,
            composed: true,
          }),
        );
      },
      onCardSelect: (card) => {
        base.onCardSelect?.(card);
        this.dispatchEvent(
          new CustomEvent<UiKanbanCardSpec>('pui-kanban-select', {
            detail: card,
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
    this._kanban?.destroy();
    this._kanban = new Kanban(this, resolved);
    this._snapshot = null;
  }
}

/**
 * Registers the <pallattu-kanban> Custom Element when running in a browser environment.
 */
export function registerKanbanElement(tagName = 'pallattu-kanban'): void {
  if (typeof customElements === 'undefined') return;
  if (!customElements.get(tagName)) {
    customElements.define(tagName, KanbanElement);
  }
}

/** @deprecated Use `Kanban` instead. */
export { Kanban as PallattuKanban };
/** @deprecated Use `KanbanElement` instead. */
export { KanbanElement as PallattuKanbanElement };
/** @deprecated Use `registerKanbanElement` instead. */
export { registerKanbanElement as registerPallattuKanbanElement };
/** @deprecated Use `KanbanOptions` instead. */
export type PallattuKanbanOptions = KanbanOptions;
/** @deprecated Use `KanbanElementAttributes` instead. */
export type PallattuKanbanElementAttributes = KanbanElementAttributes;
