import { cloneConfig } from './config.js';
import type {
  DeckConditionGroup,
  DeckConditionOperator,
  DeckConditionRule,
  DeckConfig,
  DeckParameterConfig,
  DeckParameterValue,
  QuerySpec,
  WidgetConditionalPresentation,
  WidgetConditionalTone,
  WidgetConfig,
  WidgetVisibilityRule,
} from './types.js';

export interface DeckParameterReference {
  parameterId: string;
  path: string;
  kind:
    | 'widgetVisibility'
    | 'widgetPresentation'
    | 'sectionVisibility'
    | 'widgetQuery'
    | 'widgetTemplate';
  targetId: string;
  targetLabel: string;
}

export interface RemoveParameterOptions {
  replaceWith?: string;
  cleanupReferences?: boolean;
}

export const PARAM_TOKEN_RE = /^\$param\.([A-Za-z0-9_-]+)$/;
const TEMPLATE_TOKEN_RE = /\{\{(param|paramLabel)\.([A-Za-z0-9_-]+)\}\}/g;
const EXPR_PARAM_RE = /(?<![A-Za-z0-9_])\$?param\.([A-Za-z0-9_-]+)(?![A-Za-z0-9_])/g;
const SAFE_EXPR_IDENT_RE = /^[A-Za-z_][A-Za-z0-9_.]*$/;

export function isParamToken(value: unknown): value is string {
  return typeof value === 'string' && PARAM_TOKEN_RE.test(value.trim());
}

export function extractParamTokenId(value: string): string | null {
  const match = PARAM_TOKEN_RE.exec(value.trim());
  return match ? match[1]! : null;
}

export function normalizeParameterOptions(
  param: DeckParameterConfig
): Array<{ value: DeckParameterValue; label: string }> {
  if (!param.allowedValues || param.allowedValues.length === 0) {
    return [];
  }
  return param.allowedValues.map((item) => {
    if (item !== null && typeof item === 'object' && 'value' in item) {
      return {
        value: item.value,
        label: item.label !== undefined && item.label !== '' ? item.label : String(item.value),
      };
    }
    return {
      value: item,
      label: String(item),
    };
  });
}

export function validateParameterValue(
  param: DeckParameterConfig,
  value: unknown
): { valid: true; value: DeckParameterValue } | { valid: false; error: string } {
  switch (param.type) {
    case 'string':
      if (typeof value !== 'string') {
        return { valid: false, error: `${param.label} must be a string.` };
      }
      break;
    case 'number':
      if (typeof value !== 'number' || !Number.isFinite(value)) {
        return { valid: false, error: `${param.label} must be a finite number.` };
      }
      if (param.min !== undefined && value < param.min) {
        return { valid: false, error: `${param.label} must be at least ${param.min}.` };
      }
      if (param.max !== undefined && value > param.max) {
        return { valid: false, error: `${param.label} must be at most ${param.max}.` };
      }
      break;
    case 'boolean':
      if (typeof value !== 'boolean') {
        return { valid: false, error: `${param.label} must be a boolean.` };
      }
      break;
    case 'date':
      if (typeof value !== 'string' || value.trim() === '' || Number.isNaN(Date.parse(value))) {
        return { valid: false, error: `${param.label} must be a valid date string.` };
      }
      break;
  }

  const options = normalizeParameterOptions(param);
  if (options.length > 0 && !options.some((opt) => opt.value === value)) {
    return {
      valid: false,
      error: `${param.label} must be one of the permitted values (${options.map((o) => o.label).join(', ')}).`,
    };
  }

  return { valid: true, value: value as DeckParameterValue };
}

export function resolveParameterValues(
  parameters: DeckParameterConfig[] | undefined,
  currentValues: Record<string, DeckParameterValue> | undefined
): Record<string, DeckParameterValue> {
  const resolved: Record<string, DeckParameterValue> = {};
  if (!parameters || parameters.length === 0) return resolved;

  for (const param of parameters) {
    const candidate = currentValues?.[param.id];
    if (candidate !== undefined) {
      const check = validateParameterValue(param, candidate);
      if (check.valid) {
        resolved[param.id] = check.value;
        continue;
      }
    }
    resolved[param.id] = param.defaultValue;
  }

  return resolved;
}

