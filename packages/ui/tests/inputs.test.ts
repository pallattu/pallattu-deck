import { describe, expect, it } from 'vitest';
import {
  isDateInBounds,
  normalizeDateRange,
  registerPallattuDatePickerElement,
  renderDatePickerHtml,
  resolveDatePreset,
  validateDatePickerSpec,
} from '@pallattu/ui/date-picker';
import {
  computeVirtualWindow,
  filterComboboxOptions,
  registerPallattuComboboxElement,
  renderComboboxHtml,
  validateComboboxSpec,
} from '@pallattu/ui/combobox';
import {
  collectBranchIds,
  computeTreeVirtualWindow,
  flattenVisibleTree,
  registerPallattuTreeElement,
  renderTreeHtml,
  validateTreeSpec,
} from '@pallattu/ui/tree';

describe('@pallattu/ui/date-picker', () => {
  it('resolves relative UTC presets, normalizes ranges, validates bounds, and escapes HTML', () => {
    expect(resolveDatePreset({ id: 'last7', label: 'Last 7d', relativeDays: 6, direction: 'past' }, '2026-05-06')).toEqual({
      start: '2026-04-30',
      end: '2026-05-06',
    });
    expect(resolveDatePreset({ id: 'next7', label: 'Next 7d', relativeDays: 7, direction: 'future' }, '2026-05-06')).toEqual({
      start: '2026-05-06',
      end: '2026-05-13',
    });
    expect(normalizeDateRange('2026-05-12', '2026-05-03')).toEqual({
      start: '2026-05-03',
      end: '2026-05-12',
    });
    expect(isDateInBounds('2026-05-05', '2026-05-01', '2026-05-10')).toBe(true);
    expect(isDateInBounds('2026-04-29', '2026-05-01', '2026-05-10')).toBe(false);

    expect(validateDatePickerSpec({ minDate: '2026-05-10', maxDate: '2026-05-01' }).valid).toBe(false);

    const html = renderDatePickerHtml({
      id: 'dp-xss',
      label: '<script>alert(1)</script>Date',
      mode: 'range',
      range: { start: '2026-05-01', end: '2026-05-06' },
      presets: [{ id: 't', label: 'Today', relativeDays: 0 }],
    });
    expect(html).not.toContain('<script>');
    expect(html).toContain('&lt;script&gt;');
    expect(html).toContain('2026-05-01 to 2026-05-06');
    expect(registerPallattuDatePickerElement()).toBe(false);
  });
});

describe('@pallattu/ui/combobox', () => {
  it('virtualizes large lists, filters options, renders chips & ARIA, and stays SSR-safe', () => {
    const win = computeVirtualWindow(1000, 3600, 220, 36, 4);
    expect(win.totalHeightPx).toBe(36000);
    expect(win.startIndex).toBe(96);
    expect(win.endIndex).toBe(111);
    expect(win.topSpacerPx).toBe(96 * 36);

    const options = Array.from({ length: 50 }, (_, i) => ({
      value: `st-${i + 1}`,
      label: `Station ${i + 1}`,
      keywords: i === 11 ? ['north'] : undefined,
    }));
    expect(filterComboboxOptions(options, 'north').map((o) => o.value)).toEqual(['st-12']);
    expect(validateComboboxSpec({ options: [{ value: 'a', label: 'A' }, { value: 'a', label: 'B' }] }).valid).toBe(false);

    const html = renderComboboxHtml({
      id: 'cb-ssr',
      label: '<img src=x>Stations',
      multiple: true,
      values: ['st-1'],
      options,
      open: true,
    });
    expect(html).not.toContain('<img src=x>');
    expect(html).toContain('pui-cb-chip');
    expect(html).toContain('role="combobox"');
    expect(html).toContain('role="listbox"');
    expect(registerPallattuComboboxElement()).toBe(false);
  });
});

describe('@pallattu/ui/tree', () => {
  it('validates nested trees, flattens visible branches with ARIA levels, and computes virtual slices', () => {
    const nodes = [
      {
        id: 'root',
        label: 'Workspace',
        children: [
          { id: 'n1', label: 'Alpha Node' },
          { id: 'n2', label: '<script>alert(1)</script>Beta', children: [{ id: 'n2a', label: 'Nested' }] },
        ],
      },
      { id: 'root-2', label: 'Archives' },
    ];

    expect(collectBranchIds(nodes)).toEqual(['root', 'n2']);
    expect(validateTreeSpec({ nodes: [{ id: 'x', label: 'A', children: [{ id: 'x', label: 'Dup' }] }] }).valid).toBe(false);

    const flat = flattenVisibleTree(nodes, new Set(['root']));
    expect(flat.map((r) => `${r.id}:${r.depth}:${r.posInSet}/${r.setSize}`)).toEqual([
      'root:1:1/2',
      'n1:2:1/2',
      'n2:2:2/2',
      'root-2:1:2/2',
    ]);

    const treeWin = computeTreeVirtualWindow(250, 640, 280, 32, 3);
    expect(treeWin.startIndex).toBe(17);
    expect(treeWin.totalHeightPx).toBe(8000);

    const html = renderTreeHtml({ nodes, expandedIds: ['root'], selectedIds: ['n1'] });
    expect(html).not.toContain('<script>');
    expect(html).toContain('role="tree"');
    expect(html).toContain('role="treeitem"');
    expect(html).toContain('aria-level="2"');
    expect(html).toContain('aria-selected="true"');
    expect(registerPallattuTreeElement()).toBe(false);
  });
});
