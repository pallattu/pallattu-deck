import { safeHref } from './html.js';
import type {
  UiActionSpec,
  UiBadgeSpec,
  UiCalloutSpec,
  UiCardGridSpec,
  UiCardSpec,
  UiEmptyStateSpec,
  UiStatStripSpec,
  UiValidationIssue,
  UiValidationResult,
} from './types.js';

const TONES = new Set(['neutral', 'accent', 'info', 'success', 'warning', 'danger']);
const BADGE_VARIANTS = new Set(['subtle', 'solid', 'outline']);
const BADGE_ICONS = new Set(['check', 'info', 'warning', 'error', 'clock', 'dot']);
const EMPTY_ICONS = new Set(['inbox', 'search', 'folder', 'shield', 'calendar', 'board']);
const ACTION_VARIANTS = new Set(['primary', 'secondary', 'ghost', 'danger']);
const CALLOUT_ROLES = new Set(['status', 'alert', 'note']);
const DELTA_DIRECTIONS = new Set(['up', 'down', 'flat']);
const THEMES = new Set(['light', 'dark']);
const DIRS = new Set(['ltr', 'rtl']);

function isRecord(val: unknown): val is Record<string, unknown> {
  return Boolean(val) && typeof val === 'object' && !Array.isArray(val);
}

function pushIssue(issues: UiValidationIssue[], path: string, code: string, message: string): void {
  issues.push({ path, code, message });
}

function checkNonEmptyString(
  val: unknown,
  path: string,
  issues: UiValidationIssue[],
  label: string,
): void {
  if (typeof val !== 'string' || !val.trim()) {
    pushIssue(issues, path, 'REQUIRED_STRING', `${label} must be a non-empty string.`);
  }
}

function checkOptionalEnum(
  val: unknown,
  allowed: Set<string>,
  path: string,
  issues: UiValidationIssue[],
): void {
  if (val === undefined) return;
  if (typeof val !== 'string' || !allowed.has(val)) {
    pushIssue(issues, path, 'INVALID_ENUM', `Invalid value at "${path}".`);
  }
}

function checkOptionalUrl(val: unknown, path: string, issues: UiValidationIssue[]): void {
  if (val === undefined) return;
  if (safeHref(val) === null) {
    pushIssue(issues, path, 'UNSAFE_URL', `Unsafe or invalid URL at "${path}".`);
  }
}

function checkActionInto(spec: unknown, path: string, issues: UiValidationIssue[]): void {
  if (!isRecord(spec)) {
    pushIssue(issues, path, 'INVALID_OBJECT', 'Action spec must be an object.');
    return;
  }
  checkNonEmptyString(spec.label, `${path}.label`, issues, 'Action label');
  checkOptionalUrl(spec.href, `${path}.href`, issues);
  checkOptionalUrl(spec.formAction, `${path}.formAction`, issues);
  if (spec.formMethod !== undefined && spec.formMethod !== 'get' && spec.formMethod !== 'post') {
    pushIssue(issues, `${path}.formMethod`, 'INVALID_ENUM', 'formMethod must be "get" or "post".');
  }
  checkOptionalEnum(spec.variant, ACTION_VARIANTS, `${path}.variant`, issues);
}

function checkBadgeInto(spec: unknown, path: string, issues: UiValidationIssue[]): void {
  if (!isRecord(spec)) {
    pushIssue(issues, path, 'INVALID_OBJECT', 'Badge spec must be an object.');
    return;
  }
  checkNonEmptyString(spec.label, `${path}.label`, issues, 'Badge label');
  checkOptionalEnum(spec.tone, TONES, `${path}.tone`, issues);
  checkOptionalEnum(spec.variant, BADGE_VARIANTS, `${path}.variant`, issues);
  checkOptionalEnum(spec.icon, BADGE_ICONS, `${path}.icon`, issues);
  if (spec.size !== undefined && spec.size !== 'sm' && spec.size !== 'md') {
    pushIssue(issues, `${path}.size`, 'INVALID_ENUM', 'Badge size must be "sm" or "md".');
  }
}