export function getParameterDisplayLabel(
  param: DeckParameterConfig | undefined,
  value: DeckParameterValue | undefined
): string {
  if (value === undefined) return '';
  if (param) {
    const options = normalizeParameterOptions(param);
    const matched = options.find((opt) => opt.value === value);
    if (matched) return matched.label;
  }
  return String(value);
}

export function interpolateParameterTemplate(
  text: string,
  parameters: DeckParameterConfig[] | undefined,
  values: Record<string, DeckParameterValue>
): string {
  if (!text.includes('{{')) return text;
  const paramMap = new Map<string, DeckParameterConfig>();
  if (parameters) {
    for (const p of parameters) paramMap.set(p.id, p);
  }
  return text.replace(TEMPLATE_TOKEN_RE, (full, kind: string, id: string) => {
    const val = values[id];
    if (val === undefined) return full;
    if (kind === 'paramLabel') {
      return getParameterDisplayLabel(paramMap.get(id), val);
    }
    return String(val);
  });
}

export function substituteExpressionParameters(
  expression: string,
  values: Record<string, DeckParameterValue>
): string {
  return expression.replace(EXPR_PARAM_RE, (full, id: string) => {
    const val = values[id];
    if (val === undefined) return full;
    if (typeof val === 'number') {
      return val < 0 ? `(${val})` : String(val);
    }
    if (typeof val === 'boolean') {
      return val ? '1' : '0';
    }
    if (SAFE_EXPR_IDENT_RE.test(val)) {
      return val;
    }
    throw new Error(
      `Parameter "${id}" value "${val}" cannot be substituted as an expression identifier.`
    );
  });
}

function isConditionGroup(rule: WidgetVisibilityRule): rule is DeckConditionGroup {
  return 'rules' in rule && Array.isArray(rule.rules);
}

function compareConditionValues(
  actual: DeckParameterValue | undefined,
  operator: DeckConditionOperator,
  expected: DeckParameterValue | DeckParameterValue[] | undefined
): boolean {
  if (operator === 'isTrue') return actual === true;
  if (operator === 'isFalse') return actual === false;
  if (actual === undefined) return false;

  if (operator === 'eq') return actual === expected;
  if (operator === 'neq') return actual !== expected;

  if (operator === 'in') {
    return Array.isArray(expected) && expected.includes(actual);
  }
  if (operator === 'notIn') {
    return !Array.isArray(expected) || !expected.includes(actual);
  }

  if (expected === undefined || Array.isArray(expected)) return false;

  if (typeof actual === 'number' && typeof expected === 'number') {
    if (operator === 'gt') return actual > expected;
    if (operator === 'gte') return actual >= expected;
    if (operator === 'lt') return actual < expected;
    if (operator === 'lte') return actual <= expected;
  }

  if (typeof actual === 'string' && typeof expected === 'string') {
    const leftTime = Date.parse(actual);
    const rightTime = Date.parse(expected);
    const leftVal = !Number.isNaN(leftTime) && !Number.isNaN(rightTime) ? leftTime : actual;
    const rightVal = !Number.isNaN(leftTime) && !Number.isNaN(rightTime) ? rightTime : expected;
    if (operator === 'gt') return leftVal > rightVal;
    if (operator === 'gte') return leftVal >= rightVal;
    if (operator === 'lt') return leftVal < rightVal;
    if (operator === 'lte') return leftVal <= rightVal;
  }

  return false;
}

function evaluateSingleCondition(
  rule: DeckConditionRule,
  values: Record<string, DeckParameterValue>
): boolean {
  return compareConditionValues(values[rule.parameterId], rule.operator, rule.value);
}

export function evaluateVisibilityRule(
  rule: WidgetVisibilityRule | undefined,
  values: Record<string, DeckParameterValue>
): boolean {
  if (!rule) return true;
  if (isConditionGroup(rule)) {
    if (rule.rules.length === 0) return true;
    const match = rule.match ?? 'and';
    return match === 'or'
      ? rule.rules.some((r) => evaluateSingleCondition(r, values))
      : rule.rules.every((r) => evaluateSingleCondition(r, values));
  }
  return evaluateSingleCondition(rule, values);
}

