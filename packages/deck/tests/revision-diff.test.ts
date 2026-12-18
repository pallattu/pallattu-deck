import { describe, expect, it } from 'vitest';
import { diffJson } from '@pallattu/diff';
import {
  compareDeckRevisions,
  createDefaultConfig,
  formatDeckRevisionSummary,
  normalizeDeckRevisionSnapshot,
  serializeDeckConfig,
  type DeckConfig,
} from '../src/index.js';

function createSampleRevisionA(): DeckConfig {
  return createDefaultConfig({
    id: 'exec-overview',
    title: 'Executive Revenue',
    revision: 1,
    layout: { columns: 12, rowHeight: 72, gap: 12 },
    widgets: [
      {
        id: 'w-rev',
        type: 'chart',
        title: 'Monthly Revenue',
        position: { x: 0, y: 0, w: 6, h: 4 },
        datasetId: 'sales',
        query: { datasetId: 'sales', dimensions: ['month'], aggregations: [{ field: 'revenue', op: 'sum', as: 'rev' }] },
      },
      {
        id: 'w-old',
        type: 'kpi',
        title: 'Legacy Margin',
        position: { x: 6, y: 0, w: 6, h: 2 },
        datasetId: 'sales',
      },
    ],
    filters: [
      { id: 'f-region', field: 'region', operator: 'eq', value: 'EMEA', scope: 'global' },
    ],
    filterControls: [
      { id: 'fc-region', datasetId: 'sales', field: 'region', label: 'Region', kind: 'select' },
    ],
  });
}

describe('Studio optional revision comparison with @pallattu/diff', () => {
  it('groups widget, layout, filter, and metadata changes from serialized revisions', () => {
    const rev1 = serializeDeckConfig(createSampleRevisionA());

    const rev2Config = createSampleRevisionA();
    rev2Config.revision = 2;
    rev2Config.title = 'Executive Revenue (EMEA & APAC)';
    rev2Config.layout = { columns: 12, rowHeight: 80, gap: 16 };
    // Modify + move w-rev, remove w-old, add w-tbl
    rev2Config.widgets = [
      {
        ...rev2Config.widgets[0]!,
        title: 'Monthly Net Revenue',
        position: { x: 0, y: 0, w: 8, h: 4 },
      },
      {
        id: 'w-tbl',
        type: 'table',
        title: 'Regional Breakdown',
        position: { x: 8, y: 0, w: 4, h: 4 },
        datasetId: 'sales',
      },
    ];
    // Modify f-region, add f-tier and filter control fc-tier
    rev2Config.filters = [
      { id: 'f-region', field: 'region', operator: 'in', value: ['EMEA', 'APAC'], scope: 'global' },
      { id: 'f-tier', field: 'tier', operator: 'eq', value: 'Enterprise', scope: 'global' },
    ];
    rev2Config.filterControls = [
      ...rev2Config.filterControls!,
      { id: 'fc-tier', datasetId: 'sales', field: 'tier', label: 'Tier', kind: 'select' },
    ];

    const rev2 = serializeDeckConfig(rev2Config);
    const diff = compareDeckRevisions(rev1, rev2, { diffJson });

    expect(diff.hasChanges).toBe(true);
    expect(diff.summary.widgets).toEqual({ added: 1, removed: 1, modified: 1 });
    expect(diff.summary.layout).toEqual({ gridChanged: 1, movedOrResized: 1, structureChanged: 0 });
    expect(diff.summary.filters).toEqual({ added: 2, removed: 0, modified: 1 });
    expect(diff.summary.metadataChanged).toBeGreaterThanOrEqual(2);

    const modifiedRev = diff.widgets.find((w) => w.widgetId === 'w-rev');
    expect(modifiedRev?.status).toBe('modified');
    expect(modifiedRev?.changedFields).toEqual(['title']);

    const movedRev = diff.layout.find((l) => l.kind === 'widget-position' && l.widgetId === 'w-rev');
    expect(movedRev?.status).toBe('modified');
    expect(movedRev?.before).toEqual({ x: 0, y: 0, w: 6, h: 4 });
    expect(movedRev?.after).toEqual({ x: 0, y: 0, w: 8, h: 4 });

    expect(diff.jsonDiff.schemaVersion).toBe(1);
    expect(diff.jsonDiff.kind).toBe('json');
    expect(diff.jsonDiff.summary.totalChanges).toBeGreaterThan(0);

    const summaryLines = formatDeckRevisionSummary(diff);
    expect(summaryLines.some((line) => line.includes('Widget added: "Regional Breakdown" [w-tbl]'))).toBe(true);
    expect(summaryLines.some((line) => line.includes('Layout modified: Widget "Monthly Net Revenue" layout'))).toBe(true);
    expect(summaryLines.some((line) => line.includes('Filter modified (filter): region in'))).toBe(true);
  });

  it('normalizes in-memory configs through supported serialized JSON rules and honors ignoreKeys', () => {
    const base = createSampleRevisionA();
    base.widgets[0]!.options = { valueFormat: 'currency' };
    const withFunctionFormatter: DeckConfig = {
      ...base,
      widgets: [
        {
          ...base.widgets[0]!,
          options: {
            valueFormat: 'currency',
            formatValue: (n: number) => `$${n}`,
          },
        },
        base.widgets[1]!,
      ],
    };

    const normalized = normalizeDeckRevisionSnapshot(withFunctionFormatter);
    expect(normalized.widgets[0]?.options?.formatValue).toBeUndefined();
    expect(normalized.widgets[0]?.options?.valueFormat).toBe('currency');

    const revB = createSampleRevisionA();
    revB.widgets[0]!.options = { valueFormat: 'currency' };
    revB.revision = 9;
    const diff = compareDeckRevisions(withFunctionFormatter, revB, {
      diffJson,
      ignoreKeys: ['revision'],
    });
    expect(diff.hasChanges).toBe(false);
    expect(formatDeckRevisionSummary(diff)).toEqual(['No changes between revisions.']);
  });

  it('rejects malformed revision JSON or invalid DeckConfig inputs', () => {
    const valid = serializeDeckConfig(createSampleRevisionA());
    expect(() => compareDeckRevisions('{bad json', valid, { diffJson })).toThrow(
      /Invalid DeckConfig JSON/
    );
    expect(() =>
      compareDeckRevisions(valid, JSON.stringify({ version: 2, id: 'x', title: 'Bad', layout: {}, widgets: [], filters: [] }), {
        diffJson,
      })
    ).toThrow(/Invalid DeckConfig/);
  });
});
