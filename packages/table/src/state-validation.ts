import type { ResolvedTableMessages } from './messages.js';
import type {
  TableCalculatedColumn,
  TableColumnFilter,
  TableFilterExpression,
  TablePivotAggFunc,
  TableState,
} from './types.js';

export type TableStateValidationMode = 'restore' | 'patch';

export type TableStateValidationIssueCode =
  | 'INVALID_STATE_OBJECT'
  | 'MISSING_VERSION'
  | 'UNSUPPORTED_VERSION'
  | 'UNKNOWN_FIELD'
  | 'INVALID_WIDTH'
  | 'INVALID_FILTER'
  | 'INVALID_SORT'
  | 'INVALID_PIVOT'
  | 'INVALID_FIELD_TYPE'
  | 'INVALID_CALCULATED_COLUMN';

export interface TableStateValidationIssue {
  code: TableStateValidationIssueCode;
  path: string;
  message: string;
  field?: string;
}

export interface TableStateValidationContext {
  mode: TableStateValidationMode;
  baseColumnKeys?: ReadonlySet<string> | ReadonlyArray<string>;
  activeCalculatedColumnKeys?: ReadonlySet<string> | ReadonlyArray<string>;
  messages?: Pick<ResolvedTableMessages, 'unsupportedViewVersion' | 'missingViewField'>;
}

export interface TableStateValidationResult {
  valid: boolean;
  mode: TableStateValidationMode;
  issues: TableStateValidationIssue[];
  firstError: string | null;
}

const VALID_AGG_FUNCS = new Set<TablePivotAggFunc>([
  'sum',
  'avg',
  'min',
  'max',
  'count',
  'countDistinct',
]);

const TEXT_FILTER_OPS = new Set([
  'contains',
  'notContains',
  'eq',
  'notEquals',
  'startsWith',
  'endsWith',
  'blank',
  'notBlank',
]);

const NUMBER_FILTER_OPS = new Set([
  'eq',
  'neq',
  'gt',
  'gte',
  'lt',
  'lte',
  'between',
  'blank',
  'notBlank',
]);

const DATE_FILTER_OPS = new Set([
  'eq',
  'neq',
  'after',
  'before',
  'between',
  'blank',
  'notBlank',
]);

function isPlainRecord(val: unknown): val is Record<string, unknown> {
  if (typeof val !== 'object' || val === null || Array.isArray(val)) return false;
  const proto = Object.getPrototypeOf(val);
  return proto === Object.prototype || proto === null;
}

function addIssue(
  issues: TableStateValidationIssue[],
  code: TableStateValidationIssueCode,
  path: string,
  message: string,
  field?: string
): void {
  issues.push(field !== undefined ? { code, path, message, field } : { code, path, message });
}

function validateStringArray(
  val: unknown,
  path: string,
  issues: TableStateValidationIssue[]
): val is string[] {
  if (!Array.isArray(val)) {
    addIssue(issues, 'INVALID_FIELD_TYPE', path, `Expected "${path}" to be an array of strings.`);
    return false;
  }
  for (let i = 0; i < val.length; i++) {
    if (typeof val[i] !== 'string') {
      addIssue(issues, 'INVALID_FIELD_TYPE', `${path}[${i}]`, `Expected "${path}[${i}]" to be a string.`);
      return false;
    }
  }
  return true;
}

