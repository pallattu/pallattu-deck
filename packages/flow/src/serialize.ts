import { validateFlowGraph } from './validate.js';
import type { FlowGraphConfig, FlowJsonImportPreviewResult, FlowValidationIssue } from './types.js';

export const FLOW_SCHEMA_VERSION = 1;

const FORBIDDEN_KEYS = new Set(['__proto__', 'constructor', 'prototype']);

export class FlowConfigError extends Error {
  readonly issues: FlowValidationIssue[];

  constructor(message: string, issues: FlowValidationIssue[] = []) {
    super(message);
    this.name = 'FlowConfigError';
    this.issues = issues;
  }
}

function isPlainRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function deepCloneValue<T>(value: T, preserveFunctions: boolean, path: string): T {
  if (value === null || value === undefined) return value;
  if (typeof value === 'function') {
    return (preserveFunctions ? value : undefined) as T;
  }
  if (typeof value !== 'object') return value;
  if (value instanceof Date) return new Date(value.getTime()) as T;
  if (Array.isArray(value)) {
    return value.map((item, idx) => deepCloneValue(item, preserveFunctions, `${path}[${idx}]`)) as T;
  }

  const out: Record<string, unknown> = {};
  for (const key of Object.keys(value as Record<string, unknown>)) {
    if (FORBIDDEN_KEYS.has(key)) {
      throw new FlowConfigError(`Forbidden property key "${key}" at "${path}".`, [
        { path: `${path}.${key}`, code: 'FORBIDDEN_KEY', message: `Property key "${key}" is not allowed.` },
      ]);
    }
    const prop = (value as Record<string, unknown>)[key];
    if (typeof prop === 'function' && !preserveFunctions) continue;
    out[key] = deepCloneValue(prop, preserveFunctions, path ? `${path}.${key}` : key);
  }
  return out as T;
}

export interface SerializeFlowConfigOptions {
  onUnsupported?: 'error' | 'strip';
}

function isPlainObjectProto(value: object): boolean {
  const proto = Object.getPrototypeOf(value);
  return proto === Object.prototype || proto === null;
}

function validateJsonSerializableValue(
  value: unknown,
  path: string,
  issues: FlowValidationIssue[],
  ancestors: Set<object>,
  mode: 'error' | 'strip'
): void {
  if (value === null || value === undefined || typeof value === 'string' || typeof value === 'boolean') {
    return;
  }
  const propPath = path || 'config';
  if (typeof value === 'number') {
    if (!Number.isFinite(value)) {
      issues.push({
        path: propPath,
        code: 'NON_FINITE_NUMBER',
        message: `Non-finite number at "${propPath}" cannot be saved losslessly in JSON.`,
      });
    }
    return;
  }
  if (typeof value === 'function') {
    if (mode === 'error') {
      issues.push({
        path: propPath,
        code: 'UNSUPPORTED_VALUE',
        message: `Function at "${propPath}" is not JSON-serializable. Remove it or pass { onUnsupported: 'strip' } to omit unsupported values.`,
      });
    }
    return;
  }
  if (typeof value === 'symbol' || typeof value === 'bigint') {
    if (typeof value === 'bigint' || mode === 'error') {
      issues.push({
        path: propPath,
        code: 'UNSUPPORTED_VALUE',
        message: `Value of type "${typeof value}" at "${propPath}" cannot be serialized to schema v1 JSON.`,
      });
    }
    return;
  }
  if (typeof value !== 'object') {
    return;
  }
  if (value instanceof Date) {
    if (mode === 'error') {
      issues.push({
        path: propPath,
        code: 'UNSUPPORTED_VALUE',
        message: `Date instance at "${propPath}" is not lossless in schema v1 JSON. Convert it to an ISO string before saving.`,
      });
    } else if (!Number.isFinite(value.getTime())) {
      issues.push({
        path: propPath,
        code: 'UNSUPPORTED_VALUE',
        message: `Invalid Date at "${propPath}" cannot be serialized.`,
      });
    }
    return;
  }
  if (ancestors.has(value)) {
    issues.push({
      path: propPath,
      code: 'CIRCULAR_REFERENCE',
      message: `Circular reference detected at "${propPath}".`,
    });
    return;
  }
  if (Array.isArray(value)) {
    ancestors.add(value);
    for (let i = 0; i < value.length; i++) {
      const item = value[i];
      if (item === undefined && mode === 'error') {
        issues.push({
          path: `${propPath}[${i}]`,
          code: 'UNSUPPORTED_VALUE',
          message: `Undefined array element at "${propPath}[${i}]" becomes null in JSON.`,
        });
      } else {
        validateJsonSerializableValue(item, `${propPath}[${i}]`, issues, ancestors, mode);
      }
    }
    ancestors.delete(value);
    return;
  }
  if (!isPlainObjectProto(value)) {
    issues.push({
      path: propPath,
      code: 'UNSUPPORTED_VALUE',
      message: `Non-plain object at "${propPath}" is not JSON-serializable.`,
    });
    return;
  }

  ancestors.add(value);
  const record = value as Record<string, unknown>;
  for (const key of Object.keys(record)) {
    if (FORBIDDEN_KEYS.has(key)) {
      issues.push({
        path: path ? `${path}.${key}` : key,
        code: 'FORBIDDEN_KEY',
        message: `Property key "${key}" is not allowed.`,
      });
      continue;
    }
    const nextPath = path ? `${path}.${key}` : key;
    const prop = record[key];
    if (prop !== undefined) {
      validateJsonSerializableValue(prop, nextPath, issues, ancestors, mode);
    }
  }
  ancestors.delete(value);
}

