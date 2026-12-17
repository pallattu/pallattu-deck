const FORBIDDEN_KEYS = new Set(['__proto__', 'constructor', 'prototype']);
const CONTROL_CHARS_RE = /[\u0000-\u001f\u007f]/;
const SAFE_ID_RE = /^[A-Za-z_][A-Za-z0-9_.:-]{0,127}$/;
const ALLOWED_PROTOCOLS = new Set(['http:', 'https:', 'mailto:', 'tel:']);

/**
 * Escapes HTML text content to prevent markup injection.
 */
export function escapeHtml(value: unknown): string {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

/**
 * Escapes an HTML attribute value.
 */
export function escapeAttr(value: unknown): string {
  return escapeHtml(value).replace(/`/g, '&#96;');
}

/**
 * Validates that a URL is safe for href or formAction attributes.
 * Allows relative paths (excluding protocol-relative `//`) and http, https, mailto, tel URLs.
 */
export function safeHref(url: unknown): string | null {
  if (typeof url !== 'string') return null;
  const trimmed = url.trim();
  if (!trimmed || CONTROL_CHARS_RE.test(trimmed)) return null;
  if (trimmed.startsWith('//')) return null;

  if (
    trimmed.startsWith('/') ||
    trimmed.startsWith('./') ||
    trimmed.startsWith('../') ||
    trimmed.startsWith('#') ||
    trimmed.startsWith('?')
  ) {
    return trimmed;
  }

  const schemeMatch = /^([A-Za-z][A-Za-z0-9+.-]*):/.exec(trimmed);
  if (schemeMatch && schemeMatch[1]) {
    const scheme = `${schemeMatch[1].toLowerCase()}:`;
    return ALLOWED_PROTOCOLS.has(scheme) ? trimmed : null;
  }

  // Reject colon, backslash, or ampersand in unprefixed relative strings to block obfuscated schemes.
  if (/[:&\\]/.test(trimmed)) return null;
  return trimmed;
}

/**
 * Returns a sanitized HTML id attribute value or undefined if invalid.
 */
export function safeId(value: unknown): string | undefined {
  if (typeof value !== 'string') return undefined;
  const trimmed = value.trim();
  return SAFE_ID_RE.test(trimmed) ? trimmed : undefined;
}

/**
 * Serializes an attribute dictionary into a safe HTML attribute string.
 */
export function renderAttrs(
  attrs: Record<string, string | number | boolean | undefined | null>,
): string {
  const parts: string[] = [];
  for (const [key, val] of Object.entries(attrs)) {
    if (val === undefined || val === null || val === false) continue;
    if (!/^[A-Za-z_][A-Za-z0-9_.:-]*$/.test(key)) continue;
    if (val === true) {
      parts.push(key);
    } else {
      parts.push(`${key}="${escapeAttr(val)}"`);
    }
  }
  return parts.length ? ` ${parts.join(' ')}` : '';
}

function assertJsonSerializable(value: unknown, seen: Set<object>, path: string): void {
  if (value === null || value === undefined) return;
  const kind = typeof value;
  if (kind === 'string' || kind === 'boolean') return;
  if (kind === 'number') {
    if (!Number.isFinite(value)) {
      throw new Error(`Non-finite number at "${path}" cannot be serialized.`);
    }
    return;
  }
  if (kind === 'function' || kind === 'symbol' || kind === 'bigint') {
    throw new Error(`Unsupported ${kind} value at "${path}" cannot be serialized.`);
  }
  if (kind === 'object') {
    const obj = value as object;
    if (seen.has(obj)) {
      throw new Error(`Circular reference at "${path}" cannot be serialized.`);
    }
    seen.add(obj);
    if (Array.isArray(obj)) {
      for (let i = 0; i < obj.length; i += 1) {
        assertJsonSerializable(obj[i], seen, `${path}[${i}]`);
      }
    } else {
      for (const [k, v] of Object.entries(obj as Record<string, unknown>)) {
        if (FORBIDDEN_KEYS.has(k)) {
          throw new Error(`Forbidden key "${k}" at "${path}".`);
        }
        assertJsonSerializable(v, seen, path ? `${path}.${k}` : k);
      }
    }
    seen.delete(obj);
  }
}

function assertNoForbiddenKeys(value: unknown, path: string): void {
  if (!value || typeof value !== 'object') return;
  if (Array.isArray(value)) {
    for (let i = 0; i < value.length; i += 1) {
      assertNoForbiddenKeys(value[i], `${path}[${i}]`);
    }
    return;
  }
  const obj = value as Record<string, unknown>;
  for (const key of Object.getOwnPropertyNames(obj)) {
    if (FORBIDDEN_KEYS.has(key)) {
      throw new Error(`Forbidden prototype key "${key}" at "${path ? `${path}.${key}` : key}".`);
    }
    assertNoForbiddenKeys(obj[key], path ? `${path}.${key}` : key);
  }
}

/**
 * Serializes a JSON-safe UI spec, rejecting functions, symbols, non-finite numbers, and cycles.
 */
export function serializeUiSpec<T>(spec: T): string {
  assertJsonSerializable(spec, new Set<object>(), 'spec');
  return JSON.stringify(spec);
}

/**
 * Parses a JSON UI spec while rejecting prototype-pollution keys and malformed input.
 */
export function parseUiSpec<T = Record<string, unknown>>(json: string): T {
  if (typeof json !== 'string') {
    throw new Error('UI spec JSON input must be a string.');
  }
  let parsed: unknown;
  try {
    parsed = JSON.parse(json);
  } catch (err) {
    const detail = err instanceof Error ? err.message : String(err);
    throw new Error(`Invalid UI spec JSON: ${detail}`);
  }
  assertNoForbiddenKeys(parsed, '');
  return parsed as T;
}
