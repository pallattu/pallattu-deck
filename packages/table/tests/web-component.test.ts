import { afterEach, describe, expect, it, vi } from 'vitest';

const tableInstances: Array<{
  container: unknown;
  options: Record<string, unknown>;
  update: ReturnType<typeof vi.fn>;
  destroy: ReturnType<typeof vi.fn>;
  setState: ReturnType<typeof vi.fn>;
  getState: ReturnType<typeof vi.fn>;
}> = [];

vi.mock('../src/table.js', () => {
  class MockTable {
    container: unknown;
    options: Record<string, unknown>;
    update = vi.fn((next: Record<string, unknown>) => {
      this.options = next;
    });
    destroy = vi.fn();
    setState = vi.fn();
    getState = vi.fn(() => ({
      searchQuery: 'North',
      sorts: [{ key: 'revenue', direction: 'desc' }],
      selectedRowKeys: ['R-1'],
    }));
    getRows = vi.fn(() => this.options.rows as Record<string, unknown>[]);

    constructor(container: unknown, options: Record<string, unknown>) {
      this.container = container;
      this.options = options;
      tableInstances.push(this);
    }
  }
  return {
    Table: MockTable,
    PallattuTable: MockTable,
  };
});

import { PallattuTableElement, registerPallattuTableElement } from '../src/web-component.js';

function makeHostElement(
  attrs: Record<string, string> = {},
  scriptJson?: string
): {
  el: PallattuTableElement;
  dispatched: Array<{ type: string; detail: unknown }>;
  removedScript: boolean;
} {
  const attrMap = new Map<string, string>(Object.entries(attrs));
  const dispatched: Array<{ type: string; detail: unknown }> = [];
  let removedScript = false;
  const dataset: Record<string, string> = {};
  const styleProps = new Map<string, string>();

  const el = new PallattuTableElement();
  Object.assign(el, {
    dataset,
    style: {
      display: '',
      setProperty: (k: string, v: string) => styleProps.set(k, v),
      removeProperty: (k: string) => styleProps.delete(k),
    },
    getAttribute: (name: string) => attrMap.get(name) ?? null,
    querySelector: (selector: string) => {
      if (selector === 'script[type="application/json"]' && scriptJson !== undefined) {
        return {
          textContent: scriptJson,
          remove: () => {
            removedScript = true;
          },
        };
      }
      return null;
    },
    dispatchEvent: (ev: { type: string; detail?: unknown }) => {
      dispatched.push({ type: ev.type, detail: ev.detail });
      return true;
    },
  });

  return { el, dispatched, get removedScript() { return removedScript; } };
}

