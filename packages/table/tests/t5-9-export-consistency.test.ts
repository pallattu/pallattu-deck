import { describe, expect, it } from 'vitest';
import { buildSelectionTsv } from '../src/cell-range.js';
import { buildTablePrintHtml, toCsv } from '../src/csv.js';
import type { TableColumn, TableRow } from '../src/types.js';
import { toXlsx } from '../src/xlsx.js';

function readZipEntryText(archive: Uint8Array, targetName: string): string {
  const view = new DataView(archive.buffer, archive.byteOffset, archive.byteLength);
  const decoder = new TextDecoder();
  let eocd = -1;
  for (let i = archive.length - 22; i >= 0; i--) {
    if (view.getUint32(i, true) === 0x06054b50) {
      eocd = i;
      break;
    }
  }
  const total = view.getUint16(eocd + 10, true);
  let cd = view.getUint32(eocd + 16, true);
  for (let i = 0; i < total; i++) {
    const size = view.getUint32(cd + 24, true);
    const nameLen = view.getUint16(cd + 28, true);
    const extraLen = view.getUint16(cd + 30, true);
    const commentLen = view.getUint16(cd + 32, true);
    const localOff = view.getUint32(cd + 42, true);
    const name = decoder.decode(archive.subarray(cd + 46, cd + 46 + nameLen));
    if (name === targetName) {
      const lName = view.getUint16(localOff + 26, true);
      const lExtra = view.getUint16(localOff + 28, true);
      const start = localOff + 30 + lName + lExtra;
      return decoder.decode(archive.subarray(start, start + size));
    }
    cd += 46 + nameLen + extraLen + commentLen;
  }
  return '';
}

describe('T5.9: Consistent clipboard and export value contracts', () => {
  const createdAt = new Date('2026-06-15T14:30:00.000Z');
  const sharedColumns: TableColumn[] = [
    { key: 'id', label: 'ID' },
    { key: 'occurredAt', label: 'Date' },
    {
      key: 'amount',
      label: 'Amount',
      valueFormat: { type: 'number', decimals: 2, locale: 'de-DE' },
    },
    {
      key: 'derivedDouble',
      label: 'Double',
      valueGetter: (row) => Number(row.amount ?? 0) * 2,
      valueFormat: { type: 'number', decimals: 1, locale: 'de-DE' },
    },
    { key: 'notes', label: 'Notes' },
  ];

  const sharedRows: TableRow[] = [
    {
      id: 'R-1',
      occurredAt: createdAt,
      amount: -42.5,
      notes: 'Line 1\nLine 2',
    },
    {
      id: 'R-2',
      occurredAt: '2026-06-16',
      amount: 1234.5,
      notes: '=SUM(A1:A2)',
    },
    {
      id: 'R-3',
      occurredAt: '2026-06-17',
      amount: 10,
      notes: '+CMD|calc!A0',
    },
    {
      id: 'R-4',
      occurredAt: '2026-06-18',
      amount: 20,
      notes: '-@cmd()',
    },
    {
      id: 'R-5',
      occurredAt: '2026-06-19',
      amount: 30,
      notes: '@run',
    },
  ];

  it('produces aligned semantics across TSV, CSV, XLSX, and Print HTML on one shared fixture', () => {
    const coords = sharedRows.flatMap((r) =>
      sharedColumns.map((c) => ({ rowKey: String(r.id), columnKey: c.key }))
    );
    const tsv = buildSelectionTsv(
      coords,
      sharedColumns,
      (rk) => {
        const idx = sharedRows.findIndex((r) => r.id === rk);
        return idx >= 0 ? { row: sharedRows[idx]!, index: idx } : null;
      },
      true
    );

    const csv = toCsv(sharedRows, sharedColumns, { escapeFormulas: true, locale: 'de-DE' });
    const xlsxBytes = toXlsx(sharedRows, sharedColumns, { escapeFormulas: true });
    const sheetXml = readZipEntryText(xlsxBytes, 'xl/worksheets/sheet1.xml');
    const printHtml = buildTablePrintHtml(sharedRows, sharedColumns, 'Shared Fixture', undefined, 'de-DE');

    // 1. Dates: ISO-8601 in TSV/CSV/Print; numeric Excel date serial in XLSX
    expect(tsv).toContain('2026-06-15T14:30:00.000Z');
    expect(csv).toContain('2026-06-15T14:30:00.000Z');
    expect(printHtml).toContain('2026-06-15T14:30:00.000Z');
    expect(sheetXml).toContain('<c r="B2" t="n" s="2"><v>');

    // 2. Locale-formatted numbers & derived valueGetter columns
    // Negative locale numbers stay unescaped in CSV while derived columns are evaluated identically
    const formattedNeg = new Intl.NumberFormat('de-DE', {
      maximumFractionDigits: 2,
      minimumFractionDigits: 0,
    }).format(-42.5);
    const formattedDerived = new Intl.NumberFormat('de-DE', {
      maximumFractionDigits: 1,
      minimumFractionDigits: 0,
    }).format(-85);
    expect(tsv).toContain('-42.5\t-85');
    expect(csv).toContain(`"${formattedNeg}",${formattedDerived}`);
    expect(printHtml).toContain(`<td>${formattedNeg}</td><td>${formattedDerived}</td>`);
    expect(sheetXml).toContain('<v>-42.5</v>');
    expect(sheetXml).toContain('<v>-85</v>');

    // 3. Multiline text preserved across all four outputs
    expect(tsv).toContain('"Line 1\nLine 2"');
    expect(csv).toContain('"Line 1\nLine 2"');
    expect(sheetXml).toContain('<t xml:space="preserve">Line 1\nLine 2</t>');
    expect(printHtml).toContain('white-space: pre-wrap;');
    expect(printHtml).toContain('<td>Line 1\nLine 2</td>');

    // 4. Formula strings neutralized in CSV/XLSX, HTML-escaped in Print, exact for TSV round-trip
    for (const payload of ['=SUM(A1:A2)', '+CMD|calc!A0', '-@cmd()', '@run']) {
      expect(csv).toContain(`'${payload}`);
      expect(sheetXml).toContain(`&apos;${payload}`);
      expect(tsv).toContain(payload);
    }
    expect(printHtml).toContain('<td>=SUM(A1:A2)</td>');
  });

  it('escapes formula strings beginning with minus when source is a string rather than a number', () => {
    const csv = toCsv(
      [{ text: '-1,234.50', num: -1234.5 }],
      [
        { key: 'text', label: 'Text' },
        { key: 'num', label: 'Number', valueFormat: { type: 'number', decimals: 2, locale: 'en-US' } },
      ],
      { escapeFormulas: true }
    );
    expect(csv).toContain('"\'-1,234.50","-1,234.5"');
  });
});