function validateColumnFilterValue(
  val: unknown,
  path: string,
  issues: TableStateValidationIssue[],
  seen: WeakSet<object>,
  depth = 0
): void {
  if (depth > 16) {
    addIssue(issues, 'INVALID_FILTER', path, `Column filter at "${path}" exceeds maximum nesting depth.`);
    return;
  }
  if (typeof val === 'string') return;
  if (!isPlainRecord(val)) {
    addIssue(issues, 'INVALID_FILTER', path, `Invalid column filter at "${path}".`);
    return;
  }
  if (seen.has(val)) {
    addIssue(issues, 'INVALID_FILTER', path, `Circular column filter reference at "${path}".`);
    return;
  }
  seen.add(val);

  const type = val.type;
  if (type === 'text') {
    if (typeof val.operator !== 'string' || !TEXT_FILTER_OPS.has(val.operator)) {
      addIssue(issues, 'INVALID_FILTER', `${path}.operator`, `Invalid text filter operator at "${path}".`);
    }
    if (val.value !== undefined && typeof val.value !== 'string') {
      addIssue(issues, 'INVALID_FILTER', `${path}.value`, `Expected string value at "${path}.value".`);
    }
    return;
  }
  if (type === 'number') {
    if (typeof val.operator !== 'string' || !NUMBER_FILTER_OPS.has(val.operator)) {
      addIssue(issues, 'INVALID_FILTER', `${path}.operator`, `Invalid number filter operator at "${path}".`);
      return;
    }
    if (val.operator === 'between') {
      if (val.value !== undefined) {
        if (
          !Array.isArray(val.value) ||
          val.value.length !== 2 ||
          val.value.some((n) => n !== null && (typeof n !== 'number' || !Number.isFinite(n)))
        ) {
          addIssue(issues, 'INVALID_FILTER', `${path}.value`, `Expected [min, max] finite numbers at "${path}.value".`);
        }
      }
    } else if (val.value !== undefined && (typeof val.value !== 'number' || !Number.isFinite(val.value))) {
      addIssue(issues, 'INVALID_FILTER', `${path}.value`, `Expected a finite number at "${path}.value".`);
    }
    return;
  }
  if (type === 'date') {
    if (typeof val.operator !== 'string' || !DATE_FILTER_OPS.has(val.operator)) {
      addIssue(issues, 'INVALID_FILTER', `${path}.operator`, `Invalid date filter operator at "${path}".`);
      return;
    }
    if (val.operator === 'between') {
      if (val.value !== undefined) {
        if (
          !Array.isArray(val.value) ||
          val.value.length !== 2 ||
          val.value.some((d) => d !== null && typeof d !== 'string')
        ) {
          addIssue(issues, 'INVALID_FILTER', `${path}.value`, `Expected [start, end] date strings at "${path}.value".`);
        }
      }
    } else if (val.value !== undefined && typeof val.value !== 'string') {
      addIssue(issues, 'INVALID_FILTER', `${path}.value`, `Expected string date value at "${path}.value".`);
    }
    return;
  }
  if (type === 'set') {
    if (!Array.isArray(val.values)) {
      addIssue(issues, 'INVALID_FILTER', `${path}.values`, `Expected values array at "${path}.values".`);
      return;
    }
    for (let i = 0; i < val.values.length; i++) {
      const item = val.values[i];
      if (typeof item !== 'string' && typeof item !== 'number' && typeof item !== 'boolean') {
        addIssue(
          issues,
          'INVALID_FILTER',
          `${path}.values[${i}]`,
          `Invalid set filter value at "${path}.values[${i}]".`
        );
      }
    }
    return;
  }
  if (type === 'and' || type === 'or') {
    if (!Array.isArray(val.conditions) || val.conditions.length === 0) {
      addIssue(issues, 'INVALID_FILTER', `${path}.conditions`, `Expected non-empty conditions array at "${path}".`);
      return;
    }
    for (let i = 0; i < val.conditions.length; i++) {
      validateColumnFilterValue(val.conditions[i], `${path}.conditions[${i}]`, issues, seen, depth + 1);
    }
    return;
  }
  addIssue(issues, 'INVALID_FILTER', path, `Unknown column filter type at "${path}".`);
}

