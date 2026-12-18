import { safeHref } from './html.js';
import type {
  UiActionSpec,
  UiAvatarGroupSpec,
  UiAvatarSpec,
  UiBadgeSpec,
  UiBannerSpec,
  UiCalloutSpec,
  UiCardGridSpec,
  UiCardSpec,
  UiCodeSnippetSpec,
  UiDescriptionListSpec,
  UiDividerSpec,
  UiEmptyStateSpec,
  UiKbdSpec,
  UiProgressSpec,
  UiSkeletonSpec,
  UiStatStripSpec,
  UiSwitchSpec,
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

const SKELETON_VARIANTS = new Set(['text', 'card', 'chart', 'table-row']);
const PROGRESS_VARIANTS = new Set(['linear', 'circular']);
const AVATAR_SIZES = new Set(['sm', 'md', 'lg']);
const AVATAR_STATUSES = new Set(['online', 'away', 'busy', 'offline']);

export function validateSkeletonSpec(spec: UiSkeletonSpec): UiValidationResult {
  const issues: UiValidationIssue[] = [];
  if (!isRecord(spec)) {
    pushIssue(issues, 'skeleton', 'INVALID_OBJECT', 'Skeleton spec must be an object.');
    return result(issues);
  }
  checkOptionalEnum(spec.variant, SKELETON_VARIANTS, 'skeleton.variant', issues);
  checkOptionalEnum(spec.theme, THEMES, 'skeleton.theme', issues);
  checkOptionalEnum(spec.dir, DIRS, 'skeleton.dir', issues);
  for (const key of ['lines', 'rows', 'columns'] as const) {
    const val = spec[key];
    if (val !== undefined && (typeof val !== 'number' || !Number.isInteger(val) || val < 1)) {
      pushIssue(issues, `skeleton.${key}`, 'INVALID_NUMBER', `${key} must be a positive integer.`);
    }
  }
  return result(issues);
}

export function validateProgressSpec(spec: UiProgressSpec): UiValidationResult {
  const issues: UiValidationIssue[] = [];
  if (!isRecord(spec)) {
    pushIssue(issues, 'progress', 'INVALID_OBJECT', 'Progress spec must be an object.');
    return result(issues);
  }
  checkOptionalEnum(spec.variant, PROGRESS_VARIANTS, 'progress.variant', issues);
  checkOptionalEnum(spec.tone, TONES, 'progress.tone', issues);
  checkOptionalEnum(spec.theme, THEMES, 'progress.theme', issues);
  checkOptionalEnum(spec.dir, DIRS, 'progress.dir', issues);
  if (spec.max !== undefined && (typeof spec.max !== 'number' || !Number.isFinite(spec.max) || spec.max <= 0)) {
    pushIssue(issues, 'progress.max', 'INVALID_NUMBER', 'max must be a positive finite number.');
  }
  if (spec.value !== undefined && (typeof spec.value !== 'number' || !Number.isFinite(spec.value) || spec.value < 0)) {
    pushIssue(issues, 'progress.value', 'INVALID_NUMBER', 'value must be a non-negative finite number.');
  }
  return result(issues);
}

function checkAvatarInto(spec: unknown, path: string, issues: UiValidationIssue[]): void {
  if (!isRecord(spec)) {
    pushIssue(issues, path, 'INVALID_OBJECT', 'Avatar spec must be an object.');
    return;
  }
  checkNonEmptyString(spec.name, `${path}.name`, issues, 'Avatar name');
  checkOptionalUrl(spec.src, `${path}.src`, issues);
  checkOptionalEnum(spec.size, AVATAR_SIZES, `${path}.size`, issues);
  checkOptionalEnum(spec.status, AVATAR_STATUSES, `${path}.status`, issues);
  checkOptionalEnum(spec.tone, TONES, `${path}.tone`, issues);
  checkOptionalEnum(spec.theme, THEMES, `${path}.theme`, issues);
  checkOptionalEnum(spec.dir, DIRS, `${path}.dir`, issues);
}

export function validateAvatarSpec(spec: UiAvatarSpec): UiValidationResult {
  const issues: UiValidationIssue[] = [];
  checkAvatarInto(spec, 'avatar', issues);
  return result(issues);
}

export function validateAvatarGroupSpec(spec: UiAvatarGroupSpec): UiValidationResult {
  const issues: UiValidationIssue[] = [];
  if (!isRecord(spec)) {
    pushIssue(issues, 'avatarGroup', 'INVALID_OBJECT', 'AvatarGroup spec must be an object.');
    return result(issues);
  }
  checkOptionalEnum(spec.size, AVATAR_SIZES, 'avatarGroup.size', issues);
  checkOptionalEnum(spec.theme, THEMES, 'avatarGroup.theme', issues);
  checkOptionalEnum(spec.dir, DIRS, 'avatarGroup.dir', issues);
  if (spec.max !== undefined && (typeof spec.max !== 'number' || !Number.isInteger(spec.max) || spec.max < 1)) {
    pushIssue(issues, 'avatarGroup.max', 'INVALID_NUMBER', 'max must be a positive integer.');
  }
  if (!Array.isArray(spec.avatars)) {
    pushIssue(issues, 'avatarGroup.avatars', 'INVALID_ARRAY', 'avatars must be an array.');
  } else {
    spec.avatars.forEach((item, idx) => checkAvatarInto(item, `avatarGroup.avatars[${idx}]`, issues));
  }
  return result(issues);
}

export function validateSwitchSpec(spec: UiSwitchSpec): UiValidationResult {
  const issues: UiValidationIssue[] = [];
  if (!isRecord(spec)) {
    pushIssue(issues, 'switch', 'INVALID_OBJECT', 'Switch spec must be an object.');
    return result(issues);
  }
  checkNonEmptyString(spec.label, 'switch.label', issues, 'Switch label');
  checkOptionalEnum(spec.theme, THEMES, 'switch.theme', issues);
  checkOptionalEnum(spec.dir, DIRS, 'switch.dir', issues);
  return result(issues);
}

export function validateDescriptionListSpec(spec: UiDescriptionListSpec): UiValidationResult {
  const issues: UiValidationIssue[] = [];
  if (!isRecord(spec)) {
    pushIssue(issues, 'descriptionList', 'INVALID_OBJECT', 'DescriptionList spec must be an object.');
    return result(issues);
  }
  checkOptionalEnum(spec.theme, THEMES, 'descriptionList.theme', issues);
  checkOptionalEnum(spec.dir, DIRS, 'descriptionList.dir', issues);
  if (spec.columns !== undefined && spec.columns !== 1 && spec.columns !== 2 && spec.columns !== 3) {
    pushIssue(issues, 'descriptionList.columns', 'INVALID_ENUM', 'columns must be 1, 2, or 3.');
  }
  if (!Array.isArray(spec.items)) {
    pushIssue(issues, 'descriptionList.items', 'INVALID_ARRAY', 'items must be an array.');
  } else {
    spec.items.forEach((item, idx) => {
      if (!isRecord(item)) {
        pushIssue(issues, `descriptionList.items[${idx}]`, 'INVALID_OBJECT', 'Item must be an object.');
        return;
      }
      checkNonEmptyString(item.term, `descriptionList.items[${idx}].term`, issues, 'Term');
      if (typeof item.description !== 'string') {
        pushIssue(issues, `descriptionList.items[${idx}].description`, 'REQUIRED_STRING', 'Description must be a string.');
      }
      checkOptionalEnum(item.tone, TONES, `descriptionList.items[${idx}].tone`, issues);
    });
  }
  return result(issues);
}

export function validateCodeSnippetSpec(spec: UiCodeSnippetSpec): UiValidationResult {
  const issues: UiValidationIssue[] = [];
  if (!isRecord(spec)) {
    pushIssue(issues, 'codeSnippet', 'INVALID_OBJECT', 'CodeSnippet spec must be an object.');
    return result(issues);
  }
  if (typeof spec.code !== 'string') {
    pushIssue(issues, 'codeSnippet.code', 'REQUIRED_STRING', 'code must be a string.');
  }
  checkOptionalEnum(spec.theme, THEMES, 'codeSnippet.theme', issues);
  checkOptionalEnum(spec.dir, DIRS, 'codeSnippet.dir', issues);
  return result(issues);
}

const DIVIDER_ORIENTATIONS = new Set(['horizontal', 'vertical']);
const DIVIDER_ALIGNMENTS = new Set(['start', 'center', 'end']);

export function validateKbdSpec(spec: UiKbdSpec): UiValidationResult {
  const issues: UiValidationIssue[] = [];
  if (!isRecord(spec)) {
    pushIssue(issues, 'kbd', 'INVALID_OBJECT', 'Kbd spec must be an object.');
    return result(issues);
  }
  if (!Array.isArray(spec.keys) || spec.keys.length === 0) {
    pushIssue(issues, 'kbd.keys', 'REQUIRED_ARRAY', 'Kbd keys must be a non-empty array.');
  } else {
    spec.keys.forEach((key, idx) => checkNonEmptyString(key, `kbd.keys[${idx}]`, issues, 'Key label'));
  }
  if (spec.size !== undefined && spec.size !== 'sm' && spec.size !== 'md') {
    pushIssue(issues, 'kbd.size', 'INVALID_ENUM', 'size must be "sm" or "md".');
  }
  checkOptionalEnum(spec.theme, THEMES, 'kbd.theme', issues);
  checkOptionalEnum(spec.dir, DIRS, 'kbd.dir', issues);
  return result(issues);
}

export function validateDividerSpec(spec: UiDividerSpec): UiValidationResult {
  const issues: UiValidationIssue[] = [];
  if (!isRecord(spec)) {
    pushIssue(issues, 'divider', 'INVALID_OBJECT', 'Divider spec must be an object.');
    return result(issues);
  }
  checkOptionalEnum(spec.orientation, DIVIDER_ORIENTATIONS, 'divider.orientation', issues);
  checkOptionalEnum(spec.align, DIVIDER_ALIGNMENTS, 'divider.align', issues);
  checkOptionalEnum(spec.theme, THEMES, 'divider.theme', issues);
  checkOptionalEnum(spec.dir, DIRS, 'divider.dir', issues);
  return result(issues);
}

export function validateBannerSpec(spec: UiBannerSpec): UiValidationResult {
  const issues: UiValidationIssue[] = [];
  if (!isRecord(spec)) {
    pushIssue(issues, 'banner', 'INVALID_OBJECT', 'Banner spec must be an object.');
    return result(issues);
  }
  checkNonEmptyString(spec.message, 'banner.message', issues, 'Banner message');
  checkOptionalEnum(spec.tone, TONES, 'banner.tone', issues);
  checkOptionalEnum(spec.theme, THEMES, 'banner.theme', issues);
  checkOptionalEnum(spec.dir, DIRS, 'banner.dir', issues);
  if (spec.action !== undefined) {
    checkActionInto(spec.action, 'banner.action', issues);
  }
  return result(issues);
}