describe('PallattuTableElement (<pallattu-table>)', () => {
  afterEach(() => {
    tableInstances.length = 0;
    vi.restoreAllMocks();
  });

  it('is SSR-safe when customElements and document are undefined', () => {
    expect(() => registerPallattuTableElement()).not.toThrow();
    const el = new PallattuTableElement();
    expect(el.table).toBeNull();
    expect(el.rows).toEqual([]);
  });

  it('parses declarative <script type="application/json">, emits custom events, and preserves state on reconnect', () => {
    const origCustomEvent = globalThis.CustomEvent;
    if (typeof origCustomEvent === 'undefined') {
      (globalThis as unknown as { CustomEvent: unknown }).CustomEvent = class {
        type: string;
        detail: unknown;
        constructor(type: string, init?: { detail?: unknown }) {
          this.type = type;
          this.detail = init?.detail;
        }
      };
    }

    try {
      const json = JSON.stringify({
        rows: [{ id: 'R-1', revenue: 420 }],
        columns: [{ key: 'id', label: 'ID' }],
      });
      const harness = makeHostElement(
        { theme: 'dark', searchable: 'true', selectable: 'true' },
        json
      );
      const { el, dispatched } = harness;

      el.connectedCallback();
      expect(harness.removedScript).toBe(true);
      expect(tableInstances).toHaveLength(1);
      const first = tableInstances[0]!;
      expect(first.options.rows).toEqual([{ id: 'R-1', revenue: 420 }]);
      expect(first.options.searchable).toBe(true);
      expect(first.options.selectable).toBe(true);
      expect((el as unknown as { dataset: Record<string, string> }).dataset.theme).toBe('dark');

      // Custom event dispatch from wrapped callbacks
      (first.options.onStateChange as (s: unknown) => void)({ searchQuery: 'North' });
      (first.options.onSelectionChange as (r: unknown[]) => void)([{ id: 'R-1' }]);
      expect(dispatched.map((e) => e.type)).toEqual(['pt-state-change', 'pt-selection-change']);

      // Live property & attribute updates
      el.rows = [{ id: 'R-2', revenue: 900 }];
      expect(first.update).toHaveBeenCalledTimes(1);
      el.attributeChangedCallback('theme', 'dark', 'light');
      expect((el as unknown as { dataset: Record<string, string> }).dataset.theme).toBe('light');

      // Disconnect & reconnect preserves state snapshot
      el.disconnectedCallback();
      expect(first.destroy).toHaveBeenCalledTimes(1);
      expect(el.table).toBeNull();

      el.connectedCallback();
      expect(tableInstances).toHaveLength(2);
      const second = tableInstances[1]!;
      expect(second.options.initialState).toEqual({
        searchQuery: 'North',
        sorts: [{ key: 'revenue', direction: 'desc' }],
        selectedRowKeys: ['R-1'],
      });
    } finally {
      if (typeof origCustomEvent === 'undefined') {
        delete (globalThis as unknown as { CustomEvent?: unknown }).CustomEvent;
      }
    }
  });

  it('TB37: preserves live copy-on-write rows across presentation attributes and reconnection while honoring explicit host replacements', () => {
    const initialRows = [{ id: '1', score: 10 }];
    const harness = makeHostElement({ editable: 'true' });
    const { el } = harness;
    el.options = {
      rows: initialRows,
      rowKey: 'id',
      columns: [{ key: 'id', label: 'ID' }, { key: 'score', label: 'Score', editable: true }],
    };
    el.connectedCallback();
    const first = tableInstances[0]!;

    // Simulate copy-on-write commit inside Table (new rows array with score: 88)
    const editedRows = [{ id: '1', score: 88 }];
    first.options = { ...first.options, rows: editedRows };
    expect(el.rows).toBe(editedRows);

    // Changing density preserves live rows reference
    el.attributeChangedCallback('density', null, 'compact');
    expect(first.update).toHaveBeenLastCalledWith(
      expect.objectContaining({ rows: editedRows })
    );
    expect(el.rows).toBe(editedRows);

    // Updating options without a rows key also preserves live rows
    el.options = { searchable: true };
    expect(el.rows).toBe(editedRows);

    // Detaching and reconnecting preserves live edited rows alongside state snapshot
    el.disconnectedCallback();
    expect(el.rows).toBe(editedRows);
    el.connectedCallback();
    const second = tableInstances[1]!;
    expect(second.options.rows).toBe(editedRows);

    // Explicit host replacements overwrite live/saved rows
    const nextRows = [{ id: '1', score: 250 }];
    el.rows = nextRows;
    expect(second.update).toHaveBeenLastCalledWith(expect.objectContaining({ rows: nextRows }));
    expect(el.rows).toBe(nextRows);

    const optReplacementRows = [{ id: '1', score: 500 }];
    el.options = { rows: optReplacementRows };
    expect(second.update).toHaveBeenLastCalledWith(expect.objectContaining({ rows: optReplacementRows }));
    expect(el.rows).toBe(optReplacementRows);
  });

  it('TB66: resets attribute-supplied options on removal and honors property precedence over attributes', () => {
    const attrMap = new Map<string, string>([
      ['options', JSON.stringify({ rows: [{ id: '1' }, { id: '2' }, { id: '3' }], searchable: false })],
    ]);
    const el = new PallattuTableElement();
    Object.assign(el, {
      dataset: {},
      style: { display: '', setProperty: () => {}, removeProperty: () => {} },
      getAttribute: (name: string) => attrMap.get(name) ?? null,
      querySelector: () => null,
      dispatchEvent: () => true,
    });

    el.connectedCallback();
    const inst = tableInstances[0]!;
    expect(inst.options.rows).toHaveLength(3);
    expect(inst.options.searchable).toBe(false);

    // Replacing options attribute swaps rows and flags
    const replacedJson = JSON.stringify({ rows: [{ id: '9' }], searchable: true });
    attrMap.set('options', replacedJson);
    el.attributeChangedCallback('options', null, replacedJson);
    expect(inst.options.rows).toEqual([{ id: '9' }]);
    expect(inst.options.searchable).toBe(true);

    // Removing options attribute resets rows and options back to defaults
    attrMap.delete('options');
    el.attributeChangedCallback('options', replacedJson, null);
    expect(inst.options.rows).toEqual([]);
    expect(inst.options.searchable).toBeUndefined();

    // Property values (el.rows) override and survive removal of options attribute
    el.rows = [{ id: 'P1' }];
    const withAttr = JSON.stringify({ rows: [{ id: 'A1' }, { id: 'A2' }] });
    attrMap.set('options', withAttr);
    el.attributeChangedCallback('options', null, withAttr);
    expect(inst.options.rows).toEqual([{ id: 'P1' }]);
    attrMap.delete('options');
    el.attributeChangedCallback('options', withAttr, null);
    expect(inst.options.rows).toEqual([{ id: 'P1' }]);

    // Disconnecting, removing attribute, and reconnecting on an attribute-driven element starts empty
    const attrMap2 = new Map<string, string>([['options', withAttr]]);
    const el2 = new PallattuTableElement();
    Object.assign(el2, {
      dataset: {},
      style: { display: '', setProperty: () => {}, removeProperty: () => {} },
      getAttribute: (name: string) => attrMap2.get(name) ?? null,
      querySelector: () => null,
      dispatchEvent: () => true,
    });
    el2.connectedCallback();
    expect(tableInstances[1]!.options.rows).toEqual([{ id: 'A1' }, { id: 'A2' }]);
    el2.disconnectedCallback();
    attrMap2.delete('options');
    el2.attributeChangedCallback('options', withAttr, null);
    el2.connectedCallback();
    expect(tableInstances[2]!.options.rows).toEqual([]);
  });
});