function resolveValueRecursively(
  value: unknown,
  parameters: DeckParameterConfig[] | undefined,
  values: Record<string, DeckParameterValue>
): unknown {
  if (typeof value === 'string') {
    const paramId = extractParamTokenId(value);
    if (paramId && values[paramId] !== undefined) {
      return values[paramId];
    }
    return interpolateParameterTemplate(value, parameters, values);
  }
  if (value === null || typeof value !== 'object' || value instanceof Date) {
    return value;
  }
  if (Array.isArray(value)) {
    return value.map((item) => resolveValueRecursively(item, parameters, values));
  }
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
    out[k] = resolveValueRecursively(v, parameters, values);
  }
  return out;
}

function resolveParamTokenOrKeep<T>(
  raw: T,
  values: Record<string, DeckParameterValue>
): T {
  if (typeof raw !== 'string') return raw;
  const id = extractParamTokenId(raw);
  if (!id || values[id] === undefined) return raw;
  return values[id] as unknown as T;
}

export function resolveQueryWithParameters(
  query: QuerySpec,
  values: Record<string, DeckParameterValue>
): QuerySpec {
  const next = cloneConfig(query);

  if (next.groupBy) {
    next.groupBy = next.groupBy.map((field) => String(resolveParamTokenOrKeep(field, values)));
  }

  if (next.aggregations) {
    next.aggregations = next.aggregations.map((agg) => ({
      ...agg,
      field: String(resolveParamTokenOrKeep(agg.field, values)),
      op: resolveParamTokenOrKeep(agg.op, values),
    }));
  }

  if (next.sort) {
    next.sort = next.sort.map((s) => ({
      ...s,
      field: String(resolveParamTokenOrKeep(s.field, values)),
    }));
  }

  if (next.filters) {
    next.filters = next.filters.map((f) => ({
      ...f,
      field: String(resolveParamTokenOrKeep(f.field, values)),
      value: Array.isArray(f.value)
        ? f.value.map((item) => resolveParamTokenOrKeep(item, values))
        : resolveParamTokenOrKeep(f.value, values),
    }));
  }

  if (next.postWindowFilters) {
    next.postWindowFilters = next.postWindowFilters.map((f) => ({
      ...f,
      field: String(resolveParamTokenOrKeep(f.field, values)),
      value: Array.isArray(f.value)
        ? f.value.map((item) => resolveParamTokenOrKeep(item, values))
        : resolveParamTokenOrKeep(f.value, values),
    }));
  }

  if (next.computedFields) {
    next.computedFields = next.computedFields.map((cf) => ({
      ...cf,
      ...(cf.left !== undefined ? { left: resolveParamTokenOrKeep(cf.left, values) } : {}),
      ...(cf.right !== undefined ? { right: resolveParamTokenOrKeep(cf.right, values) } : {}),
    }));
  }

  if (next.calculatedFields) {
    next.calculatedFields = next.calculatedFields.map((cf) => ({
      ...cf,
      expression: substituteExpressionParameters(cf.expression, values),
    }));
  }

  if (next.postCalculatedFields) {
    next.postCalculatedFields = next.postCalculatedFields.map((cf) => ({
      ...cf,
      expression: substituteExpressionParameters(cf.expression, values),
    }));
  }

  return next;
}