export function cloneFlowConfig(config: FlowGraphConfig): FlowGraphConfig {
  return deepCloneValue(config, true, 'config');
}

export function serializeFlowConfig(
  config: FlowGraphConfig,
  options: SerializeFlowConfigOptions = {}
): string {
  const mode = options.onUnsupported ?? 'error';
  const serialIssues: FlowValidationIssue[] = [];
  validateJsonSerializableValue(config, '', serialIssues, new Set(), mode);
  if (serialIssues.length > 0) {
    const first = serialIssues[0]!;
    throw new FlowConfigError(
      `Unsupported value at "${first.path}": ${first.message}`,
      serialIssues
    );
  }

  const validation = validateFlowGraph(config);
  if (!validation.valid) {
    const first = validation.issues[0];
    throw new FlowConfigError(
      first ? `Invalid flow graph at "${first.path}": ${first.message}` : 'Invalid flow graph.',
      validation.issues
    );
  }
  const clean = deepCloneValue(config, false, 'config');
  return JSON.stringify(clean);
}

function assertNoForbiddenKeys(value: unknown, path: string): void {
  if (Array.isArray(value)) {
    for (let i = 0; i < value.length; i++) {
      assertNoForbiddenKeys(value[i], `${path}[${i}]`);
    }
    return;
  }
  if (!isPlainRecord(value)) return;
  for (const key of Object.keys(value)) {
    if (FORBIDDEN_KEYS.has(key)) {
      throw new FlowConfigError(`Forbidden property key "${key}" at "${path}".`, [
        { path: `${path}.${key}`, code: 'FORBIDDEN_KEY', message: `Property key "${key}" is not allowed.` },
      ]);
    }
    assertNoForbiddenKeys(value[key], path ? `${path}.${key}` : key);
  }
}

