import { expect, test } from '@playwright/test';

const PACKED_TABLE_URL = 'http://127.0.0.1:4179/table-only.html';
const ADAPTERS_HARNESS_URL = 'http://127.0.0.1:4173/tests/e2e/fixtures/table-adapters-harness.html';

test.describe('Pallattu Table T5 workflows', () => {
  test('T5.1: runs shared edit, refresh, and rejection fixture through packed standalone table and <pallattu-table>', async ({
    page,
  }) => {
    const errors: string[] = [];
    page.on('console', (msg) => {
      if (msg.type() === 'error') errors.push(msg.text());
    });
    page.on('pageerror', (err) => errors.push(err.message));

    await page.goto(PACKED_TABLE_URL);
    await page.waitForSelector('.pt-table-root');

    const result = await page.evaluate(async () => {
      const mod = await import('/table-only/node_modules/@pallattu/table/dist/index.es.js');
      const { Table, registerTableElement } = mod;
      registerTableElement();

      const columns = [
        { key: 'id', label: 'Order', width: 100 },
        { key: 'account', label: 'Account', width: 150, editable: true },
        { key: 'amount', label: 'Amount', width: 110, editor: 'number', editable: true },
      ];

      // A. Packed standalone Table
      let hostRows = [
        { id: 'ORD-1', account: 'Northstar', amount: 1200 },
        { id: 'ORD-2', account: 'Harbor', amount: 850 },
      ];
      let baseOpts = {
        rows: hostRows,
        rowKey: 'id',
        editable: true,
        columns,
        onBeforeEditCommit: async (changes: Array<{ columnKey: string; nextValue: unknown }>) =>
          !changes.some((c) => c.columnKey === 'amount' && Number(c.nextValue) < 0),
        onCellEdit: (changes: Array<{ rowKey: string; columnKey: string; nextValue: unknown }>) => {
          const map = new Map(changes.map((c) => [`${c.rowKey}:${c.columnKey}`, c.nextValue]));
          hostRows = hostRows.map((r) =>
            map.has(`${r.id}:amount`) ? { ...r, amount: Number(map.get(`${r.id}:amount`)) } : r
          );
        },
      };

      const standaloneHost = document.createElement('div');
      standaloneHost.style.height = '220px';
      document.body.appendChild(standaloneHost);

      const tbl = new Table(standaloneHost, baseOpts);
      const standaloneRejected = !(await tbl.commitCellChanges([
        { rowKey: 'ORD-1', columnKey: 'amount', previousValue: 1200, nextValue: -50, row: hostRows[0]! },
      ]));
      const standaloneRollback = tbl.getRows()[0]?.amount === 1200;

      const standaloneAccepted = await tbl.commitCellChanges([
        { rowKey: 'ORD-1', columnKey: 'amount', previousValue: 1200, nextValue: 1450, row: hostRows[0]! },
      ]);
      // Presentation update keeping same external rows ref preserves edits and edit history
      tbl.update({ ...baseOpts, density: 'compact' });
      const standaloneUndoKeptOnSameRef = tbl.canUndoEdit && tbl.getRows()[0]?.amount === 1450;

      // Controlled refresh with new rows ref resets edit history
      hostRows = hostRows.map((r) => (r.id === 'ORD-1' ? { ...r, amount: 1800 } : { ...r }));
      tbl.update({ ...baseOpts, rows: hostRows });
      const standaloneUndoClearedOnNewRef = !tbl.canUndoEdit && tbl.getRows()[0]?.amount === 1800;
      tbl.destroy();
      const remounted = new Table(standaloneHost, { ...baseOpts, rows: hostRows });
      const standaloneRemountFromHost = remounted.getRows()[0]?.amount === 1800;
      remounted.destroy();
      standaloneHost.remove();

      // B. Packed <pallattu-table> Web Component
      let wcHostRows = [
        { id: 'ORD-1', account: 'Northstar', amount: 1200 },
        { id: 'ORD-2', account: 'Harbor', amount: 850 },
      ];
      const wc = document.createElement('pallattu-table') as any;
      wc.style.height = '220px';
      wc.options = {
        rows: wcHostRows,
        rowKey: 'id',
        editable: true,
        searchable: true,
        columns,
        onBeforeEditCommit: async (changes: Array<{ columnKey: string; nextValue: unknown }>) =>
          !changes.some((c) => c.columnKey === 'amount' && Number(c.nextValue) < 0),
        onCellEdit: (changes: Array<{ rowKey: string; columnKey: string; nextValue: unknown }>) => {
          const map = new Map(changes.map((c) => [`${c.rowKey}:${c.columnKey}`, c.nextValue]));
          wcHostRows = wcHostRows.map((r) =>
            map.has(`${r.id}:amount`) ? { ...r, amount: Number(map.get(`${r.id}:amount`)) } : r
          );
        },
      };
      document.body.appendChild(wc);

      const wcRejected = !(await wc.table.commitCellChanges([
        { rowKey: 'ORD-1', columnKey: 'amount', previousValue: 1200, nextValue: -50, row: wcHostRows[0]! },
      ]));
      const wcAccepted = await wc.table.commitCellChanges([
        { rowKey: 'ORD-1', columnKey: 'amount', previousValue: 1200, nextValue: 1450, row: wcHostRows[0]! },
      ]);
      wc.table.setSearchQuery('Northstar');

      // Disconnect & reconnect preserves committed edits and view state
      wc.remove();
      document.body.appendChild(wc);
      const wcPreservedAcrossReconnect =
        wc.table.getRows()[0]?.amount === 1450 && wc.table.getState().searchQuery === 'northstar';

      // Controlled refresh + remount
      wcHostRows = wcHostRows.map((r) => (r.id === 'ORD-1' ? { ...r, amount: 1800 } : { ...r }));
      wc.rows = wcHostRows;
      const wcRefreshed = wc.table.getRows()[0]?.amount === 1800;
      wc.remove();

      return {
        standaloneRejected,
        standaloneRollback,
        standaloneAccepted,
        standaloneUndoKeptOnSameRef,
        standaloneUndoClearedOnNewRef,
        standaloneRemountFromHost,
        wcRejected,
        wcAccepted,
        wcPreservedAcrossReconnect,
        wcRefreshed,
      };
    });

    expect(errors).toEqual([]);
    expect(result).toEqual({
      standaloneRejected: true,
      standaloneRollback: true,
      standaloneAccepted: true,
      standaloneUndoKeptOnSameRef: true,
      standaloneUndoClearedOnNewRef: true,
      standaloneRemountFromHost: true,
      wcRejected: true,
      wcAccepted: true,
      wcPreservedAcrossReconnect: true,
      wcRefreshed: true,
    });
  });

  test('T5.1: runs the same edit, refresh, and rejection fixture through React, Vue, Angular, and Svelte adapters', async ({
    page,
  }) => {
    const errors: string[] = [];
    page.on('console', (msg) => {
      if (msg.type() === 'error') errors.push(msg.text());
    });
    page.on('pageerror', (err) => errors.push(err.message));

    await page.goto(ADAPTERS_HARNESS_URL);
    const results = await page.evaluate(() => window.__runTableAdaptersOwnershipFixture!());

    expect(errors).toEqual([]);
    expect(results).toHaveLength(4);
    for (const r of results) {
      expect(r).toEqual({
        adapter: r.adapter,
        rejectedAmountPreserved: true,
        rejectedErrorShown: true,
        acceptedPersistedToHost: true,
        undoPreservedOnPresentationUpdate: true,
        undoClearedOnControlledRefresh: true,
        refreshedValueRendered: true,
        domCleanedOnUnmount: true,
        remountedFromHost: true,
      });
    }
  });
});