export function resolveWidgetWithParameters(
  widget: WidgetConfig,
  parameters: DeckParameterConfig[] | undefined,
  values: Record<string, DeckParameterValue>
): { widget: WidgetConfig; visible: boolean; tone: WidgetConditionalTone } {
  const visible = evaluateVisibilityRule(widget.visibleWhen, values);
  const cloned = cloneConfig(widget);

  let title = cloned.title;
  let options: Record<string, unknown> = cloned.options ? { ...cloned.options } : {};
  let tone: WidgetConditionalTone = 'default';

  if (cloned.conditionalPresentation) {
    for (const rule of cloned.conditionalPresentation) {
      if (!evaluateVisibilityRule(rule.when, values)) continue;
      if (rule.title !== undefined) {
        title = rule.title;
      }
      if (rule.options) {
        options = { ...options, ...cloneConfig(rule.options) };
      }
      if (rule.tone) {
        tone = rule.tone;
      }
    }
  }

  const resolvedTitle = interpolateParameterTemplate(title, parameters, values);
  const resolvedOptions = resolveValueRecursively(options, parameters, values) as Record<
    string,
    unknown
  >;
  const resolvedQuery = cloned.query
    ? resolveQueryWithParameters(cloned.query, values)
    : undefined;

  return {
    widget: {
      ...cloned,
      title: resolvedTitle,
      ...(cloned.options !== undefined || Object.keys(resolvedOptions).length > 0
        ? { options: resolvedOptions }
        : {}),
      ...(resolvedQuery !== undefined ? { query: resolvedQuery } : {}),
    },
    visible,
    tone,
  };
}

function collectTemplateParamIds(text: string): string[] {
  if (!text.includes('{{')) return [];
  const ids: string[] = [];
  const re = new RegExp(TEMPLATE_TOKEN_RE.source, 'g');
  let m: RegExpExecArray | null;
  while ((m = re.exec(text)) !== null) {
    if (m[2]) ids.push(m[2]);
  }
  return ids;
}

function collectExpressionParamIds(expression: string): string[] {
  const ids: string[] = [];
  const re = new RegExp(EXPR_PARAM_RE.source, 'g');
  let m: RegExpExecArray | null;
  while ((m = re.exec(expression)) !== null) {
    if (m[1]) ids.push(m[1]);
  }
  return ids;
}

function collectRuleRefs(
  rule: WidgetVisibilityRule | undefined,
  basePath: string,
  kind: 'widgetVisibility' | 'widgetPresentation' | 'sectionVisibility',
  targetId: string,
  targetLabel: string,
  out: DeckParameterReference[]
): void {
  if (!rule) return;
  if (isConditionGroup(rule)) {
    rule.rules.forEach((child, idx) => {
      out.push({
        parameterId: child.parameterId,
        path: `${basePath}.rules[${idx}].parameterId`,
        kind,
        targetId,
        targetLabel,
      });
    });
    return;
  }
  out.push({
    parameterId: rule.parameterId,
    path: `${basePath}.parameterId`,
    kind,
    targetId,
    targetLabel,
  });
}

function collectOptionRefs(
  value: unknown,
  path: string,
  targetId: string,
  targetLabel: string,
  out: DeckParameterReference[]
): void {
  if (typeof value === 'string') {
    const tokenId = extractParamTokenId(value);
    if (tokenId) {
      out.push({
        parameterId: tokenId,
        path,
        kind: 'widgetTemplate',
        targetId,
        targetLabel,
      });
    }
    for (const id of collectTemplateParamIds(value)) {
      out.push({
        parameterId: id,
        path,
        kind: 'widgetTemplate',
        targetId,
        targetLabel,
      });
    }
    return;
  }
  if (value === null || typeof value !== 'object' || value instanceof Date) return;
  if (Array.isArray(value)) {
    value.forEach((item, idx) =>
      collectOptionRefs(item, `${path}[${idx}]`, targetId, targetLabel, out)
    );
    return;
  }
  for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
    collectOptionRefs(v, `${path}.${k}`, targetId, targetLabel, out);
  }
}

