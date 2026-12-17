import { safeHref } from './html.js';
import type {
  UiKanbanCardSpec,
  UiKanbanColumnSpec,
  UiKanbanMoveReason,
  UiKanbanSpec,
  UiTone,
  UiValidationIssue,
  UiValidationResult,
} from './types.js';

export interface UiKanbanState {
  columns: UiKanbanColumnSpec[];
  cards: UiKanbanCardSpec[];
  enforceWipLimit: boolean;
}

export interface UiKanbanMoveResult {
  state: UiKanbanState;
  moved: boolean;
  reason: UiKanbanMoveReason;
  fromColumnId?: string;
  toColumnId?: string;
  fromIndex?: number;
  toIndex?: number;
}

const VALID_TONES = new Set<UiTone>(['neutral', 'accent', 'info', 'success', 'warning', 'danger']);

function isRecord(val: unknown): val is Record<string, unknown> {
  return Boolean(val) && typeof val === 'object' && !Array.isArray(val);
}

function cloneColumn(col: UiKanbanColumnSpec): UiKanbanColumnSpec {
  return {
    ...col,
    allowedTransitions: col.allowedTransitions ? [...col.allowedTransitions] : undefined,
  };
}

function cloneCard(card: UiKanbanCardSpec): UiKanbanCardSpec {
  return {
    ...card,
    tags: card.tags ? [...card.tags] : undefined,
  };
}

/**
 * Validates a Kanban board specification before rendering or mounting.
 */
export function validateKanbanSpec(spec: UiKanbanSpec): UiValidationResult {
  const issues: UiValidationIssue[] = [];
  if (!isRecord(spec)) {
    issues.push({ path: 'kanban', code: 'INVALID_OBJECT', message: 'Kanban spec must be an object.' });
    return { valid: false, issues };
  }
  if (spec.theme !== undefined && spec.theme !== 'light' && spec.theme !== 'dark') {
    issues.push({ path: 'kanban.theme', code: 'INVALID_ENUM', message: 'theme must be "light" or "dark".' });
  }
  if (spec.dir !== undefined && spec.dir !== 'ltr' && spec.dir !== 'rtl') {
    issues.push({ path: 'kanban.dir', code: 'INVALID_ENUM', message: 'dir must be "ltr" or "rtl".' });
  }

  const colIds = new Set<string>();
  if (!Array.isArray(spec.columns) || spec.columns.length === 0) {
    issues.push({ path: 'kanban.columns', code: 'REQUIRED_ARRAY', message: 'columns must be a non-empty array.' });
  } else {
    spec.columns.forEach((col, idx) => {
      if (!isRecord(col)) {
        issues.push({ path: `kanban.columns[${idx}]`, code: 'INVALID_OBJECT', message: 'Column must be an object.' });
        return;
      }
      if (typeof col.id !== 'string' || !col.id.trim()) {
        issues.push({ path: `kanban.columns[${idx}].id`, code: 'REQUIRED_STRING', message: 'Column id is required.' });
      } else if (colIds.has(col.id)) {
        issues.push({ path: `kanban.columns[${idx}].id`, code: 'DUPLICATE_ID', message: `Duplicate column id "${col.id}".` });
      } else {
        colIds.add(col.id);
      }
      if (typeof col.title !== 'string' || !col.title.trim()) {
        issues.push({ path: `kanban.columns[${idx}].title`, code: 'REQUIRED_STRING', message: 'Column title is required.' });
      }
      if (col.tone !== undefined && !VALID_TONES.has(col.tone)) {
        issues.push({ path: `kanban.columns[${idx}].tone`, code: 'INVALID_ENUM', message: 'Invalid column tone.' });
      }
      if (col.wipLimit !== undefined && (typeof col.wipLimit !== 'number' || !Number.isInteger(col.wipLimit) || col.wipLimit < 1)) {
        issues.push({ path: `kanban.columns[${idx}].wipLimit`, code: 'INVALID_NUMBER', message: 'wipLimit must be an integer >= 1.' });
      }
    });
  }

  const cardIds = new Set<string>();
  if (!Array.isArray(spec.cards)) {
    issues.push({ path: 'kanban.cards', code: 'INVALID_ARRAY', message: 'cards must be an array.' });
  } else {
    spec.cards.forEach((card, idx) => {
      if (!isRecord(card)) {
        issues.push({ path: `kanban.cards[${idx}]`, code: 'INVALID_OBJECT', message: 'Card must be an object.' });
        return;
      }
      if (typeof card.id !== 'string' || !card.id.trim()) {
        issues.push({ path: `kanban.cards[${idx}].id`, code: 'REQUIRED_STRING', message: 'Card id is required.' });
      } else if (cardIds.has(card.id)) {
        issues.push({ path: `kanban.cards[${idx}].id`, code: 'DUPLICATE_ID', message: `Duplicate card id "${card.id}".` });
      } else {
        cardIds.add(card.id);
      }
      if (typeof card.title !== 'string' || !card.title.trim()) {
        issues.push({ path: `kanban.cards[${idx}].title`, code: 'REQUIRED_STRING', message: 'Card title is required.' });
      }
      if (typeof card.columnId !== 'string' || !colIds.has(card.columnId)) {
        issues.push({ path: `kanban.cards[${idx}].columnId`, code: 'UNKNOWN_COLUMN', message: `Unknown columnId "${String(card.columnId)}".` });
      }
      if (card.tone !== undefined && !VALID_TONES.has(card.tone)) {
        issues.push({ path: `kanban.cards[${idx}].tone`, code: 'INVALID_ENUM', message: 'Invalid card tone.' });
      }
      if (card.href !== undefined && safeHref(card.href) === null) {
        issues.push({ path: `kanban.cards[${idx}].href`, code: 'UNSAFE_URL', message: 'Unsafe URL in card href.' });
      }
      if (card.moveFormAction !== undefined && safeHref(card.moveFormAction) === null) {
        issues.push({ path: `kanban.cards[${idx}].moveFormAction`, code: 'UNSAFE_URL', message: 'Unsafe URL in moveFormAction.' });
      }
    });
  }

  return { valid: issues.length === 0, issues };
}