export function parseFlowConfig(raw: string | unknown): FlowGraphConfig {
  let parsed: unknown = raw;
  if (typeof raw === 'string') {
    try {
      parsed = JSON.parse(raw, (key, value) => {
        if (FORBIDDEN_KEYS.has(key)) {
          throw new FlowConfigError(`Forbidden property key "${key}" in JSON input.`, [
            { path: key, code: 'FORBIDDEN_KEY', message: `Property key "${key}" is not allowed.` },
          ]);
        }
        return value;
      });
    } catch (err) {
      if (err instanceof FlowConfigError) throw err;
      const msg = err instanceof Error ? err.message : 'Invalid JSON';
      throw new FlowConfigError(`Failed to parse flow config JSON: ${msg}`, [
        { path: '', code: 'INVALID_JSON', message: msg },
      ]);
    }
  } else {
    assertNoForbiddenKeys(parsed, 'config');
    const objectIssues: FlowValidationIssue[] = [];
    validateJsonSerializableValue(parsed, '', objectIssues, new Set(), 'error');
    if (objectIssues.length > 0) {
      const first = objectIssues[0]!;
      throw new FlowConfigError(
        `Unsupported value at "${first.path}": ${first.message}`,
        objectIssues
      );
    }
  }

  if (!isPlainRecord(parsed)) {
    throw new FlowConfigError('Flow config must be an object.', [
      { path: '', code: 'INVALID_TYPE', message: 'Expected a JSON object.' },
    ]);
  }

  if (parsed.schemaVersion !== FLOW_SCHEMA_VERSION) {
    throw new FlowConfigError(
      `Unsupported flow schemaVersion "${String(parsed.schemaVersion)}". Expected ${FLOW_SCHEMA_VERSION}.`,
      [
        {
          path: 'schemaVersion',
          code: 'UNSUPPORTED_VERSION',
          message: `Expected schemaVersion ${FLOW_SCHEMA_VERSION}.`,
        },
      ]
    );
  }

  if (!Array.isArray(parsed.nodes)) {
    throw new FlowConfigError('Flow config "nodes" must be an array.', [
      { path: 'nodes', code: 'INVALID_TYPE', message: 'Expected an array of nodes.' },
    ]);
  }

  if (!Array.isArray(parsed.edges)) {
    throw new FlowConfigError('Flow config "edges" must be an array.', [
      { path: 'edges', code: 'INVALID_TYPE', message: 'Expected an array of edges.' },
    ]);
  }

  if (parsed.id !== undefined && typeof parsed.id !== 'string') {
    throw new FlowConfigError('Flow config "id" must be a string when provided.', [
      { path: 'id', code: 'INVALID_TYPE', message: 'Expected a string id.' },
    ]);
  }
  if (parsed.title !== undefined && typeof parsed.title !== 'string') {
    throw new FlowConfigError('Flow config "title" must be a string when provided.', [
      { path: 'title', code: 'INVALID_TYPE', message: 'Expected a string title.' },
    ]);
  }
  if (parsed.diagramKind !== undefined && typeof parsed.diagramKind !== 'string') {
    throw new FlowConfigError('Flow config "diagramKind" must be a string when provided.', [
      { path: 'diagramKind', code: 'INVALID_TYPE', message: 'Expected a string diagramKind.' },
    ]);
  }
  if (parsed.metadata !== undefined && !isPlainRecord(parsed.metadata)) {
    throw new FlowConfigError('Flow config "metadata" must be an object when provided.', [
      { path: 'metadata', code: 'INVALID_TYPE', message: 'Expected a metadata object.' },
    ]);
  }
  if (parsed.viewport !== undefined && !isPlainRecord(parsed.viewport)) {
    throw new FlowConfigError('Flow config "viewport" must be an object when provided.', [
      { path: 'viewport', code: 'INVALID_TYPE', message: 'Expected a viewport object.' },
    ]);
  }

  if (parsed.groups !== undefined && !Array.isArray(parsed.groups)) {
    throw new FlowConfigError('Flow config "groups" must be an array when provided.', [
      { path: 'groups', code: 'INVALID_TYPE', message: 'Expected an array of groups.' },
    ]);
  }

  if (parsed.sequence !== undefined && !isPlainRecord(parsed.sequence)) {
    throw new FlowConfigError('Flow config "sequence" must be an object when provided.', [
      { path: 'sequence', code: 'INVALID_TYPE', message: 'Expected a sequence diagram object.' },
    ]);
  }

  if (parsed.gitGraph !== undefined && !isPlainRecord(parsed.gitGraph)) {
    throw new FlowConfigError('Flow config "gitGraph" must be an object when provided.', [
      { path: 'gitGraph', code: 'INVALID_TYPE', message: 'Expected a gitGraph diagram object.' },
    ]);
  }

  if (parsed.timeline !== undefined && !isPlainRecord(parsed.timeline)) {
    throw new FlowConfigError('Flow config "timeline" must be an object when provided.', [
      { path: 'timeline', code: 'INVALID_TYPE', message: 'Expected a timeline diagram object.' },
    ]);
  }

  if (parsed.journey !== undefined && !isPlainRecord(parsed.journey)) {
    throw new FlowConfigError('Flow config "journey" must be an object when provided.', [
      { path: 'journey', code: 'INVALID_TYPE', message: 'Expected a journey diagram object.' },
    ]);
  }

  if (parsed.packet !== undefined && !isPlainRecord(parsed.packet)) {
    throw new FlowConfigError('Flow config "packet" must be an object when provided.', [
      { path: 'packet', code: 'INVALID_TYPE', message: 'Expected a packet diagram object.' },
    ]);
  }

  if (parsed.quadrant !== undefined && !isPlainRecord(parsed.quadrant)) {
    throw new FlowConfigError('Flow config "quadrant" must be an object when provided.', [
      { path: 'quadrant', code: 'INVALID_TYPE', message: 'Expected a quadrant diagram object.' },
    ]);
  }
  if (parsed.timing !== undefined && !isPlainRecord(parsed.timing)) {
    throw new FlowConfigError('Flow config "timing" must be an object when provided.', [
      { path: 'timing', code: 'INVALID_TYPE', message: 'Expected a timing diagram object.' },
    ]);
  }

  const candidate = parsed as unknown as FlowGraphConfig;
  const validation = validateFlowGraph(candidate);
  if (!validation.valid) {
    const first = validation.issues[0];
    throw new FlowConfigError(
      first ? `Invalid flow graph at "${first.path}": ${first.message}` : 'Invalid flow graph.',
      validation.issues
    );
  }

  return deepCloneValue(candidate, false, 'config');
}

export function previewFlowJsonImport(raw: string): FlowJsonImportPreviewResult {
  try {
    const config = parseFlowConfig(raw);
    return { ok: true, config };
  } catch (err) {
    if (err instanceof FlowConfigError) {
      return { ok: false, error: err.message, issues: err.issues };
    }
    const msg = err instanceof Error ? err.message : 'Invalid flow JSON document.';
    return {
      ok: false,
      error: msg,
      issues: [{ path: '', code: 'INVALID_JSON', message: msg }],
    };
  }
}