/** Finds all references to dashboard parameters (or a single parameter ID) across a DeckConfig. */
export function findParameterReferences(
  config: DeckConfig,
  parameterId?: string
): DeckParameterReference[] {
  const refs: DeckParameterReference[] = [];

  (config.widgets ?? []).forEach((w, wIdx) => {
    const wPath = `widgets[${wIdx}]`;
    collectRuleRefs(w.visibleWhen, `${wPath}.visibleWhen`, 'widgetVisibility', w.id, w.title, refs);

    w.conditionalPresentation?.forEach((pres, pIdx) => {
      collectRuleRefs(
        pres.when,
        `${wPath}.conditionalPresentation[${pIdx}].when`,
        'widgetPresentation',
        w.id,
        w.title,
        refs
      );
    });

    for (const id of collectTemplateParamIds(w.title)) {
      refs.push({
        parameterId: id,
        path: `${wPath}.title`,
        kind: 'widgetTemplate',
        targetId: w.id,
        targetLabel: w.title,
      });
    }

    if (w.options) {
      collectOptionRefs(w.options, `${wPath}.options`, w.id, w.title, refs);
    }

    if (w.query) {
      const q = w.query;
      const qPath = `${wPath}.query`;
      const pushQ = (id: string | null, path: string) => {
        if (!id) return;
        refs.push({
          parameterId: id,
          path,
          kind: 'widgetQuery',
          targetId: w.id,
          targetLabel: w.title,
        });
      };

      q.groupBy?.forEach((f, i) => pushQ(extractParamTokenId(f), `${qPath}.groupBy[${i}]`));
      q.aggregations?.forEach((agg, i) => {
        pushQ(extractParamTokenId(agg.field), `${qPath}.aggregations[${i}].field`);
        if (typeof agg.op === 'string') {
          pushQ(extractParamTokenId(agg.op), `${qPath}.aggregations[${i}].op`);
        }
      });
      q.sort?.forEach((s, i) => pushQ(extractParamTokenId(s.field), `${qPath}.sort[${i}].field`));
      const scanFilters = (list: QuerySpec['filters'], listPath: string) => {
        list?.forEach((f, i) => {
          pushQ(extractParamTokenId(f.field), `${listPath}[${i}].field`);
          if (Array.isArray(f.value)) {
            f.value.forEach((v, j) => {
              if (typeof v === 'string') {
                pushQ(extractParamTokenId(v), `${listPath}[${i}].value[${j}]`);
              }
            });
          } else if (typeof f.value === 'string') {
            pushQ(extractParamTokenId(f.value), `${listPath}[${i}].value`);
          }
        });
      };
      scanFilters(q.filters, `${qPath}.filters`);
      scanFilters(q.postWindowFilters, `${qPath}.postWindowFilters`);
      q.computedFields?.forEach((cf, i) => {
        if (typeof cf.left === 'string') {
          pushQ(extractParamTokenId(cf.left), `${qPath}.computedFields[${i}].left`);
        }
        if (typeof cf.right === 'string') {
          pushQ(extractParamTokenId(cf.right), `${qPath}.computedFields[${i}].right`);
        }
      });
      q.calculatedFields?.forEach((cf, i) => {
        for (const id of collectExpressionParamIds(cf.expression)) {
          pushQ(id, `${qPath}.calculatedFields[${i}].expression`);
        }
      });
      q.postCalculatedFields?.forEach((cf, i) => {
        for (const id of collectExpressionParamIds(cf.expression)) {
          pushQ(id, `${qPath}.postCalculatedFields[${i}].expression`);
        }
      });
    }
  });

  (config.sections ?? []).forEach((s, sIdx) => {
    collectRuleRefs(
      s.visibleWhen,
      `sections[${sIdx}].visibleWhen`,
      'sectionVisibility',
      s.id,
      s.title,
      refs
    );
  });

  return parameterId ? refs.filter((r) => r.parameterId === parameterId) : refs;
}

function rewriteRuleParamId(
  rule: WidgetVisibilityRule,
  fromId: string,
  toId: string
): WidgetVisibilityRule {
  if (isConditionGroup(rule)) {
    return {
      ...rule,
      rules: rule.rules.map((r) =>
        r.parameterId === fromId ? { ...r, parameterId: toId } : r
      ),
    };
  }
  return rule.parameterId === fromId ? { ...rule, parameterId: toId } : rule;
}

function rewriteTemplateParamId(text: string, fromId: string, toId: string): string {
  const re = new RegExp(TEMPLATE_TOKEN_RE.source, 'g');
  return text.replace(re, (full, kind: string, id: string) =>
    id === fromId ? `{{${kind}.${toId}}}` : full
  );
}