function checkEmptyStateInto(spec: unknown, path: string, issues: UiValidationIssue[]): void {
  if (!isRecord(spec)) {
    pushIssue(issues, path, 'INVALID_OBJECT', 'EmptyState spec must be an object.');
    return;
  }
  checkNonEmptyString(spec.title, `${path}.title`, issues, 'EmptyState title');
  checkOptionalEnum(spec.icon, EMPTY_ICONS, `${path}.icon`, issues);
  checkOptionalEnum(spec.theme, THEMES, `${path}.theme`, issues);
  checkOptionalEnum(spec.dir, DIRS, `${path}.dir`, issues);
  if (spec.primaryAction !== undefined) {
    checkActionInto(spec.primaryAction, `${path}.primaryAction`, issues);
  }
  if (spec.secondaryAction !== undefined) {
    checkActionInto(spec.secondaryAction, `${path}.secondaryAction`, issues);
  }
}

function checkCardInto(spec: unknown, path: string, issues: UiValidationIssue[]): void {
  if (!isRecord(spec)) {
    pushIssue(issues, path, 'INVALID_OBJECT', 'Card spec must be an object.');
    return;
  }
  checkNonEmptyString(spec.title, `${path}.title`, issues, 'Card title');
  checkOptionalUrl(spec.href, `${path}.href`, issues);
  checkOptionalEnum(spec.tone, TONES, `${path}.tone`, issues);
  if (spec.badge !== undefined) {
    checkBadgeInto(spec.badge, `${path}.badge`, issues);
  }
  if (spec.meta !== undefined) {
    if (!Array.isArray(spec.meta)) {
      pushIssue(issues, `${path}.meta`, 'INVALID_ARRAY', 'Card meta must be an array.');
    } else {
      spec.meta.forEach((item, idx) => {
        if (!isRecord(item)) {
          pushIssue(issues, `${path}.meta[${idx}]`, 'INVALID_OBJECT', 'Card meta item must be an object.');
          return;
        }
        checkNonEmptyString(item.label, `${path}.meta[${idx}].label`, issues, 'Meta label');
        checkNonEmptyString(item.value, `${path}.meta[${idx}].value`, issues, 'Meta value');
        checkOptionalEnum(item.tone, TONES, `${path}.meta[${idx}].tone`, issues);
      });
    }
  }
  if (spec.actions !== undefined) {
    if (!Array.isArray(spec.actions)) {
      pushIssue(issues, `${path}.actions`, 'INVALID_ARRAY', 'Card actions must be an array.');
    } else {
      spec.actions.forEach((action, idx) => {
        checkActionInto(action, `${path}.actions[${idx}]`, issues);
      });
    }
  }
}

function result(issues: UiValidationIssue[]): UiValidationResult {
  return { valid: issues.length === 0, issues };
}

export function validateActionSpec(spec: UiActionSpec): UiValidationResult {
  const issues: UiValidationIssue[] = [];
  checkActionInto(spec, 'action', issues);
  return result(issues);
}

export function validateBadgeSpec(spec: UiBadgeSpec): UiValidationResult {
  const issues: UiValidationIssue[] = [];
  checkBadgeInto(spec, 'badge', issues);
  return result(issues);
}

export function validateCalloutSpec(spec: UiCalloutSpec): UiValidationResult {
  const issues: UiValidationIssue[] = [];
  if (!isRecord(spec)) {
    pushIssue(issues, 'callout', 'INVALID_OBJECT', 'Callout spec must be an object.');
    return result(issues);
  }
  checkNonEmptyString(spec.body, 'callout.body', issues, 'Callout body');
  checkOptionalEnum(spec.tone, TONES, 'callout.tone', issues);
  checkOptionalEnum(spec.role, CALLOUT_ROLES, 'callout.role', issues);
  checkOptionalEnum(spec.theme, THEMES, 'callout.theme', issues);
  checkOptionalEnum(spec.dir, DIRS, 'callout.dir', issues);
  if (spec.action !== undefined) {
    checkActionInto(spec.action, 'callout.action', issues);
  }
  return result(issues);
}