function validateFilterExpressionNode(
  node: unknown,
  path: string,
  allowedKeys: ReadonlySet<string> | null,
  issues: TableStateValidationIssue[],
  missingFieldMsg: (field: string) => string,
  seen: WeakSet<object>,
  depth = 0
): void {
  if (depth > 32) {
    addIssue(issues, 'INVALID_FILTER', path, `Filter expression at "${path}" exceeds maximum nesting depth.`);
    return;
  }
  if (!isPlainRecord(node)) {
    addIssue(issues, 'INVALID_FILTER', path, `Invalid filter expression node at "${path}".`);
    return;
  }
  if (seen.has(node)) {
    addIssue(issues, 'INVALID_FILTER', path, `Circular filter expression reference at "${path}".`);
    return;
  }
  seen.add(node);

  if ('join' in node) {
    if (node.join !== 'and' && node.join !== 'or') {
      addIssue(issues, 'INVALID_FILTER', `${path}.join`, `Invalid filter join "${String(node.join)}" at "${path}".`);
    }
    if (!Array.isArray(node.conditions) || node.conditions.length === 0) {
      addIssue(
        issues,
        'INVALID_FILTER',
        `${path}.conditions`,
        `Expected non-empty filter conditions array at "${path}".`
      );
      return;
    }
    for (let i = 0; i < node.conditions.length; i++) {
      validateFilterExpressionNode(
        node.conditions[i],
        `${path}.conditions[${i}]`,
        allowedKeys,
        issues,
        missingFieldMsg,
        seen,
        depth + 1
      );
    }
    return;
  }

  const field = node.field;
  if (typeof field !== 'string' || !field) {
    addIssue(issues, 'INVALID_FILTER', `${path}.field`, `Filter condition at "${path}" is missing a field name.`);
  } else if (allowedKeys && !allowedKeys.has(field)) {
    addIssue(issues, 'UNKNOWN_FIELD', `${path}.field`, missingFieldMsg(field), field);
  }

  const op = node.operator;
  if (op === 'contains' || op === 'equals') {
    if (typeof node.value !== 'string') {
      addIssue(issues, 'INVALID_FILTER', `${path}.value`, `Filter operator "${op}" requires a string value.`);
    }
    return;
  }
  if (op === 'lt' || op === 'gt' || op === 'eq') {
    if (typeof node.value !== 'number' || !Number.isFinite(node.value)) {
      addIssue(issues, 'INVALID_FILTER', `${path}.value`, `Filter operator "${op}" requires a finite number value.`);
    }
    return;
  }
  addIssue(issues, 'INVALID_FILTER', `${path}.operator`, `Invalid filter operator "${String(op)}" at "${path}".`);
}

/**
 * Validates full snapshots (`mode: 'restore'`) and partial state patches (`mode: 'patch'`)
 * using shared rules for version, field references, column widths, and nested filters.
 */