function rewriteExpressionParamId(expr: string, fromId: string, toId: string): string {
  const re = new RegExp(EXPR_PARAM_RE.source, 'g');
  return expr.replace(re, (full, id: string) => {
    if (id !== fromId) return full;
    return full.startsWith('$param.') ? `$param.${toId}` : `param.${toId}`;
  });
}

function rewriteValueParamId(value: unknown, fromId: string, toId: string): unknown {
  if (typeof value === 'string') {
    const tokenId = extractParamTokenId(value);
    if (tokenId === fromId) return `$param.${toId}`;
    return rewriteTemplateParamId(value, fromId, toId);
  }
  if (value === null || typeof value !== 'object' || value instanceof Date) return value;
  if (Array.isArray(value)) {
    return value.map((item) => rewriteValueParamId(item, fromId, toId));
  }
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
    out[k] = rewriteValueParamId(v, fromId, toId);
  }
  return out;
}

function rewriteQueryParamId(query: QuerySpec, fromId: string, toId: string): QuerySpec {
  const next = cloneConfig(query);
  const swapToken = <T>(raw: T): T => {
    if (typeof raw !== 'string') return raw;
    return extractParamTokenId(raw) === fromId ? (`$param.${toId}` as unknown as T) : raw;
  };
  if (next.groupBy) next.groupBy = next.groupBy.map(swapToken);
  if (next.aggregations) {
    next.aggregations = next.aggregations.map((agg) => ({
      ...agg,
      field: swapToken(agg.field),
      op: swapToken(agg.op),
    }));
  }
  if (next.sort) next.sort = next.sort.map((s) => ({ ...s, field: swapToken(s.field) }));
  const swapFilters = (list: QuerySpec['filters']) =>
    list?.map((f) => ({
      ...f,
      field: swapToken(f.field),
      value: Array.isArray(f.value) ? f.value.map(swapToken) : swapToken(f.value),
    }));
  if (next.filters) next.filters = swapFilters(next.filters);
  if (next.postWindowFilters) next.postWindowFilters = swapFilters(next.postWindowFilters);
  if (next.computedFields) {
    next.computedFields = next.computedFields.map((cf) => ({
      ...cf,
      ...(cf.left !== undefined ? { left: swapToken(cf.left) } : {}),
      ...(cf.right !== undefined ? { right: swapToken(cf.right) } : {}),
    }));
  }
  if (next.calculatedFields) {
    next.calculatedFields = next.calculatedFields.map((cf) => ({
      ...cf,
      expression: rewriteExpressionParamId(cf.expression, fromId, toId),
    }));
  }
  if (next.postCalculatedFields) {
    next.postCalculatedFields = next.postCalculatedFields.map((cf) => ({
      ...cf,
      expression: rewriteExpressionParamId(cf.expression, fromId, toId),
    }));
  }
  return next;
}

/** Rewrites all references from one parameter ID to another across a DeckConfig. */
export function rewriteParameterReferences(
  config: DeckConfig,
  fromId: string,
  toId: string
): DeckConfig {
  const next = cloneConfig(config);
  next.widgets = next.widgets.map((w) => {
    const updated: WidgetConfig = {
      ...w,
      title: rewriteTemplateParamId(w.title, fromId, toId),
    };
    if (updated.visibleWhen) {
      updated.visibleWhen = rewriteRuleParamId(updated.visibleWhen, fromId, toId);
    }
    if (updated.conditionalPresentation) {
      updated.conditionalPresentation = updated.conditionalPresentation.map((pres) => ({
        ...pres,
        when: rewriteRuleParamId(pres.when, fromId, toId),
      }));
    }
    if (updated.options) {
      updated.options = rewriteValueParamId(updated.options, fromId, toId) as Record<
        string,
        unknown
      >;
    }
    if (updated.query) {
      updated.query = rewriteQueryParamId(updated.query, fromId, toId);
    }
    return updated;
  });
  if (next.sections) {
    next.sections = next.sections.map((s) =>
      s.visibleWhen
        ? { ...s, visibleWhen: rewriteRuleParamId(s.visibleWhen, fromId, toId) }
        : s
    );
  }
  return next;
}

