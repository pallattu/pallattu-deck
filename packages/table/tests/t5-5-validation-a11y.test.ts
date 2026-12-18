import { describe, expect, it, vi } from 'vitest';
import { EditHistoryStack } from '../src/edit-engine.js';
import { resolveTableMessages } from '../src/messages.js';
import { commitDraftChanges, stageDraftCellChange } from '../src/table-drafts.js';
import {
  announceTableStatus,
  focusFirstInvalidTableCell,
  getInvalidTableDraftCells,
  saveTableDrafts,
} from '../src/table-editing-coordinator.js';
import type { TableCoordinatorHooks, TableRuntime } from '../src/table-runtime.js';
import type { TableDraftCellChange, TableOptions, TableRow } from '../src/types.js';

function createDraftSaveHarness(optionsOverride: Partial<TableOptions> = {}) {
  const messages = resolveTableMessages();
  const columns = [
    { key: 'id', label: 'ID' },
    {
      key: 'budget',
      label: 'Budget',
      editable: true,
      validate: (value: unknown) => (Number(value) < 0 ? 'Must be zero or greater' : null),
    },
    { key: 'notes', label: 'Notes', editable: true },
  ];
  let rows: TableRow[] = [
    { id: 'R-1', budget: 100, notes: 'ok' },
    { id: 'R-2', budget: 200, notes: 'ok' },
    { id: 'R-3', budget: 300, notes: 'ok' },
    { id: 'R-4', budget: 400, notes: 'ok' },
    { id: 'R-5', budget: 500, notes: 'ok' },
  ];
  let opts: TableOptions = {
    rows,
    rowKey: 'id',
    columns,
    editable: true,
    editMode: 'batch',
    ...optionsOverride,
  };
  const draftChanges = new Map<string, TableDraftCellChange>();
  const draftRevisions = new Map<string, number>();
  let revSeq = 0;
  let saveSeq = 0;
  let activeSaveId: number | null = null;
  let saving = false;
  let statusText: string | null = null;
  const announcements: string[] = [];
  const draftBarRenders: Array<{ saving: boolean; statusText: string | null }> = [];
  const editHistory = new EditHistoryStack();

  const stage = (rowKey: string, colKey: string, value: unknown) => {
    const idx = rows.findIndex((r) => r.id === rowKey);
    const row = rows[idx]!;
    const col = columns.find((c) => c.key === colKey);
    stageDraftCellChange(
      draftChanges,
      { row, index: idx },
      col,
      rowKey,
      value,
      draftRevisions,
      () => ++revSeq,
      opts,
      messages
    );
  };

  const runSave = () =>
    commitDraftChanges({
      allDrafts: Array.from(draftChanges.values()).map((d) => ({ ...d })),
      draftChanges,
      draftRevisions,
      editHistory,
      messages,
      getOptions: () => ({ ...opts, rows }),
      setOptions: (next) => {
        opts = next;
        rows = next.rows;
      },
      getColumns: () => columns,
      getDataEpoch: () => 1,
      isDestroyed: () => false,
      isSaving: () => saving,
      setSaving: (next) => {
        saving = next;
      },
      beginSave: () => {
        const id = ++saveSeq;
        activeSaveId = id;
        saving = true;
        return id;
      },
      getActiveSaveId: () => activeSaveId,
      endSave: (saveId) => {
        if (activeSaveId === saveId) {
          activeSaveId = null;
          saving = false;
        }
      },
      setStatusText: (text) => {
        statusText = text;
      },
      announceStatus: (text) => {
        if (text) announcements.push(text);
      },
      findDataRowByKey: (rk) => {
        const idx = rows.findIndex((r) => r.id === rk);
        return idx >= 0 ? { row: rows[idx]!, index: idx } : null;
      },
      recomputeRows: () => {},
      renderDraftBar: () => {
        draftBarRenders.push({ saving, statusText });
      },
      renderVisibleRows: () => {},
      getDraftChangesSnapshot: () => Array.from(draftChanges.values()).map((d) => ({ ...d })),
    });

  return {
    stage,
    runSave,
    draftChanges,
    announcements,
    draftBarRenders,
    getRows: () => rows,
  };
}

