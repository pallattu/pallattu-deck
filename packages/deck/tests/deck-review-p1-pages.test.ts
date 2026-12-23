import { describe, expect, it } from 'vitest';
import {
  Deck,
  createDefaultConfig,
  findParameterReferences,
  parseDeckConfig,
  serializeDeckConfig,
} from '../src/index.js';
import { buildDeckLayoutItems, nudgeDeckWidgetByKeyboard } from '../src/core/deck-widget-host.js';

function textWidget(
  id: string,
  title: string,
  position: { x: number; y: number; w: number; h: number },
  pageId?: string
) {
  return {
    id,
    type: 'text',
    title,
    ...(pageId ? { pageId } : {}),
    position,
    options: { content: title },
  };
}

describe('Deck review P1: page isolation, visibility, and deletion (DK09-DK18)', () => {
  it('DK09: defaults new widgets to active page across addWidget, duplicateWidget, and applyPatch while respecting explicit pageId', () => {
    const deck = new Deck({
      config: createDefaultConfig({
        id: 'dk09',
        pages: [
          { id: 'p1', title: 'Page 1' },
          { id: 'p2', title: 'Page 2' },
        ],
        activePageId: 'p2',
        widgets: [textWidget('w1', 'On P1', { x: 0, y: 0, w: 6, h: 3 }, 'p1')],
      }),
    });

    const added = deck.addWidget({ id: 'w2', type: 'text', title: 'Default P2' });
    expect(added.pageId).toBe('p2');
    expect(added.position.x).toBe(0);
    expect(added.position.y).toBe(0);

    const explicit = deck.addWidget({
      id: 'w3',
      type: 'text',
      title: 'Explicit P1',
      pageId: 'p1',
    });
    expect(explicit.pageId).toBe('p1');

    const dup = deck.duplicateWidget('w2');
    expect(dup?.pageId).toBe('p2');

    const patchRes = deck.applyPatch({
      version: 1,
      operations: [
        { op: 'addWidget', widget: { id: 'w4', type: 'text', title: 'Patch P2' } },
        {
          op: 'addWidget',
          widget: { id: 'w5', type: 'text', title: 'Patch P1', pageId: 'p1' },
        },
      ],
    });
    expect(patchRes.applied).toBe(true);
    expect(deck.exportConfig().widgets.find((w) => w.id === 'w4')?.pageId).toBe('p2');
    expect(deck.exportConfig().widgets.find((w) => w.id === 'w5')?.pageId).toBe('p1');

    deck.destroy();
  });

  it('DK10: restricts layout items and keyboard nudge collisions to the target page', () => {
    const deck = new Deck({
      config: createDefaultConfig({
        id: 'dk10',
        pages: [
          { id: 'pA', title: 'A' },
          { id: 'pB', title: 'B' },
        ],
        activePageId: 'pA',
        widgets: [
          textWidget('wA', 'Widget A', { x: 0, y: 0, w: 5, h: 4 }, 'pA'),
          textWidget('wB', 'Widget B', { x: 5, y: 0, w: 5, h: 4 }, 'pB'),
        ],
      }),
    });

    expect(buildDeckLayoutItems(deck.exportConfig(), 'pA').map((i) => i.id)).toEqual(['wA']);
    expect(buildDeckLayoutItems(deck.exportConfig(), 'pB').map((i) => i.id)).toEqual(['wB']);

    // Nudge wA right -> x moves from 0 to 1, wB on page B MUST stay at (5, 0)
    const announcements: string[] = [];
    nudgeDeckWidgetByKeyboard(
      {
        getConfig: () => deck.exportConfig(),
        updateWidgetPositions: (updates) => {
          for (const [id, pos] of Object.entries(updates)) {
            deck.updateWidget(id, { position: pos });
          }
        },
        announce: (m) => announcements.push(m),
        getMountedWidgets: () => new Map(),
      } as unknown as Parameters<typeof nudgeDeckWidgetByKeyboard>[0],
      'wA',
      1,
      0,
      false
    );

    const after = deck.exportConfig().widgets;
    expect(after.find((w) => w.id === 'wA')?.position).toMatchObject({ x: 1, y: 0 });
    expect(after.find((w) => w.id === 'wB')?.position).toMatchObject({ x: 5, y: 0 });
    expect(announcements.length).toBe(1);

    // Undo and redo must keep wB untouched
    deck.undo();
    expect(deck.exportConfig().widgets.find((w) => w.id === 'wB')?.position).toMatchObject({
      x: 5,
      y: 0,
    });
    deck.redo();
    expect(deck.exportConfig().widgets.find((w) => w.id === 'wB')?.position).toMatchObject({
      x: 5,
      y: 0,
    });

    deck.destroy();
  });

  it('DK11: clears off-page widget selection and emits widgetSelect across tab switch, action, Back, and bookmark', () => {
    const deck = new Deck({
      config: createDefaultConfig({
        id: 'dk11',
        pages: [
          { id: 'pA', title: 'A' },
          { id: 'pB', title: 'B' },
        ],
        activePageId: 'pA',
        widgets: [textWidget('wA', 'A Card', { x: 0, y: 0, w: 4, h: 2 }, 'pA')],
        actions: [
          {
            id: 'go-b',
            sourceWidgetId: 'wA',
            trigger: 'drillThrough',
            kind: 'navigatePage',
            targetPageId: 'pB',
          },
        ],
        bookmarks: [
          {
            id: 'bm-b',
            name: 'View B',
            activePageId: 'pB',
            filters: [],
          },
        ],
      }),
      mode: 'edit',
    });

    const selectedEvents: Array<string | null> = [];
    deck.on('widgetSelect', ({ widgetId }) => selectedEvents.push(widgetId));

    deck.selectWidget('wA');
    deck.setActivePage('pB');
    expect(deck.getSelectedWidgetId()).toBeNull();
    expect(selectedEvents).toEqual(['wA', null]);

    // Action navigatePage clears selection
    deck.setActivePage('pA');
    deck.selectWidget('wA');
    expect(deck.triggerAction('go-b', { field: 'region', value: 'NA' })).toBe(true);
    expect(deck.getActivePageId()).toBe('pB');
    expect(deck.getSelectedWidgetId()).toBeNull();

    // Navigate back preserves null, and bookmark switch clears selection
    deck.navigateBack();
    expect(deck.getActivePageId()).toBe('pA');
    deck.selectWidget('wA');
    deck.applyBookmark('bm-b');
    expect(deck.getActivePageId()).toBe('pB');
    expect(deck.getSelectedWidgetId()).toBeNull();

    deck.destroy();
  });

  it('DK15 & DK16: removes page sections, actions, and implicit first-page widgets atomically with valid JSON and undo', () => {
    const deck = new Deck({
      config: createDefaultConfig({
        id: 'dk15-16',
        pages: [
          { id: 'p1', title: 'Page 1' },
          { id: 'p2', title: 'Page 2' },
        ],
        activePageId: 'p1',
        sections: [
          { id: 'sec-p2', title: 'P2 Section', pageId: 'p2' },
          { id: 'sec-p1', title: 'P1 Implicit' },
        ],
        widgets: [
          // Implicit first-page widget (no pageId)
          textWidget('w-implicit', 'Implicit P1', { x: 0, y: 0, w: 6, h: 2 }),
          textWidget('w-p2', 'On P2', { x: 0, y: 0, w: 6, h: 2 }, 'p2'),
        ],
        actions: [
          {
            id: 'act-p2-to-p1',
            sourceWidgetId: 'w-p2',
            trigger: 'select',
            kind: 'navigatePage',
            targetPageId: 'p1',
          },
        ],
      }),
    });

    // Delete page 2: removes sec-p2, w-p2, and action from w-p2 -> p1
    expect(deck.removePage('p2')).toBe(true);
    const afterP2 = deck.exportConfig();
    expect(afterP2.pages?.map((p) => p.id)).toEqual(['p1']);
    expect(afterP2.sections?.some((s) => s.id === 'sec-p2')).toBe(false);
    expect(afterP2.widgets.map((w) => w.id)).toEqual(['w-implicit']);
    expect(afterP2.actions).toEqual([]);

    // Must serialize and reopen cleanly
    const reopened = parseDeckConfig(serializeDeckConfig(afterP2));
    expect(reopened.pages?.map((p) => p.id)).toEqual(['p1']);

    // Undo restores everything atomically
    expect(deck.undo()).toBe(true);
    expect(deck.exportConfig().pages?.map((p) => p.id)).toEqual(['p1', 'p2']);
    expect(deck.exportConfig().sections?.some((s) => s.id === 'sec-p2')).toBe(true);
    expect(deck.exportConfig().actions).toHaveLength(1);

    // DK16: deleting page 1 deletes implicit first-page widget & section instead of moving them to page 2
    expect(deck.removePage('p1')).toBe(true);
    const afterP1 = deck.exportConfig();
    expect(afterP1.pages?.map((p) => p.id)).toEqual(['p2']);
    expect(afterP1.widgets.map((w) => w.id)).toEqual(['w-p2']);
    expect(afterP1.sections?.map((s) => s.id)).toEqual(['sec-p2']);

    // Undo restores implicit widget, then test patch removePage cannot remove last page
    expect(deck.undo()).toBe(true);
    const patchDelP1 = deck.applyPatch({
      version: 1,
      operations: [{ op: 'removePage', pageId: 'p1' }],
    });
    expect(patchDelP1.applied).toBe(true);
    expect(deck.exportConfig().widgets.map((w) => w.id)).toEqual(['w-p2']);

    const patchDelLast = deck.applyPatch({
      version: 1,
      operations: [{ op: 'removePage', pageId: 'p2' }],
    });
    expect(patchDelLast.applied).toBe(false);

    deck.destroy();
  });

  it('DK17: removes comments, narrowLayout, drill filters, and actions with widget deletion so ID reuse inherits nothing', () => {
    const deck = new Deck({
      config: createDefaultConfig({
        id: 'dk17',
        widgets: [
          textWidget('w-target', 'Target', { x: 0, y: 0, w: 6, h: 2 }),
          textWidget('w-other', 'Other', { x: 6, y: 0, w: 6, h: 2 }),
        ],
        narrowLayout: [
          { widgetId: 'w-target', order: 0, hidden: true },
          { widgetId: 'w-other', order: 1 },
        ],
        actions: [
          {
            id: 'a1',
            sourceWidgetId: 'w-target',
            trigger: 'select',
            kind: 'filter',
          },
        ],
      }),
    });

    deck.addComment({ widgetId: 'w-target', author: 'Ana', text: 'Check this' });
    deck.drillDown('w-target', 'region', 'North');
    expect(deck.getComments('w-target')).toHaveLength(1);
    expect(deck.exportConfig().filters).toHaveLength(1);

    const filterEvents: number[] = [];
    deck.on('filterChange', ({ filters }) => filterEvents.push(filters.length));

    expect(deck.removeWidget('w-target')).toBe(true);
    expect(deck.getComments('w-target')).toHaveLength(0);
    expect(deck.getNarrowLayout().map((n) => n.widgetId)).toEqual(['w-other']);
    expect(deck.getNarrowLayout()[0]?.order).toBe(0);
    expect(deck.exportConfig().filters).toHaveLength(0);
    expect(deck.getActions()).toHaveLength(0);
    expect(filterEvents).toEqual([0]);

    // Reusing the same ID inherits zero prior dependencies
    deck.addWidget(textWidget('w-target', 'Reused', { x: 0, y: 0, w: 6, h: 2 }));
    expect(deck.getComments('w-target')).toHaveLength(0);
    expect(deck.getNarrowLayout().some((n) => n.widgetId === 'w-target')).toBe(false);
    expect(deck.exportConfig().filters).toHaveLength(0);

    // Undo remove-of-reused, then undo deletion restores dependencies in one step
    expect(deck.undo()).toBe(true);
    expect(deck.undo()).toBe(true);
    expect(deck.getComments('w-target')).toHaveLength(1);
    expect(deck.getNarrowLayout().find((n) => n.widgetId === 'w-target')?.hidden).toBe(true);
    expect(deck.exportConfig().filters).toHaveLength(1);
    expect(deck.getActions()).toHaveLength(1);

    deck.destroy();
  });

  it('DK18: diagnoses missing parameters and guards removeParameter with replaceWith or cleanupReferences', () => {
    const deck = new Deck({
      config: createDefaultConfig({
        id: 'dk18',
        parameters: [
          { id: 'showSec', label: 'Show Section', type: 'boolean', defaultValue: true },
          { id: 'altShow', label: 'Alt Show', type: 'boolean', defaultValue: true },
          { id: 'metric', label: 'Metric', type: 'string', defaultValue: 'revenue' },
        ],
        sections: [
          {
            id: 's1',
            title: 'Main',
            visibleWhen: { parameterId: 'showSec', operator: 'isTrue' },
          },
        ],
        widgets: [
          {
            id: 'w1',
            type: 'chart',
            title: 'Metric {{paramLabel.metric}}',
            position: { x: 0, y: 0, w: 6, h: 3 },
            visibleWhen: {
              match: 'and',
              rules: [{ parameterId: 'showSec', operator: 'isTrue' }],
            },
            query: {
              datasetId: 'sales',
              aggregations: [{ field: '$param.metric', op: 'sum', as: 'total' }],
            },
          },
        ],
      }),
      datasets: [{ id: 'sales', rows: [{ revenue: 100 }] }],
    });

    expect(findParameterReferences(deck.exportConfig(), 'showSec')).toHaveLength(2);
    expect(findParameterReferences(deck.exportConfig(), 'metric').length).toBeGreaterThanOrEqual(2);

    // Unqualified removal of referenced parameter throws without mutating config
    expect(() => deck.removeParameter('showSec')).toThrow(/Cannot remove parameter "showSec"/);
    expect(deck.getParameters().some((p) => p.id === 'showSec')).toBe(true);

    // Replace with altShow rewrites both section and nested widget rule atomically
    expect(deck.removeParameter('showSec', { replaceWith: 'altShow' })).toBe(true);
    expect(deck.getParameters().some((p) => p.id === 'showSec')).toBe(false);
    expect(deck.diagnose().filter((d) => d.code === 'UNKNOWN_PARAMETER')).toEqual([]);
    expect(deck.exportConfig().sections?.[0]?.visibleWhen).toEqual({
      parameterId: 'altShow',
      operator: 'isTrue',
    });

    // Undo brings showSec and its original references back
    expect(deck.undo()).toBe(true);
    expect(deck.getParameters().some((p) => p.id === 'showSec')).toBe(true);

    // cleanupReferences removes visibility rule and inlines query/title tokens
    expect(deck.removeParameter('showSec', { cleanupReferences: true })).toBe(true);
    expect(deck.exportConfig().sections?.[0]?.visibleWhen).toBeUndefined();
    expect(deck.exportConfig().widgets[0]?.visibleWhen).toBeUndefined();
    expect(deck.diagnose().filter((d) => d.code === 'UNKNOWN_PARAMETER')).toEqual([]);

    expect(deck.removeParameter('metric', { cleanupReferences: true })).toBe(true);
    expect(deck.exportConfig().widgets[0]?.title).toBe('Metric revenue');
    expect(deck.exportConfig().widgets[0]?.query?.aggregations?.[0]?.field).toBe('revenue');
    expect(deck.diagnose().filter((d) => d.code === 'UNKNOWN_PARAMETER')).toEqual([]);

    // Explicit unknown parameter reference in loaded config triggers diagnostic error
    deck.loadConfig(
      createDefaultConfig({
        id: 'dk18-diag',
        widgets: [
          {
            id: 'w-bad',
            type: 'text',
            title: 'Hidden',
            position: { x: 0, y: 0, w: 4, h: 2 },
            visibleWhen: { parameterId: 'missingParam', operator: 'isTrue' },
          },
        ],
      })
    );
    const missingDiag = deck.diagnose().find((d) => d.code === 'UNKNOWN_PARAMETER');
    expect(missingDiag).toBeDefined();
    expect(missingDiag?.severity).toBe('error');

    deck.destroy();
  });
});
