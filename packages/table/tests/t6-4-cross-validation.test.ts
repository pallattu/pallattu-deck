import { describe, expect, it } from 'vitest';
import {
  buildProposedRowsSnapshot,
  runCrossValidation,
} from '../src/cross-validation.js';
import type { TableColumn, TableDraftCellChange, TableOptions, TableRow } from '../src/types.js';

const columns: TableColumn[] = [
  { key: 'id', label: 'ID' },
  { key: 'accountCode', label: 'Account Code', editable: true },
  { key: 'startDate', label: 'Start Date', editor: 'date', editable: true },
  { key: 'endDate', label: 'End Date', editor: 'date', editable: true },
];

describe('T6.4 cross-field and cross-row validation', () => {
  it('evaluates cross-field date ranges and cross-row duplicate account codes without mutating caller rows', async () => {
    const rows: TableRow[] = [
      { id: 'R1', accountCode: 'ACC-100', startDate: '2026-06-10', endDate: '2026-06-20' },
      { id: 'R2', accountCode: 'ACC-200', startDate: '2026-06-01', endDate: '2026-06-15' },
    ];
    const drafts = new Map<string, TableDraftCellChange>([
      [
        'R1\u0000endDate',
        {
          rowKey: 'R1',
          columnKey: 'endDate',
          originalValue: '2026-06-20',
          draftValue: '2026-06-05',
          validationError: null,
          saveError: null,
        },
      ],
      [
        'R2\u0000accountCode',
        {
          rowKey: 'R2',
          columnKey: 'accountCode',
          originalValue: 'ACC-200',
          draftValue: 'ACC-100',
          validationError: null,
          saveError: null,
        },
      ],
    ]);

    const options: TableOptions = {
      rows,
      columns,
      rowKey: 'id',
      validateRow: ({ proposedRow }) => {
        const s = String(proposedRow.startDate ?? '');
        const e = String(proposedRow.endDate ?? '');
        if (s && e && e < s) {
          return {
            startDate: 'Start date must be on or before end date',
            endDate: 'End date cannot precede start date',
          };
        }
        return null;
      },
      validateBatch: ({ proposedRows }) => {
        const byCode = new Map<string, string[]>();
        for (const r of proposedRows) {
          const code = String(r.accountCode ?? '').trim();
          const rk = String(r.id);
          const list = byCode.get(code) ?? [];
          list.push(rk);
          byCode.set(code, list);
        }
        const errs: Array<{ rowKey: string; columnKey: string; message: string }> = [];
        for (const [code, keys] of byCode.entries()) {
          if (keys.length > 1) {
            for (const rk of keys) {
              errs.push({
                rowKey: rk,
                columnKey: 'accountCode',
                message: `Duplicate account code "${code}"`,
              });
            }
          }
        }
        return errs;
      },
    };

    const snapshot = buildProposedRowsSnapshot(rows, options, columns, drafts);
    expect(snapshot.proposedRows[0]!.endDate).toBe('2026-06-05');
    expect(snapshot.proposedRows[1]!.accountCode).toBe('ACC-100');
    // Caller rows stay unmutated
    expect(rows[0]!.endDate).toBe('2026-06-20');
    expect(rows[1]!.accountCode).toBe('ACC-200');

    const errs = await runCrossValidation({
      rows,
      options,
      columns,
      draftChanges: drafts,
      signal: new AbortController().signal,
    });
    expect(errs).toEqual([
      { rowKey: 'R1', columnKey: 'startDate', message: 'Start date must be on or before end date' },
      { rowKey: 'R1', columnKey: 'endDate', message: 'End date cannot precede start date' },
      { rowKey: 'R1', columnKey: 'accountCode', message: 'Duplicate account code "ACC-100"' },
      { rowKey: 'R2', columnKey: 'accountCode', message: 'Duplicate account code "ACC-100"' },
    ]);
  });

  it('aborts and ignores superseded async validation results when signal aborts', async () => {
    const rows: TableRow[] = [
      { id: 'R1', accountCode: 'ACC-1', startDate: '2026-06-10', endDate: '2026-06-20' },
    ];
    const drafts = new Map<string, TableDraftCellChange>([
      [
        'R1\u0000endDate',
        {
          rowKey: 'R1',
          columnKey: 'endDate',
          originalValue: '2026-06-20',
          draftValue: '2026-06-01',
          validationError: null,
          saveError: null,
        },
      ],
    ]);

    const controller = new AbortController();
    const options: TableOptions = {
      rows,
      columns,
      rowKey: 'id',
      validateRow: async () => {
        await new Promise((r) => setTimeout(r, 15));
        return { endDate: 'Stale error' };
      },
    };
    const pending = runCrossValidation({
      rows,
      options,
      columns,
      draftChanges: drafts,
      signal: controller.signal,
    });
    controller.abort();
    const errs = await pending;
    expect(errs).toEqual([]);
  });
});