describe('T5.5: Validation and keyboard recovery', () => {
  it('announces failed, partial, and retried draft saves strictly once without duplicate bar renders', async () => {
    const harness = createDraftSaveHarness({
      onSaveDrafts: async (drafts) => {
        const rejectedRows: Record<string, string> = {};
        for (const d of drafts) {
          if (d.rowKey === 'R-2' && Number(d.draftValue) === 999) {
            rejectedRows[d.rowKey] = 'Server quota exceeded';
          }
        }
        return {
          acceptedRowKeys: drafts.map((d) => d.rowKey).filter((rk) => !rejectedRows[rk]),
          rejectedRows,
        };
      },
    });

    // Validation failure announces once
    harness.stage('R-1', 'budget', -5);
    const valRes = await harness.runSave();
    expect(valRes.validationErrors).toBe(1);
    expect(harness.announcements).toHaveLength(1);
    expect(harness.announcements[0]).toContain('1 validation');
    expect(harness.draftBarRenders).toHaveLength(1);

    // Fix R-1 and stage rejecting R-2 -> partial save: R-1 saved, R-2 saveError set
    harness.announcements.length = 0;
    harness.draftBarRenders.length = 0;
    harness.stage('R-1', 'budget', 150);
    harness.stage('R-2', 'budget', 999);
    const partialRes = await harness.runSave();
    expect(partialRes.savedRowKeys).toEqual(['R-1']);
    expect(partialRes.rejectedRows['R-2']).toBe('Server quota exceeded');
    expect(harness.announcements).toHaveLength(1);
    expect(harness.announcements[0]).toContain('Saved 1 row');
    expect(harness.announcements[0]).toContain('1 failed');
    // Expect two renders: 1 while saving begins, 1 for final outcome (with saving = false)
    expect(harness.draftBarRenders).toEqual([
      { saving: true, statusText: 'Saving draft changes...' },
      { saving: false, statusText: harness.announcements[0]! },
    ]);

    // Fix R-2 and retry -> succeeds with single announcement
    harness.announcements.length = 0;
    harness.draftBarRenders.length = 0;
    harness.stage('R-2', 'budget', 250);
    const retryRes = await harness.runSave();
    expect(retryRes.savedRowKeys).toEqual(['R-2']);
    expect(harness.announcements).toHaveLength(1);
    expect(harness.announcements[0]).toContain('Saved');
    expect(harness.draftBarRenders).toHaveLength(2);
    expect(harness.draftBarRenders[1]!.saving).toBe(false);
  });

  it('deduplicates announceTableStatus calls and resets deduplication on saveTableDrafts', async () => {
    const announcer = { textContent: '' };
    let attempts = 0;
    const columns = [
      { key: 'id', label: 'ID' },
      { key: 'budget', label: 'Budget', editable: true },
    ];
    const rows = [{ id: 'R-1', budget: 100 }];
    let setCount = 0;
    const trackedAnnouncer = new Proxy(announcer, {
      set(target, prop, value) {
        if (prop === 'textContent' && value) setCount++;
        (target as Record<string | symbol, unknown>)[prop] = value;
        return true;
      },
    });
    const rt = {
      dom: { liveAnnouncerEl: trackedAnnouncer as unknown as HTMLElement, rootEl: {}, scrollerEl: {} },
      messages: resolveTableMessages(),
      options: {
        rows,
        rowKey: 'id',
        columns,
        editable: true,
        editMode: 'batch',
        onSaveDrafts: async () => {
          attempts++;
          throw new Error('Offline');
        },
      },
      columns,
      processedRows: rows,
      hiddenColumns: new Set<string>(),
      columnOrder: ['id', 'budget'],
      draftChanges: new Map<string, TableDraftCellChange>([
        [
          'R-1\0budget',
          {
            rowKey: 'R-1',
            columnKey: 'budget',
            originalValue: 100,
            draftValue: 200,
            validationError: null,
            saveError: null,
          },
        ],
      ]),
      draftRevisions: new Map<string, number>(),
      editHistory: new EditHistoryStack(),
      destroyed: false,
      dataEpoch: 1,
      savingDrafts: false,
      draftSaveSeq: 0,
      activeDraftSaveId: null,
      lastDraftStatusText: null,
      lastAnnouncedStatus: null,
      remoteModel: null,
    } as unknown as TableRuntime;

    const hooks = {
      recomputeRows: vi.fn(),
      renderDraftBar: vi.fn(),
      renderVisibleRows: vi.fn(),
    } as unknown as TableCoordinatorHooks;

    announceTableStatus(rt, 'Hello');
    announceTableStatus(rt, 'Hello');
    expect(setCount).toBe(1);

    setCount = 0;
    await saveTableDrafts(rt, hooks);
    await saveTableDrafts(rt, hooks);
    expect(attempts).toBe(2);
    // Each failed save resets lastAnnouncedStatus and announces cleanly once
    expect(setCount).toBe(2);
    expect(announcer.textContent).toContain('Offline');
  });

  it('orders invalid draft cells by row then column and jumps across pagination pages', () => {
    const columns = [
      { key: 'id', label: 'ID' },
      { key: 'budget', label: 'Budget', editable: true },
      { key: 'notes', label: 'Notes', editable: true },
    ];
    const rows: TableRow[] = [
      { id: 'R-1', budget: 100, notes: 'a' },
      { id: 'R-2', budget: 200, notes: 'b' },
      { id: 'R-3', budget: 300, notes: 'c' },
      { id: 'R-4', budget: 400, notes: 'd' },
    ];
    const rt = {
      dom: {
        scrollerEl: { scrollLeft: 0, focus: vi.fn() },
        viewportEl: { querySelectorAll: () => [] },
      },
      options: { rows, rowKey: 'id', columns, pagination: { pageSize: 2 }, editable: true, editMode: 'batch' },
      columns,
      processedRows: rows,
      hiddenColumns: new Set<string>(),
      collapsedColumnGroups: new Set<string>(),
      pinnedColumns: new Map<string, 'left' | 'right'>(),
      columnOrder: ['id', 'budget', 'notes'],
      displayRows: rows.slice(0, 2).map((row, dataIndex) => ({ kind: 'data' as const, row, dataIndex })),
      currentPage: 0,
      pageSize: 2,
      rowEditSession: null,
      remoteModel: null,
      groupBy: undefined,
      draftChanges: new Map<string, TableDraftCellChange>([
        [
          'R-4\0notes',
          {
            rowKey: 'R-4',
            columnKey: 'notes',
            originalValue: 'd',
            draftValue: '',
            validationError: 'Required',
            saveError: null,
          },
        ],
        [
          'R-3\0budget',
          {
            rowKey: 'R-3',
            columnKey: 'budget',
            originalValue: 300,
            draftValue: -10,
            validationError: null,
            saveError: 'Save rejected',
          },
        ],
      ]),
    } as unknown as TableRuntime;

    const invalid = getInvalidTableDraftCells(rt);
    expect(invalid.map((d) => `${d.rowKey}:${d.columnKey}`)).toEqual(['R-3:budget', 'R-4:notes']);

    const startCellEdit = vi.fn(() => true);
    const setPage = vi.fn((nextPage: number) => {
      rt.currentPage = nextPage;
      const slice = rows.slice(nextPage * rt.pageSize, (nextPage + 1) * rt.pageSize);
      rt.displayRows = slice.map((row, idx) => ({
        kind: 'data' as const,
        row,
        dataIndex: nextPage * rt.pageSize + idx,
      }));
    });
    const hooks = {
      setPage,
      ensureRowVisible: vi.fn(),
      ensureColumnVisible: vi.fn(),
      renderHeader: vi.fn(),
      renderVisibleRows: vi.fn(),
      startCellEdit,
      setColumnVisibility: vi.fn(),
      expandAllGroups: vi.fn(),
    } as unknown as TableCoordinatorHooks;

    const target = focusFirstInvalidTableCell(rt, hooks);
    expect(setPage).toHaveBeenCalledWith(1);
    expect(target).toEqual({ rowKey: 'R-3', columnKey: 'budget' });
    expect(startCellEdit).toHaveBeenCalledWith('R-3', 'budget');
  });
});