export function validateStatStripSpec(spec: UiStatStripSpec): UiValidationResult {
  const issues: UiValidationIssue[] = [];
  if (!isRecord(spec)) {
    pushIssue(issues, 'statStrip', 'INVALID_OBJECT', 'StatStrip spec must be an object.');
    return result(issues);
  }
  checkOptionalEnum(spec.theme, THEMES, 'statStrip.theme', issues);
  checkOptionalEnum(spec.dir, DIRS, 'statStrip.dir', issues);
  if (spec.columns !== undefined) {
    if (typeof spec.columns !== 'number' || !Number.isFinite(spec.columns) || spec.columns < 1 || !Number.isInteger(spec.columns)) {
      pushIssue(issues, 'statStrip.columns', 'INVALID_NUMBER', 'columns must be a positive integer.');
    }
  }
  if (!Array.isArray(spec.items)) {
    pushIssue(issues, 'statStrip.items', 'INVALID_ARRAY', 'items must be an array.');
  } else {
    spec.items.forEach((item, idx) => {
      if (!isRecord(item)) {
        pushIssue(issues, `statStrip.items[${idx}]`, 'INVALID_OBJECT', 'Stat item must be an object.');
        return;
      }
      checkNonEmptyString(item.label, `statStrip.items[${idx}].label`, issues, 'Stat label');
      checkNonEmptyString(item.value, `statStrip.items[${idx}].value`, issues, 'Stat value');
      checkOptionalEnum(item.deltaDirection, DELTA_DIRECTIONS, `statStrip.items[${idx}].deltaDirection`, issues);
      checkOptionalEnum(item.tone, TONES, `statStrip.items[${idx}].tone`, issues);
      checkOptionalUrl(item.href, `statStrip.items[${idx}].href`, issues);
    });
  }
  return result(issues);
}

export function validateEmptyStateSpec(spec: UiEmptyStateSpec): UiValidationResult {
  const issues: UiValidationIssue[] = [];
  checkEmptyStateInto(spec, 'emptyState', issues);
  return result(issues);
}

export function validateCardSpec(spec: UiCardSpec): UiValidationResult {
  const issues: UiValidationIssue[] = [];
  checkCardInto(spec, 'card', issues);
  return result(issues);
}

export function validateCardGridSpec(spec: UiCardGridSpec): UiValidationResult {
  const issues: UiValidationIssue[] = [];
  if (!isRecord(spec)) {
    pushIssue(issues, 'cardGrid', 'INVALID_OBJECT', 'CardGrid spec must be an object.');
    return result(issues);
  }
  checkOptionalEnum(spec.theme, THEMES, 'cardGrid.theme', issues);
  checkOptionalEnum(spec.dir, DIRS, 'cardGrid.dir', issues);
  if (spec.columns !== undefined) {
    if (typeof spec.columns !== 'number' || !Number.isFinite(spec.columns) || spec.columns < 1 || !Number.isInteger(spec.columns)) {
      pushIssue(issues, 'cardGrid.columns', 'INVALID_NUMBER', 'columns must be a positive integer.');
    }
  }
  if (spec.minColumnWidth !== undefined) {
    if (typeof spec.minColumnWidth !== 'number' || !Number.isFinite(spec.minColumnWidth) || spec.minColumnWidth < 120) {
      pushIssue(issues, 'cardGrid.minColumnWidth', 'INVALID_NUMBER', 'minColumnWidth must be a finite number >= 120.');
    }
  }
  if (!Array.isArray(spec.cards)) {
    pushIssue(issues, 'cardGrid.cards', 'INVALID_ARRAY', 'cards must be an array.');
  } else {
    spec.cards.forEach((card, idx) => {
      checkCardInto(card, `cardGrid.cards[${idx}]`, issues);
    });
  }
  if (spec.emptyState !== undefined) {
    checkEmptyStateInto(spec.emptyState, 'cardGrid.emptyState', issues);
  }
  return result(issues);
}
