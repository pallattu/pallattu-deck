import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  Deck,
  createDefaultConfig,
  createNaturalLanguageAuthoringAdapter,
  parseDeckConfig,
} from '../src/index.js';
import { PallattuDeckElement } from '../src/web-component.js';

function deferred<T>() {
  let resolve!: (value: T) => void;
  let reject!: (err: unknown) => void;
  const promise = new Promise<T>((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { promise, resolve, reject };
}

function makeTextWidget(id: string, title: string, pageId?: string) {
  return {
    id,
    type: 'text',
    title,
    ...(pageId ? { pageId } : {}),
    position: { x: 0, y: 0, w: 4, h: 2 },
    options: { content: title },
  };
}

describe('Deck review P1: saving, recovery, and edit history (DK01-DK08)', () => {
  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  it('DK01: resets save baseline and cancels autosave timers on loadConfig', async () => {
    vi.useFakeTimers();
    const saveCalls: Array<{ id: string; revision: number }> = [];

    const deck = new Deck({
      config: createDefaultConfig({ id: 'report-a', title: 'Report A', revision: 7 }),
      autosaveDelayMs: 100,
      onSave: async (config, meta) => {
        saveCalls.push({ id: config.id, revision: meta.revision });
        return { revision: meta.revision + 1 };
      },
    });

    deck.addWidget(makeTextWidget('w1', 'First'));
    await deck.save();
    expect(deck.getSaveStatus()).toMatchObject({ status: 'saved', revision: 8 });
    expect(saveCalls).toEqual([{ id: 'report-a', revision: 7 }]);

    // Trigger pending autosave timer for A before loading B
    deck.updateWidget('w1', { title: 'Unsaved A edit' });
    expect(deck.getSaveStatus().status).toBe('dirty');

    deck.loadConfig(createDefaultConfig({ id: 'report-b', title: 'Report B', revision: 20 }));
    expect(deck.getSaveStatus()).toMatchObject({ status: 'clean', revision: 20 });

    // Even after autosave delay elapses, no save should fire for B
    await vi.advanceTimersByTimeAsync(250);
    expect(saveCalls).toHaveLength(1);
    expect(deck.getSaveStatus()).toMatchObject({ status: 'clean', revision: 20 });

    // First edit on B should save against revision 20
    deck.addWidget(makeTextWidget('wb1', 'Widget on B'));
    expect(deck.getSaveStatus()).toMatchObject({ status: 'dirty', revision: 20 });
    await vi.advanceTimersByTimeAsync(120);
    expect(saveCalls).toEqual([
      { id: 'report-a', revision: 7 },
      { id: 'report-b', revision: 20 },
    ]);
    expect(deck.getSaveStatus()).toMatchObject({ status: 'saved', revision: 21 });

    deck.destroy();
  });

  it('DK02: ignores late success, failure, and conflict saves from prior loads (including same ID)', async () => {
    const saveSuccess = deferred<{ revision: number }>();
    const saveFail = deferred<{ revision: number }>();
    const saveConflict = deferred<{ revision: number; conflict: boolean }>();
    const saveEvents: Array<{ id: string; revision?: number }> = [];
    let call = 0;

    const deck = new Deck({
      config: createDefaultConfig({ id: 'same-id', title: 'A1', revision: 7 }),
      onSave: async () => {
        call += 1;
        if (call === 1) return saveSuccess.promise;
        if (call === 2) return saveFail.promise;
        return saveConflict.promise;
      },
    });
    deck.on('save', ({ config }) => saveEvents.push({ id: config.id, revision: config.revision }));

    // Late success after loading B
    deck.addWidget(makeTextWidget('w1', 'A1'));
    const p1 = deck.save();
    deck.loadConfig(createDefaultConfig({ id: 'report-b', title: 'B', revision: 20 }));
    saveSuccess.resolve({ revision: 8 });
    await p1;
    expect(deck.getSaveStatus()).toMatchObject({ status: 'clean', revision: 20 });
    expect(deck.exportConfig().revision).toBe(20);
    expect(saveEvents).toEqual([]);

    // Late rejection after reloading the same ID
    deck.addWidget(makeTextWidget('w2', 'B1'));
    const p2 = deck.save();
    deck.loadConfig(createDefaultConfig({ id: 'report-b', title: 'B Reloaded', revision: 30 }));
    saveFail.reject(new Error('old write failed'));
    await expect(p2).rejects.toThrow('old write failed');
    expect(deck.getSaveStatus()).toMatchObject({ status: 'clean', revision: 30 });
    expect(deck.getSaveStatus().error).toBeUndefined();

    // Late conflict after reloading the same ID again
    deck.addWidget(makeTextWidget('w3', 'B2'));
    const p3 = deck.save();
    deck.loadConfig(createDefaultConfig({ id: 'report-b', title: 'B Third', revision: 40 }));
    saveConflict.resolve({ revision: 35, conflict: true });
    await p3;
    expect(deck.getSaveStatus()).toMatchObject({ status: 'clean', revision: 40 });
    expect(saveEvents).toEqual([]);

    deck.destroy();
  });

  it('DK03: pauses manual and automatic writes on conflict and preserves base, remote revision, and draft', async () => {
    vi.useFakeTimers();
    const sent: Array<{ revision: number; titles: string[] }> = [];
    let shouldConflict = true;

    const deck = new Deck({
      config: createDefaultConfig({
        id: 'conflict-deck',
        title: 'Conflict Test',
        revision: 2,
        widgets: [makeTextWidget('w1', 'Base')],
      }),
      autosaveDelayMs: 50,
      onSave: async (config, meta) => {
        sent.push({
          revision: meta.revision,
          titles: config.widgets.map((w) => w.title),
        });
        if (shouldConflict) {
          return { conflict: true, revision: 9 };
        }
        return { revision: meta.revision + 1 };
      },
    });

    deck.updateWidget('w1', { title: 'Draft 1' });
    await deck.save();
    const conflictStatus = deck.getSaveStatus();
    expect(conflictStatus.status).toBe('conflict');
    expect(conflictStatus.revision).toBe(2);
    expect(conflictStatus.baseRevision).toBe(2);
    expect(conflictStatus.conflictRevision).toBe(9);
    expect(conflictStatus.draftConfig?.widgets[0]?.title).toBe('Draft 1');

    // Editing again must NOT clear conflict or trigger autosave or manual save
    deck.updateWidget('w1', { title: 'Draft 2' });
    await vi.advanceTimersByTimeAsync(200);
    await deck.save();
    expect(sent).toHaveLength(1);

    const statusAfterEdit = deck.getSaveStatus();
    expect(statusAfterEdit.status).toBe('conflict');
    expect(statusAfterEdit.baseRevision).toBe(2);
    expect(statusAfterEdit.conflictRevision).toBe(9);
    expect(statusAfterEdit.draftConfig?.widgets[0]?.title).toBe('Draft 2');

    // Explicit resolution resumes saving against remote revision 9
    shouldConflict = false;
    deck.resolveSaveConflict({ revision: 9 });
    expect(deck.getSaveStatus()).toMatchObject({ status: 'dirty', revision: 9 });
    await deck.save();
    expect(sent).toEqual([
      { revision: 2, titles: ['Draft 1'] },
      { revision: 9, titles: ['Draft 2'] },
    ]);
    expect(deck.getSaveStatus()).toMatchObject({ status: 'saved', revision: 10 });
    expect(deck.exportConfig().revision).toBe(10);

    deck.destroy();
  });

  it('DK04: keeps accepted revision in exported JSON, save events, undo, and Web Component reconnect', async () => {
    const savedRevisions: Array<number | undefined> = [];
    const deck = new Deck({
      config: createDefaultConfig({
        id: 'rev-deck',
        title: 'Rev Deck',
        revision: 7,
        widgets: [makeTextWidget('w1', 'Original')],
      }),
      onSave: async (_config, meta) => ({ revision: meta.revision + 1 }),
    });
    deck.on('save', ({ config }) => savedRevisions.push(config.revision));

    deck.updateWidget('w1', { title: 'Edited' });
    await deck.save();

    expect(deck.getSaveStatus()).toMatchObject({ status: 'saved', revision: 8 });
    expect(deck.exportConfig().revision).toBe(8);
    expect(parseDeckConfig(deck.exportConfigJSON()).revision).toBe(8);
    expect(savedRevisions).toEqual([8]);

    // Undo reverts widget title but cannot roll back accepted revision 8
    expect(deck.undo()).toBe(true);
    expect(deck.exportConfig().widgets[0]?.title).toBe('Original');
    expect(deck.exportConfig().revision).toBe(8);
    expect(deck.getSaveStatus()).toMatchObject({ status: 'dirty', revision: 8 });

    deck.destroy();

    // Web Component disconnect/reconnect preserves accepted revision (without onSave callback)
    vi.spyOn(Deck.prototype, 'mount').mockImplementation(function (this: Deck) {
      return this;
    });
    vi.spyOn(Deck.prototype, 'destroy').mockImplementation(() => {});

    const el = new PallattuDeckElement();
    Object.assign(el, {
      getAttribute: () => null,
      dispatchEvent: () => true,
    });
    el.config = createDefaultConfig({ id: 'wc-rev', title: 'WC Rev', revision: 7 });
    el.connectedCallback();
    await el.deck!.save();
    expect(el.deck!.exportConfig().revision).toBe(8);

    el.disconnectedCallback();
    el.connectedCallback();
    expect(el.deck!.exportConfig().revision).toBe(8);
    expect(el.deck!.getSaveStatus().revision).toBe(8);
  });

  it('DK05: keeps the latest save failure visible across both completion orders', async () => {
    // Order 1: reject newer save, then fulfill older save
    const old1 = deferred<{ revision: number }>();
    const new1 = deferred<{ revision: number }>();
    let call1 = 0;
    const deck1 = new Deck({
      config: createDefaultConfig({ id: 'err-1', revision: 1 }),
      onSave: async () => (++call1 === 1 ? old1.promise : new1.promise),
    });

    deck1.addWidget(makeTextWidget('w1', 'One'));
    const p1a = deck1.save();
    deck1.addWidget(makeTextWidget('w2', 'Two'));
    const p1b = deck1.save();

    new1.reject(new Error('Newest failure'));
    await expect(p1b).rejects.toThrow('Newest failure');
    expect(deck1.getSaveStatus().status).toBe('saving');

    old1.resolve({ revision: 2 });
    await p1a;
    expect(deck1.getSaveStatus()).toMatchObject({
      status: 'error',
      error: 'Newest failure',
    });
    deck1.destroy();

    // Order 2: fulfill older save, then reject newer save
    const old2 = deferred<{ revision: number }>();
    const new2 = deferred<{ revision: number }>();
    let call2 = 0;
    const deck2 = new Deck({
      config: createDefaultConfig({ id: 'err-2', revision: 1 }),
      onSave: async () => (++call2 === 1 ? old2.promise : new2.promise),
    });

    deck2.addWidget(makeTextWidget('w1', 'One'));
    const p2a = deck2.save();
    deck2.addWidget(makeTextWidget('w2', 'Two'));
    const p2b = deck2.save();

    old2.resolve({ revision: 2 });
    await p2a;
    expect(deck2.getSaveStatus().status).toBe('saving');

    new2.reject(new Error('Second failure'));
    await expect(p2b).rejects.toThrow('Second failure');
    expect(deck2.getSaveStatus()).toMatchObject({
      status: 'error',
      error: 'Second failure',
    });
    deck2.destroy();
  });

  it('DK06: schedules exactly one autosave after an obsolete rejection settles', async () => {
    vi.useFakeTimers();
    const save1 = deferred<{ revision: number }>();
    const save2 = deferred<{ revision: number }>();
    const snapshots: string[][] = [];
    let call = 0;

    const deck = new Deck({
      config: createDefaultConfig({ id: 'dk06', revision: 1 }),
      autosaveDelayMs: 50,
      onSave: async (config) => {
        call += 1;
        snapshots.push(config.widgets.map((w) => w.title));
        if (call === 1) return save1.promise;
        if (call === 2) return save2.promise;
        return { revision: (config.revision ?? 1) + 1 };
      },
    });

    deck.addWidget(makeTextWidget('w1', 'A'));
    const p1 = deck.save();
    deck.addWidget(makeTextWidget('w2', 'B'));
    const p2 = deck.save();

    // Accept save 2 while save 1 is still pending
    save2.resolve({ revision: 3 });
    await p2;

    // Make a new edit and let the debounce expire while save 1 is still in flight
    deck.addWidget(makeTextWidget('w3', 'C'));
    await vi.advanceTimersByTimeAsync(100);
    expect(call).toBe(2);

    // Reject obsolete save 1 -> coordinator must reschedule exactly one autosave for C
    save1.reject(new Error('stale failure'));
    await expect(p1).rejects.toThrow('stale failure');

    await vi.advanceTimersByTimeAsync(100);
    expect(call).toBe(3);
    expect(snapshots[2]).toEqual(['A', 'B', 'C']);
    expect(deck.getSaveStatus()).toMatchObject({ status: 'saved', revision: 4 });

    deck.destroy();
  });

  it('DK07: rejects stale NL authoring proposals after load or intervening edits', async () => {
    const deck = new Deck({
      config: createDefaultConfig({ id: 'report-a', title: 'Report A' }),
    });

    const adapter = createNaturalLanguageAuthoringAdapter({
      generateProposal: ({ config }) => ({
        explanation: 'Rename title',
        nextConfig: { ...config, title: 'Proposed Title' },
      }),
    });

    // Stale after loading another report
    const pLoad = await adapter.propose('rename', deck);
    deck.loadConfig(createDefaultConfig({ id: 'report-b', title: 'Report B' }));
    expect(pLoad.apply()).toBe(false);
    expect(deck.exportConfig().id).toBe('report-b');
    expect(deck.exportConfig().title).toBe('Report B');
    expect(deck.undo()).toBe(false);

    // Stale after reloading same report ID
    const pSameId = await adapter.propose('rename', deck);
    deck.loadConfig(createDefaultConfig({ id: 'report-b', title: 'Report B Fresh' }));
    expect(pSameId.apply()).toBe(false);
    expect(deck.exportConfig().title).toBe('Report B Fresh');

    // Stale after intervening edit on same report
    const pEdit = await adapter.propose('rename', deck);
    deck.addWidget(makeTextWidget('w1', 'Manual edit'));
    expect(pEdit.apply()).toBe(false);
    expect(deck.exportConfig().title).toBe('Report B Fresh');
    expect(deck.exportConfig().widgets).toHaveLength(1);

    // Fresh preview applies cleanly, and duplicate apply() is rejected
    const pFresh = await adapter.propose('rename', deck);
    expect(pFresh.apply()).toBe(true);
    expect(deck.exportConfig().title).toBe('Proposed Title');
    expect(pFresh.apply()).toBe(false);

    deck.destroy();
  });

  it('DK08: preserves interactive filters, parameters, and active page across undo/redo while undoing explicit filter edits', () => {
    const deck = new Deck({
      config: createDefaultConfig({
        id: 'dk08',
        pages: [
          { id: 'p1', title: 'Page 1' },
          { id: 'p2', title: 'Page 2' },
        ],
        activePageId: 'p1',
        widgets: [makeTextWidget('w1', 'Initial Title', 'p1')],
        parameters: [{ id: 'year', label: 'Year', type: 'number', defaultValue: 2025 }],
        parameterValues: { year: 2025 },
        filterControls: [
          {
            id: 'fc-region',
            datasetId: 'sales',
            field: 'region',
            label: 'Region',
            kind: 'select',
          },
        ],
        filters: [],
      }),
    });

    // Authoring edit, followed by interactive filter/parameter/page changes
    deck.updateWidget('w1', { title: 'Renamed Title' });
    deck.setFilters([{ id: 'fc-region', field: 'region', operator: 'eq', value: '1' }]);
    deck.setParameterValue('year', 2026);
    deck.setActivePage('p2');

    // Undo reverses widget rename only
    expect(deck.undo()).toBe(true);
    expect(deck.exportConfig().widgets[0]?.title).toBe('Initial Title');
    expect(deck.exportConfig().filters[0]?.value).toBe('1');
    expect(deck.getParameterValue('year')).toBe(2026);
    expect(deck.getActivePageId()).toBe('p2');

    // Further interactive changes before redo are also preserved
    deck.setFilters([{ id: 'fc-region', field: 'region', operator: 'eq', value: '2' }]);
    deck.setParameterValue('year', 2027);
    deck.setActivePage('p1');

    expect(deck.redo()).toBe(true);
    expect(deck.exportConfig().widgets[0]?.title).toBe('Renamed Title');
    expect(deck.exportConfig().filters[0]?.value).toBe('2');
    expect(deck.getParameterValue('year')).toBe(2027);
    expect(deck.getActivePageId()).toBe('p1');

    // Explicit filter edits (patch + removeFilterControl) still undo and redo
    const patchRes = deck.applyPatch({
      version: 1,
      operations: [
        {
          op: 'addFilter',
          filter: { id: 'patch-f', field: 'status', operator: 'eq', value: 'open' },
        },
      ],
    });
    expect(patchRes.applied).toBe(true);
    expect(deck.exportConfig().filters.some((f) => f.id === 'patch-f')).toBe(true);

    expect(deck.undo()).toBe(true);
    expect(deck.exportConfig().filters.some((f) => f.id === 'patch-f')).toBe(false);
    expect(deck.exportConfig().filters[0]?.value).toBe('2');

    expect(deck.redo()).toBe(true);
    expect(deck.exportConfig().filters.some((f) => f.id === 'patch-f')).toBe(true);

    // removeFilterControl clears its filter and undo restores both
    expect(deck.removeFilterControl('fc-region')).toBe(true);
    expect(deck.exportConfig().filters.some((f) => f.id === 'fc-region')).toBe(false);
    expect(deck.undo()).toBe(true);
    expect(deck.exportConfig().filterControls?.some((c) => c.id === 'fc-region')).toBe(true);
    expect(deck.exportConfig().filters.some((f) => f.id === 'fc-region')).toBe(true);

    deck.destroy();
  });
});