/**
 * Creates a cloned, normalized Kanban board state from a spec.
 */
export function createKanbanState(spec: UiKanbanSpec): UiKanbanState {
  const columns = Array.isArray(spec.columns) ? spec.columns.map(cloneColumn) : [];
  const cards = Array.isArray(spec.cards) ? spec.cards.map(cloneCard) : [];
  return {
    columns,
    cards,
    enforceWipLimit: Boolean(spec.enforceWipLimit),
  };
}

/**
 * Clones an existing Kanban state snapshot cleanly.
 */
export function cloneKanbanState(state: UiKanbanState): UiKanbanState {
  return {
    columns: state.columns.map(cloneColumn),
    cards: state.cards.map(cloneCard),
    enforceWipLimit: state.enforceWipLimit,
  };
}

/**
 * Returns cards belonging to the specified column in display order.
 */
export function getKanbanColumnCards(state: UiKanbanState, columnId: string): UiKanbanCardSpec[] {
  return state.cards.filter((c) => c.columnId === columnId);
}

/**
 * Checks whether a card can move to targetColumnId under transition and WIP limit rules.
 */
export function canMoveKanbanCard(
  state: UiKanbanState,
  cardId: string,
  targetColumnId: string,
  enforceWipLimit = state.enforceWipLimit,
): { allowed: boolean; reason: UiKanbanMoveReason } {
  const card = state.cards.find((c) => c.id === cardId);
  if (!card) return { allowed: false, reason: 'NOT_FOUND' };

  const targetCol = state.columns.find((c) => c.id === targetColumnId);
  if (!targetCol) return { allowed: false, reason: 'INVALID_COLUMN' };

  if (card.columnId !== targetColumnId) {
    const sourceCol = state.columns.find((c) => c.id === card.columnId);
    if (
      sourceCol?.allowedTransitions &&
      sourceCol.allowedTransitions.length > 0 &&
      !sourceCol.allowedTransitions.includes(targetColumnId)
    ) {
      return { allowed: false, reason: 'TRANSITION_BLOCKED' };
    }
    if (enforceWipLimit && typeof targetCol.wipLimit === 'number' && targetCol.wipLimit >= 1) {
      const currentCount = getKanbanColumnCards(state, targetColumnId).length;
      if (currentCount >= targetCol.wipLimit) {
        return { allowed: false, reason: 'WIP_LIMIT_REACHED' };
      }
    }
  }

  return { allowed: true, reason: 'OK' };
}