export function validateTableState(
  input: unknown,
  context: TableStateValidationContext
): TableStateValidationResult {
  const issues: TableStateValidationIssue[] = [];
  const unsupportedMsg = context.messages?.unsupportedViewVersion ?? 'Unsupported saved view version.';
  const missingFieldMsg =
    context.messages?.missingViewField ?? ((field: string) => `Saved view requires missing field: ${field}`);

  if (!isPlainRecord(input)) {
    addIssue(issues, 'INVALID_STATE_OBJECT', '$', 'Table state must be a plain object.');
    return { valid: false, mode: context.mode, issues, firstError: issues[0]?.message ?? null };
  }

  // 1. Version check
  if (context.mode === 'restore') {
    if (!('version' in input) || input.version === undefined) {
      addIssue(issues, 'MISSING_VERSION', 'version', unsupportedMsg);
    } else if (input.version !== 1) {
      addIssue(issues, 'UNSUPPORTED_VERSION', 'version', unsupportedMsg);
    }
  } else if ('version' in input && input.version !== undefined && input.version !== 1) {
    addIssue(issues, 'UNSUPPORTED_VERSION', 'version', unsupportedMsg);
  }

  // 2. Calculated columns + allowed field set
  const patchCalcKeys: string[] = [];
  if ('calculatedColumns' in input && input.calculatedColumns !== undefined) {
    if (!Array.isArray(input.calculatedColumns)) {
      addIssue(
        issues,
        'INVALID_CALCULATED_COLUMN',
        'calculatedColumns',
        'Expected "calculatedColumns" to be an array.'
      );
    } else {
      for (let i = 0; i < input.calculatedColumns.length; i++) {
        const col = input.calculatedColumns[i];
        if (
          !isPlainRecord(col) ||
          typeof col.key !== 'string' ||
          col.key.trim() === '' ||
          typeof col.formula !== 'string'
        ) {
          addIssue(
            issues,
            'INVALID_CALCULATED_COLUMN',
            `calculatedColumns[${i}]`,
            `Calculated column at index ${i} must define a key and formula.`
          );
        } else {
          patchCalcKeys.push(col.key);
        }
      }
    }
  }

  let allowedKeys: Set<string> | null = null;
  if (context.baseColumnKeys) {
    allowedKeys = new Set(context.baseColumnKeys);
    if ('calculatedColumns' in input && Array.isArray(input.calculatedColumns)) {
      for (const key of patchCalcKeys) allowedKeys.add(key);
    } else if (context.mode === 'patch' && context.activeCalculatedColumnKeys) {
      for (const key of context.activeCalculatedColumnKeys) allowedKeys.add(key);
    }
  }

  // 3. Column widths
  if ('columnWidths' in input && input.columnWidths !== undefined) {
    if (!isPlainRecord(input.columnWidths)) {
      addIssue(issues, 'INVALID_WIDTH', 'columnWidths', 'Expected "columnWidths" to be an object.');
    } else {
      for (const [key, width] of Object.entries(input.columnWidths)) {
        if (typeof width !== 'number' || !Number.isFinite(width) || width <= 0) {
          addIssue(
            issues,
            'INVALID_WIDTH',
            `columnWidths.${key}`,
            `Column width for "${key}" must be a positive finite number.`,
            key
          );
        } else if (context.mode === 'restore' && allowedKeys && !allowedKeys.has(key)) {
          addIssue(issues, 'UNKNOWN_FIELD', `columnWidths.${key}`, missingFieldMsg(key), key);
        }
      }
    }
  }

  // 4. Pinned columns
  if ('pinnedColumns' in input && input.pinnedColumns !== undefined) {
    if (!isPlainRecord(input.pinnedColumns)) {
      addIssue(issues, 'INVALID_FIELD_TYPE', 'pinnedColumns', 'Expected "pinnedColumns" to be an object.');
    } else {
      for (const [key, pin] of Object.entries(input.pinnedColumns)) {
        if (pin !== 'left' && pin !== 'right') {
          addIssue(
            issues,
            'INVALID_FIELD_TYPE',
            `pinnedColumns.${key}`,
            `Pinned position for "${key}" must be "left" or "right".`,
            key
          );
        } else if (context.mode === 'restore' && allowedKeys && !allowedKeys.has(key)) {
          addIssue(issues, 'UNKNOWN_FIELD', `pinnedColumns.${key}`, missingFieldMsg(key), key);
        }
      }
    }
  }

  // 5. String arrays
  for (const field of [
    'columnOrder',
    'hiddenColumns',
    'pinnedRowKeys',
    'rowOrder',
    'selectedRowKeys',
    'excludedRowKeys',
    'collapsedGroups',
    'expandedGroups',
    'collapsedColumnGroups',
  ] as const) {
    if (field in input && input[field] !== undefined) {
      validateStringArray(input[field], field, issues);
    }
  }

  // 6. Scalar/enum fields
  if ('searchQuery' in input && input.searchQuery !== undefined && typeof input.searchQuery !== 'string') {
    addIssue(issues, 'INVALID_FIELD_TYPE', 'searchQuery', 'Expected "searchQuery" to be a string.');
  }
  if (
    'focusedRowKey' in input &&
    input.focusedRowKey !== undefined &&
    input.focusedRowKey !== null &&
    typeof input.focusedRowKey !== 'string'
  ) {
    addIssue(issues, 'INVALID_FIELD_TYPE', 'focusedRowKey', 'Expected "focusedRowKey" to be a string or null.');
  }
  if (
    'selectionMode' in input &&
    input.selectionMode !== undefined &&
    input.selectionMode !== 'explicit' &&
    input.selectionMode !== 'allMatching'
  ) {
    addIssue(
      issues,
      'INVALID_FIELD_TYPE',
      'selectionMode',
      'Expected "selectionMode" to be "explicit" or "allMatching".'
    );
  }

  // 7. Sorts
  if ('sorts' in input && input.sorts !== undefined) {
    if (!Array.isArray(input.sorts)) {
      addIssue(issues, 'INVALID_SORT', 'sorts', 'Expected "sorts" to be an array.');
    } else {
      for (let i = 0; i < input.sorts.length; i++) {
        const sort = input.sorts[i];
        if (
          !isPlainRecord(sort) ||
          typeof sort.key !== 'string' ||
          sort.key === '' ||
          (sort.direction !== 'asc' && sort.direction !== 'desc')
        ) {
          addIssue(issues, 'INVALID_SORT', `sorts[${i}]`, `Invalid sort entry at index ${i}.`);
        } else if (allowedKeys && !allowedKeys.has(sort.key)) {
          addIssue(issues, 'UNKNOWN_FIELD', `sorts[${i}].key`, missingFieldMsg(sort.key), sort.key);
        }
      }
    }
  }

  // 8. Column filters
  if ('columnFilters' in input && input.columnFilters !== undefined) {
    if (!isPlainRecord(input.columnFilters)) {
      addIssue(issues, 'INVALID_FILTER', 'columnFilters', 'Expected "columnFilters" to be an object.');
    } else {
      const seen = new WeakSet<object>();
      for (const [key, filterVal] of Object.entries(input.columnFilters)) {
        if (allowedKeys && !allowedKeys.has(key)) {
          addIssue(issues, 'UNKNOWN_FIELD', `columnFilters.${key}`, missingFieldMsg(key), key);
        }
        validateColumnFilterValue(filterVal, `columnFilters.${key}`, issues, seen);
      }
    }
  }

  // 9. Nested filter expression
  if ('filterExpression' in input && input.filterExpression !== undefined && input.filterExpression !== null) {
    validateFilterExpressionNode(
      input.filterExpression,
      'filterExpression',
      allowedKeys,
      issues,
      missingFieldMsg,
      new WeakSet<object>()
    );
  }

  // 10. Grouping
  if ('groupBy' in input && input.groupBy !== undefined && input.groupBy !== null) {
    if (typeof input.groupBy === 'string') {
      if (input.groupBy === '') {
        addIssue(issues, 'INVALID_FIELD_TYPE', 'groupBy', 'Expected "groupBy" field name to be non-empty.');
      } else if (allowedKeys && !allowedKeys.has(input.groupBy)) {
        addIssue(issues, 'UNKNOWN_FIELD', 'groupBy', missingFieldMsg(input.groupBy), input.groupBy);
      }
    } else if (Array.isArray(input.groupBy)) {
      for (let i = 0; i < input.groupBy.length; i++) {
        const key = input.groupBy[i];
        if (typeof key !== 'string' || key === '') {
          addIssue(issues, 'INVALID_FIELD_TYPE', `groupBy[${i}]`, `Invalid group field at index ${i}.`);
        } else if (allowedKeys && !allowedKeys.has(key)) {
          addIssue(issues, 'UNKNOWN_FIELD', `groupBy[${i}]`, missingFieldMsg(key), key);
        }
      }
    } else {
      addIssue(issues, 'INVALID_FIELD_TYPE', 'groupBy', 'Expected "groupBy" to be a string or string array.');
    }
  }

  // 11. Pivot config
  if ('pivot' in input && input.pivot !== undefined && input.pivot !== null) {
    const pivot = input.pivot;
    if (!isPlainRecord(pivot) || typeof pivot.enabled !== 'boolean') {
      addIssue(issues, 'INVALID_PIVOT', 'pivot', 'Invalid pivot configuration.');
    } else {
      for (const dimField of ['rowFields', 'columnFields'] as const) {
        const list = pivot[dimField];
        if (!Array.isArray(list)) {
          addIssue(issues, 'INVALID_PIVOT', `pivot.${dimField}`, `Expected "pivot.${dimField}" to be an array.`);
        } else {
          for (let i = 0; i < list.length; i++) {
            const k = list[i];
            if (typeof k !== 'string' || k === '') {
              addIssue(issues, 'INVALID_PIVOT', `pivot.${dimField}[${i}]`, `Invalid pivot field at "${dimField}[${i}]".`);
            } else if (allowedKeys && !allowedKeys.has(k)) {
              addIssue(issues, 'UNKNOWN_FIELD', `pivot.${dimField}[${i}]`, missingFieldMsg(k), k);
            }
          }
        }
      }
      if (!Array.isArray(pivot.values)) {
        addIssue(issues, 'INVALID_PIVOT', 'pivot.values', 'Expected "pivot.values" to be an array.');
      } else {
        for (let i = 0; i < pivot.values.length; i++) {
          const val = pivot.values[i];
          if (
            !isPlainRecord(val) ||
            typeof val.field !== 'string' ||
            val.field === '' ||
            typeof val.aggFunc !== 'string' ||
            !VALID_AGG_FUNCS.has(val.aggFunc as TablePivotAggFunc)
          ) {
            addIssue(issues, 'INVALID_PIVOT', `pivot.values[${i}]`, `Invalid pivot measure at index ${i}.`);
          } else if (allowedKeys && !allowedKeys.has(val.field)) {
            addIssue(issues, 'UNKNOWN_FIELD', `pivot.values[${i}].field`, missingFieldMsg(val.field), val.field);
          }
        }
      }
    }
  }

  return {
    valid: issues.length === 0,
    mode: context.mode,
    issues,
    firstError: issues[0]?.message ?? null,
  };
}