function cleanupRuleParamId(
  rule: WidgetVisibilityRule,
  parameterId: string
): WidgetVisibilityRule | undefined {
  if (isConditionGroup(rule)) {
    const remaining = rule.rules.filter((r) => r.parameterId !== parameterId);
    if (remaining.length === 0) return undefined;
    return { ...rule, rules: remaining };
  }
  return rule.parameterId === parameterId ? undefined : rule;
}

function cleanupTemplateParamId(
  text: string,
  parameterId: string,
  replacement: string
): string {
  const re = new RegExp(TEMPLATE_TOKEN_RE.source, 'g');
  return text.replace(re, (full, _kind: string, id: string) =>
    id === parameterId ? replacement : full
  );
}

function cleanupOptionValue(
  value: unknown,
  parameterId: string,
  resolvedValue: DeckParameterValue | undefined
): unknown {
  if (typeof value === 'string') {
    if (extractParamTokenId(value) === parameterId) {
      return resolvedValue;
    }
    return cleanupTemplateParamId(
      value,
      parameterId,
      resolvedValue !== undefined ? String(resolvedValue) : ''
    );
  }
  if (value === null || typeof value !== 'object' || value instanceof Date) return value;
  if (Array.isArray(value)) {
    return value
      .map((item) => cleanupOptionValue(item, parameterId, resolvedValue))
      .filter((item) => item !== undefined);
  }
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
    const cleaned = cleanupOptionValue(v, parameterId, resolvedValue);
    if (cleaned !== undefined) {
      out[k] = cleaned;
    }
  }
  return out;
}

function cleanupQueryParamId(
  query: QuerySpec,
  parameterId: string,
  resolvedValue: DeckParameterValue | undefined
): QuerySpec {
  const next = cloneConfig(query);
  const subMap: Record<string, DeckParameterValue> =
    resolvedValue !== undefined ? { [parameterId]: resolvedValue } : {};

  if (next.groupBy) {
    const kept = next.groupBy.filter((f) => extractParamTokenId(f) !== parameterId);
    if (kept.length > 0) next.groupBy = kept;
    else delete next.groupBy;
  }
  if (next.sort) {
    const kept = next.sort.filter((s) => extractParamTokenId(s.field) !== parameterId);
    if (kept.length > 0) next.sort = kept;
    else delete next.sort;
  }
  const cleanFilters = (list: QuerySpec['filters']) => {
    if (!list) return undefined;
    const kept: NonNullable<QuerySpec['filters']> = [];
    for (const f of list) {
      if (extractParamTokenId(f.field) === parameterId) continue;
      if (Array.isArray(f.value)) {
        const nextVals = f.value.filter(
          (v) => !(typeof v === 'string' && extractParamTokenId(v) === parameterId)
        );
        if (nextVals.length === 0) continue;
        kept.push({ ...f, value: nextVals });
      } else if (typeof f.value === 'string' && extractParamTokenId(f.value) === parameterId) {
        continue;
      } else {
        kept.push(f);
      }
    }
    return kept.length > 0 ? kept : undefined;
  };
  if (next.filters) {
    const cleaned = cleanFilters(next.filters);
    if (cleaned) next.filters = cleaned;
    else delete next.filters;
  }
  if (next.postWindowFilters) {
    const cleaned = cleanFilters(next.postWindowFilters);
    if (cleaned) next.postWindowFilters = cleaned;
    else delete next.postWindowFilters;
  }
  if (next.aggregations) {
    const kept = next.aggregations
      .map((agg) => {
        const fieldIsParam = extractParamTokenId(agg.field) === parameterId;
        const opIsParam =
          typeof agg.op === 'string' && extractParamTokenId(agg.op) === parameterId;
        if (!fieldIsParam && !opIsParam) return agg;
        if (resolvedValue === undefined) return null;
        return {
          ...agg,
          field: fieldIsParam ? String(resolvedValue) : agg.field,
          op: opIsParam ? (resolvedValue as typeof agg.op) : agg.op,
        };
      })
      .filter((item): item is NonNullable<typeof item> => item !== null);
    if (kept.length > 0) next.aggregations = kept;
    else delete next.aggregations;
  }
  if (next.computedFields) {
    const kept = next.computedFields
      .map((cf) => {
        const leftIsParam =
          typeof cf.left === 'string' && extractParamTokenId(cf.left) === parameterId;
        const rightIsParam =
          typeof cf.right === 'string' && extractParamTokenId(cf.right) === parameterId;
        if (!leftIsParam && !rightIsParam) return cf;
        if (resolvedValue === undefined) return null;
        const coerced: string | number =
          typeof resolvedValue === 'boolean' ? (resolvedValue ? 1 : 0) : resolvedValue;
        return {
          ...cf,
          ...(leftIsParam ? { left: coerced } : {}),
          ...(rightIsParam ? { right: coerced } : {}),
        };
      })
      .filter((item): item is NonNullable<typeof item> => item !== null);
    if (kept.length > 0) next.computedFields = kept;
    else delete next.computedFields;
  }
  if (next.calculatedFields) {
    const kept = next.calculatedFields
      .map((cf) => {
        const ids = collectExpressionParamIds(cf.expression);
        if (!ids.includes(parameterId)) return cf;
        if (resolvedValue === undefined) return null;
        return {
          ...cf,
          expression: substituteExpressionParameters(cf.expression, subMap),
        };
      })
      .filter((item): item is NonNullable<typeof item> => item !== null);
    if (kept.length > 0) next.calculatedFields = kept;
    else delete next.calculatedFields;
  }
  if (next.postCalculatedFields) {
    const kept = next.postCalculatedFields
      .map((cf) => {
        const ids = collectExpressionParamIds(cf.expression);
        if (!ids.includes(parameterId)) return cf;
        if (resolvedValue === undefined) return null;
        return {
          ...cf,
          expression: substituteExpressionParameters(cf.expression, subMap),
        };
      })
      .filter((item): item is NonNullable<typeof item> => item !== null);
    if (kept.length > 0) next.postCalculatedFields = kept;
    else delete next.postCalculatedFields;
  }
  return next;
}

