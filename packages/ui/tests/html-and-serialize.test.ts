import { describe, expect, it } from 'vitest';
import {
  escapeAttr,
  escapeHtml,
  parseUiSpec,
  renderAttrs,
  safeHref,
  safeId,
  serializeUiSpec,
} from '../src/html.js';

describe('html escaping, URL safety, and JSON serialization', () => {
  it('escapes HTML text and attributes cleanly', () => {
    expect(escapeHtml('<script>alert("xss")</script> & \'test\'')).toBe(
      '&lt;script&gt;alert(&quot;xss&quot;)&lt;/script&gt; &amp; &#39;test&#39;',
    );
    expect(escapeAttr('`onload="alert(1)"`')).toBe('&#96;onload=&quot;alert(1)&quot;&#96;');
  });

  it('allows safe relative and allowlisted protocol URLs while blocking dangerous ones', () => {
    expect(safeHref('/items/42')).toBe('/items/42');
    expect(safeHref('./edit')).toBe('./edit');
    expect(safeHref('../list')).toBe('../list');
    expect(safeHref('#section')).toBe('#section');
    expect(safeHref('?tab=open')).toBe('?tab=open');
    expect(safeHref('items/42')).toBe('items/42');
    expect(safeHref('https://example.com/a?b=1')).toBe('https://example.com/a?b=1');
    expect(safeHref('http://localhost:3000/ok')).toBe('http://localhost:3000/ok');
    expect(safeHref('mailto:support@example.com')).toBe('mailto:support@example.com');
    expect(safeHref('tel:+15551234567')).toBe('tel:+15551234567');

    expect(safeHref('javascript:alert(1)')).toBeNull();
    expect(safeHref('  JaVaScRiPt:alert(1)')).toBeNull();
    expect(safeHref('DATA:text/html,<script>alert(1)</script>')).toBeNull();
    expect(safeHref('vbscript:msgbox(1)')).toBeNull();
    expect(safeHref('//evil.example/phish')).toBeNull();
    expect(safeHref('java\nscript:alert(1)')).toBeNull();
    expect(safeHref('javascript&#58;alert(1)')).toBeNull();
    expect(safeHref('')).toBeNull();
    expect(safeHref(null)).toBeNull();
  });

  it('validates safe HTML ids and renders attributes safely', () => {
    expect(safeId('card-1_a.b:c')).toBe('card-1_a.b:c');
    expect(safeId('123bad')).toBeUndefined();
    expect(safeId('bad"id')).toBeUndefined();

    expect(
      renderAttrs({
        id: 'ok',
        disabled: true,
        hidden: false,
        title: 'A "quote"',
        'bad attr': 'ignored',
      }),
    ).toBe(' id="ok" disabled title="A &quot;quote&quot;"');
  });

  it('round-trips JSON specs and rejects prototype pollution, functions, and cycles', () => {
    const original = { title: 'Overview', items: [{ label: 'Open', value: '12' }] };
    const json = serializeUiSpec(original);
    expect(parseUiSpec<typeof original>(json)).toEqual(original);

    expect(() => parseUiSpec('{"__proto__": {"polluted": true}}')).toThrow(/Forbidden prototype key/);
    expect(() => parseUiSpec('{"nested": {"constructor": {}}}')).toThrow(/Forbidden prototype key/);
    expect(() => parseUiSpec('{"nested": [{"prototype": {}}]}')).toThrow(/Forbidden prototype key/);
    expect(() => parseUiSpec('{invalid')).toThrow(/Invalid UI spec JSON/);

    expect(() => serializeUiSpec({ fn: () => 1 })).toThrow(/Unsupported function/);
    expect(() => serializeUiSpec({ bad: Number.NaN })).toThrow(/Non-finite number/);

    const circular: Record<string, unknown> = {};
    circular.self = circular;
    expect(() => serializeUiSpec(circular)).toThrow(/Circular reference/);
  });
});