/** Normalizes a validated full snapshot into a complete TableState patch so omitted optional fields reset cleanly. */
export function normalizeRestoredTableState(
  state: TableState,
  defaults?: {
    calculatedColumns?: TableCalculatedColumn[];
    conditionalFormats?: TableState['conditionalFormats'];
    columnOrder?: string[];
  }
): TableState {
  const cloned = structuredClone(state);
  return {
    version: 1,
    sorts: cloned.sorts ?? [],
    searchQuery: cloned.searchQuery ?? '',
    columnFilters: cloned.columnFilters ?? {},
    filterExpression: cloned.filterExpression ?? null,
    columnOrder: cloned.columnOrder ?? defaults?.columnOrder ?? [],
    columnWidths: cloned.columnWidths ?? {},
    hiddenColumns: cloned.hiddenColumns ?? [],
    pinnedColumns: cloned.pinnedColumns ?? {},
    pinnedRowKeys: cloned.pinnedRowKeys ?? [],
    rowOrder: cloned.rowOrder ?? [],
    selectedRowKeys: cloned.selectedRowKeys ?? [],
    selectionMode: cloned.selectionMode ?? 'explicit',
    excludedRowKeys: cloned.excludedRowKeys ?? [],
    focusedRowKey: cloned.focusedRowKey ?? null,
    collapsedGroups: cloned.collapsedGroups ?? [],
    expandedGroups: cloned.expandedGroups ?? [],
    collapsedColumnGroups: cloned.collapsedColumnGroups ?? [],
    groupBy: cloned.groupBy ?? [],
    pivot: cloned.pivot ?? null,
    calculatedColumns: cloned.calculatedColumns ?? defaults?.calculatedColumns ?? [],
    conditionalFormats: cloned.conditionalFormats ?? defaults?.conditionalFormats ?? [],
  };
}

export type _EnsureFilterTypesUsed = TableFilterExpression | TableColumnFilter;
