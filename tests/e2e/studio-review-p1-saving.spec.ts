import { expect, test } from '@playwright/test';

const PACKED_BASE = 'http://127.0.0.1:4179';

test('Deck review P1 (DK01-DK08): save baselines, conflict pause, single failure announcement, reconnect revision, NL staleness, and undo viewer state', async ({
  page,
}) => {
  const errors: string[] = [];
  page.on('pageerror', (err) => errors.push(err.message));
  page.on('console', (msg) => {
    if (msg.type() === 'error') errors.push(msg.text());
  });

  await page.goto(`${PACKED_BASE}/studio.html`);

  const result = await page.evaluate(async () => {
    const {
      Deck,
      createDefaultConfig,
      createNaturalLanguageAuthoringAdapter,
      registerDeckElement,
    } = await import('@pallattu/deck');
    registerDeckElement();

    const host = document.createElement('div');
    host.style.width = '1100px';
    host.style.height = '640px';
    document.body.appendChild(host);

    const announcements: string[] = [];
    const sent: Array<{ id: string; rev: number }> = [];
    let mode: 'ok' | 'conflict' | 'race-error' = 'ok';
    let raceOldResolve: ((v: { revision: number }) => void) | null = null;
    let raceNewReject: ((e: unknown) => void) | null = null;
    let raceCalls = 0;

    const deck = new Deck({
      config: createDefaultConfig({
        id: 'rep-a',
        title: 'Report A',
        revision: 7,
        pages: [
          { id: 'p1', title: 'Page 1' },
          { id: 'p2', title: 'Page 2' },
        ],
        activePageId: 'p1',
        widgets: [
          {
            id: 'w1',
            type: 'text',
            title: 'Card 1',
            pageId: 'p1',
            position: { x: 0, y: 0, w: 6, h: 2 },
            options: { content: 'hello' },
          },
        ],
      }),
      mode: 'edit',
      autosaveDelayMs: 60,
      onSave: async (cfg, meta) => {
        sent.push({ id: cfg.id, rev: meta.revision });
        if (mode === 'conflict') return { conflict: true, revision: 9 };
        if (mode === 'race-error') {
          raceCalls += 1;
          if (raceCalls === 1) {
            return await new Promise<{ revision: number }>((res) => {
              raceOldResolve = res;
            });
          }
          return await new Promise<{ revision: number }>((_res, rej) => {
            raceNewReject = rej;
          });
        }
        return { revision: meta.revision + 1 };
      },
    });
    deck.mount(host);

    const liveEl = host.querySelector('[aria-live="polite"]');
    const observer = new MutationObserver(() => {
      const txt = liveEl?.textContent?.trim();
      if (txt) announcements.push(txt);
    });
    if (liveEl) {
      observer.observe(liveEl, { childList: true, characterData: true, subtree: true });
    }

    // 1. DK04 + DK01: save advances 7 -> 8, load B at 20 resets baseline cleanly
    deck.updateWidget('w1', { title: 'Card 1 Edited' });
    await deck.save();
    const revAfterSave = deck.exportConfig().revision;
    const badgeAfterSave =
      host.querySelector('[data-pd-save-status]')?.textContent?.trim() ?? '';

    deck.updateWidget('w1', { title: 'Unsaved before load' });
    deck.loadConfig(
      createDefaultConfig({
        id: 'rep-b',
        title: 'Report B',
        revision: 20,
        widgets: [
          {
            id: 'wb1',
            type: 'text',
            title: 'B Card',
            position: { x: 0, y: 0, w: 6, h: 2 },
            options: { content: 'b' },
          },
        ],
      })
    );
    await new Promise((r) => setTimeout(r, 120));
    const statusAfterLoadB = deck.getSaveStatus();
    const sentCountAfterLoadB = sent.length;

    // 2. DK03: conflict pauses autosave and manual save while keeping base rev & latest draft
    mode = 'conflict';
    deck.updateWidget('wb1', { title: 'Conflict Draft 1' });
    await deck.save();
    const conflictBadge =
      host.querySelector('[data-pd-save-status]')?.textContent?.trim() ?? '';
    deck.updateWidget('wb1', { title: 'Conflict Draft 2' });
    await new Promise((r) => setTimeout(r, 120));
    await deck.save();
    const sentCountDuringConflict = sent.length;
    const conflictDraftTitle = deck.getSaveStatus().draftConfig?.widgets[0]?.title;

    // Resolve and verify DK05 single failure announcement
    deck.resolveSaveConflict({ revision: 25 });
    mode = 'race-error';
    announcements.length = 0;
    deck.updateWidget('wb1', { title: 'Race 1' });
    const pOld = deck.save();
    deck.updateWidget('wb1', { title: 'Race 2' });
    const pNew = deck.save().catch(() => 'rejected');
    raceNewReject?.(new Error('Newest disk error'));
    await pNew;
    raceOldResolve?.({ revision: 26 });
    await pOld;
    const statusAfterRace = deck.getSaveStatus();
    const errorAnnouncements = announcements.filter((a) => a.includes('Save failed'));

    // 3. DK07 + DK08: NL proposal rejected on edit, undo keeps interactive filter & page
    deck.loadConfig(
      createDefaultConfig({
        id: 'rep-c',
        title: 'Report C',
        revision: 1,
        pages: [
          { id: 'p1', title: 'One' },
          { id: 'p2', title: 'Two' },
        ],
        activePageId: 'p1',
        widgets: [
          {
            id: 'wc1',
            type: 'text',
            title: 'Original',
            pageId: 'p1',
            position: { x: 0, y: 0, w: 6, h: 2 },
            options: { content: 'c' },
          },
        ],
      })
    );
    const adapter = createNaturalLanguageAuthoringAdapter({
      generateProposal: ({ config }) => ({
        nextConfig: { ...config, title: 'AI Title' },
      }),
    });
    const staleProposal = await adapter.propose('rename', deck);
    deck.updateWidget('wc1', { title: 'Renamed' });
    const staleApplied = staleProposal.apply();
    deck.setFilters([{ id: 'f1', field: 'region', operator: 'eq', value: 'west' }]);
    deck.setActivePage('p2');
    deck.undo();
    const afterUndo = {
      title: deck.exportConfig().widgets[0]?.title,
      filterValue: deck.exportConfig().filters[0]?.value,
      activePageId: deck.getActivePageId(),
    };

    // 4. DK04 Web Component reconnect preserves accepted revision
    const wc = document.createElement('pallattu-deck');
    wc.config = createDefaultConfig({ id: 'wc-1', title: 'WC', revision: 7 });
    document.body.appendChild(wc);
    await wc.deck!.save();
    wc.remove();
    document.body.appendChild(wc);
    const wcRestoredRev = wc.deck!.exportConfig().revision;
    wc.remove();

    observer.disconnect();
    deck.destroy();
    host.remove();

    return {
      revAfterSave,
      badgeAfterSave,
      statusAfterLoadB,
      sentCountAfterLoadB,
      conflictBadge,
      sentCountDuringConflict,
      conflictDraftTitle,
      statusAfterRace,
      errorAnnouncementCount: errorAnnouncements.length,
      staleApplied,
      afterUndo,
      wcRestoredRev,
    };
  });

  expect(result.revAfterSave).toBe(8);
  expect(result.badgeAfterSave).toBe('Saved (rev 8)');
  expect(result.statusAfterLoadB).toMatchObject({ status: 'clean', revision: 20 });
  expect(result.sentCountAfterLoadB).toBe(1);
  expect(result.conflictBadge).toBe('Conflict (base rev 20, remote rev 9)');
  expect(result.sentCountDuringConflict).toBe(2);
  expect(result.conflictDraftTitle).toBe('Conflict Draft 2');
  expect(result.statusAfterRace).toMatchObject({
    status: 'error',
    error: 'Newest disk error',
  });
  expect(result.errorAnnouncementCount).toBe(1);
  expect(result.staleApplied).toBe(false);
  expect(result.afterUndo).toEqual({
    title: 'Original',
    filterValue: 'west',
    activePageId: 'p2',
  });
  expect(result.wcRestoredRev).toBe(8);
  expect(errors).toEqual([]);
});