/**
 * Moves a card within or across columns, returning a new state snapshot and move metadata.
 */
export function moveKanbanCard(
  state: UiKanbanState,
  cardId: string,
  targetColumnId: string,
  targetIndex?: number,
  enforceWipLimit = state.enforceWipLimit,
): UiKanbanMoveResult {
  const check = canMoveKanbanCard(state, cardId, targetColumnId, enforceWipLimit);
  if (!check.allowed) {
    return { state, moved: false, reason: check.reason };
  }

  const card = state.cards.find((c) => c.id === cardId)!;
  const fromColumnId = card.columnId;
  const sourceCards = getKanbanColumnCards(state, fromColumnId);
  const fromIndex = sourceCards.findIndex((c) => c.id === cardId);

  const remaining = state.cards.filter((c) => c.id !== cardId);
  const targetSiblings = remaining.filter((c) => c.columnId === targetColumnId);
  const toIndex =
    targetIndex === undefined
      ? targetSiblings.length
      : Math.max(0, Math.min(targetIndex, targetSiblings.length));

  if (fromColumnId === targetColumnId && fromIndex === toIndex) {
    return {
      state,
      moved: false,
      reason: 'SAME_POSITION',
      fromColumnId,
      toColumnId: targetColumnId,
      fromIndex,
      toIndex,
    };
  }

  const updatedCard: UiKanbanCardSpec = { ...cloneCard(card), columnId: targetColumnId };
  const nextTargetCards = [...targetSiblings];
  nextTargetCards.splice(toIndex, 0, updatedCard);

  const otherCards = remaining.filter((c) => c.columnId !== targetColumnId);
  const nextCardsByCol = new Map<string, UiKanbanCardSpec[]>();
  for (const col of state.columns) {
    nextCardsByCol.set(
      col.id,
      col.id === targetColumnId
        ? nextTargetCards
        : otherCards.filter((c) => c.columnId === col.id).map(cloneCard),
    );
  }

  const orderedCards: UiKanbanCardSpec[] = [];
  for (const col of state.columns) {
    const list = nextCardsByCol.get(col.id);
    if (list) orderedCards.push(...list);
  }

  return {
    state: {
      columns: state.columns.map(cloneColumn),
      cards: orderedCards,
      enforceWipLimit: state.enforceWipLimit,
    },
    moved: true,
    reason: 'OK',
    fromColumnId,
    toColumnId: targetColumnId,
    fromIndex,
    toIndex,
  };
}

/**
 * Toggles collapsed state on a Kanban column.
 */
export function toggleKanbanColumnCollapse(state: UiKanbanState, columnId: string): UiKanbanState {
  return {
    ...state,
    columns: state.columns.map((col) =>
      col.id === columnId ? { ...cloneColumn(col), collapsed: !col.collapsed } : cloneColumn(col),
    ),
    cards: state.cards.map(cloneCard),
  };
}

/**
 * Bounded undo/redo stack for Kanban board mutations.
 */
export class KanbanHistoryStack {
  private readonly maxEntries: number;
  private past: UiKanbanState[] = [];
  private future: UiKanbanState[] = [];

  constructor(maxEntries = 50) {
    this.maxEntries = Math.max(1, maxEntries);
  }

  push(snapshot: UiKanbanState): void {
    this.past.push(cloneKanbanState(snapshot));
    if (this.past.length > this.maxEntries) {
      this.past.shift();
    }
    this.future = [];
  }

  canUndo(): boolean {
    return this.past.length > 0;
  }

  canRedo(): boolean {
    return this.future.length > 0;
  }

  undo(current: UiKanbanState): UiKanbanState | null {
    const prev = this.past.pop();
    if (!prev) return null;
    this.future.push(cloneKanbanState(current));
    return cloneKanbanState(prev);
  }

  redo(current: UiKanbanState): UiKanbanState | null {
    const next = this.future.pop();
    if (!next) return null;
    this.past.push(cloneKanbanState(current));
    return cloneKanbanState(next);
  }

  clear(): void {
    this.past = [];
    this.future = [];
  }
}