/** Removes or inlines all references to a deleted parameter so widgets/sections stay valid. */
export function cleanupParameterReferences(
  config: DeckConfig,
  parameterId: string,
  resolvedValue?: DeckParameterValue
): DeckConfig {
  const next = cloneConfig(config);
  const titleReplacement = resolvedValue !== undefined ? String(resolvedValue) : '';
  next.widgets = next.widgets.map((w) => {
    const updated: WidgetConfig = {
      ...w,
      title: cleanupTemplateParamId(w.title, parameterId, titleReplacement),
    };
    if (updated.visibleWhen) {
      const cleaned = cleanupRuleParamId(updated.visibleWhen, parameterId);
      if (cleaned) updated.visibleWhen = cleaned;
      else delete updated.visibleWhen;
    }
    if (updated.conditionalPresentation) {
      const cleanedPres: WidgetConditionalPresentation[] = [];
      for (const pres of updated.conditionalPresentation) {
        const cleanedWhen = cleanupRuleParamId(pres.when, parameterId);
        if (cleanedWhen) {
          cleanedPres.push({ ...pres, when: cleanedWhen });
        }
      }
      if (cleanedPres.length > 0) updated.conditionalPresentation = cleanedPres;
      else delete updated.conditionalPresentation;
    }
    if (updated.options) {
      updated.options = cleanupOptionValue(updated.options, parameterId, resolvedValue) as Record<
        string,
        unknown
      >;
    }
    if (updated.query) {
      updated.query = cleanupQueryParamId(updated.query, parameterId, resolvedValue);
    }
    return updated;
  });
  if (next.sections) {
    next.sections = next.sections.map((s) => {
      if (!s.visibleWhen) return s;
      const cleaned = cleanupRuleParamId(s.visibleWhen, parameterId);
      if (cleaned) return { ...s, visibleWhen: cleaned };
      const copy = { ...s };
      delete copy.visibleWhen;
      return copy;
    });
  }
  return next;
}
