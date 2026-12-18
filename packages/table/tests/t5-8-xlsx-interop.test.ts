import { describe, expect, it } from 'vitest';
import { toMultiSheetXlsx, toXlsx } from '../src/xlsx.js';
import { sanitizeSheetName } from '../src/xlsx-core.js';

interface ParsedZipEntry {
  name: string;
  data: Uint8Array;
  text: string;
  crc32: number;
}

const CRC32_TABLE = new Uint32Array(256);
for (let i = 0; i < 256; i++) {
  let c = i;
  for (let j = 0; j < 8; j++) {
    c = (c & 1) !== 0 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  }
  CRC32_TABLE[i] = c >>> 0;
}

function computeCrc32(bytes: Uint8Array): number {
  let crc = 0xffffffff;
  for (let i = 0; i < bytes.length; i++) {
    crc = CRC32_TABLE[(crc ^ bytes[i]!) & 0xff]! ^ (crc >>> 8);
  }
  return (crc ^ 0xffffffff) >>> 0;
}

function parseZipArchive(archive: Uint8Array): Map<string, ParsedZipEntry> {
  const view = new DataView(archive.buffer, archive.byteOffset, archive.byteLength);
  const decoder = new TextDecoder();

  // Locate End of Central Directory (EOCD)
  let eocdOffset = -1;
  for (let pos = archive.length - 22; pos >= 0; pos--) {
    if (view.getUint32(pos, true) === 0x06054b50) {
      eocdOffset = pos;
      break;
    }
  }
  expect(eocdOffset).toBeGreaterThanOrEqual(0);

  const totalEntries = view.getUint16(eocdOffset + 10, true);
  const centralOffset = view.getUint32(eocdOffset + 16, true);
  const result = new Map<string, ParsedZipEntry>();

  let cdPos = centralOffset;
  for (let i = 0; i < totalEntries; i++) {
    expect(view.getUint32(cdPos, true)).toBe(0x02014b50);
    const cdCrc = view.getUint32(cdPos + 16, true);
    const compSize = view.getUint32(cdPos + 20, true);
    const uncompSize = view.getUint32(cdPos + 24, true);
    const nameLen = view.getUint16(cdPos + 28, true);
    const extraLen = view.getUint16(cdPos + 30, true);
    const commentLen = view.getUint16(cdPos + 32, true);
    const localOffset = view.getUint32(cdPos + 42, true);
    const name = decoder.decode(archive.subarray(cdPos + 46, cdPos + 46 + nameLen));

    // Verify matching local file header
    expect(view.getUint32(localOffset, true)).toBe(0x04034b50);
    const localCrc = view.getUint32(localOffset + 14, true);
    const localNameLen = view.getUint16(localOffset + 26, true);
    const localExtraLen = view.getUint16(localOffset + 28, true);
    expect(localCrc).toBe(cdCrc);
    expect(compSize).toBe(uncompSize);

    const dataStart = localOffset + 30 + localNameLen + localExtraLen;
    const data = archive.subarray(dataStart, dataStart + uncompSize);
    expect(computeCrc32(data)).toBe(cdCrc);

    result.set(name, {
      name,
      data,
      text: decoder.decode(data),
      crc32: cdCrc,
    });
    cdPos += 46 + nameLen + extraLen + commentLen;
  }

  expect(result.size).toBe(totalEntries);
  return result;
}

function unescapeXmlEntities(value: string): string {
  return value
    .replace(/&apos;/g, "'")
    .replace(/&quot;/g, '"')
    .replace(/&gt;/g, '>')
    .replace(/&lt;/g, '<')
    .replace(/&amp;/g, '&');
}

function extractWorkbookSheets(workbookXml: string): Array<{ name: string; sheetId: number; rId: string }> {
  const sheets: Array<{ name: string; sheetId: number; rId: string }> = [];
  const re = /<sheet\s+name="([^"]*)"\s+sheetId="(\d+)"\s+r:id="([^"]*)"\/>/g;
  let match: RegExpExecArray | null;
  while ((match = re.exec(workbookXml)) !== null) {
    sheets.push({
      name: unescapeXmlEntities(match[1]!),
      sheetId: Number(match[2]),
      rId: match[3]!,
    });
  }
  return sheets;
}

describe('T5.8: Workbook interoperability and OOXML validation', () => {
  it('normalizes apostrophes, long names, blanks, forbidden chars, and reserved names', () => {
    expect(sanitizeSheetName("'Q1 Summary'")).toBe('Q1 Summary');
    expect(sanitizeSheetName("'''LeadingAndTrailing'''")).toBe('LeadingAndTrailing');
    expect(sanitizeSheetName("'''")).toBe('Sheet1');
    expect(sanitizeSheetName('   ')).toBe('Sheet1');
    expect(sanitizeSheetName('[\\/?*:]')).toBe('Sheet1');
    expect(sanitizeSheetName('History')).toBe('History Sheet');
    expect(sanitizeSheetName('history')).toBe('history Sheet');

    // Truncating at 31 chars must not leave a trailing apostrophe or trailing space
    const thirtySpacesThenQuote = `${'A'.repeat(30)}'Tail`;
    const sanitizedLong = sanitizeSheetName(thirtySpacesThenQuote);
    expect(sanitizedLong.length).toBeLessThanOrEqual(31);
    expect(sanitizedLong.startsWith("'")).toBe(false);
    expect(sanitizedLong.endsWith("'")).toBe(false);
    expect(sanitizedLong).toBe('A'.repeat(30));
  });

  it('produces repair-free OOXML archives with case-insensitively unique valid tabs', () => {
    const columns = [
      { key: 'account', label: 'Account' },
      { key: 'notes', label: 'Notes' },
    ];
    const rows = [
      { account: 'North & South <Co>', notes: '  Line 1\nLine 2  ' },
      { account: '=SUM(A1:A2)', notes: '\u0000Control\u0008Chars' },
    ];

    const bytes = toMultiSheetXlsx([
      { name: 'Report', columns, rows },
      { name: 'report', columns, rows },
      { name: 'REPORT', columns, rows },
      { name: "'Quarter Summary'", columns, rows },
      { name: "'''", columns, rows },
      { name: '   ', columns, rows },
      { name: `${'Quarterly_Revenue_Detail_2026_Region'}'Extra`, columns, rows },
      { name: `${'Quarterly_Revenue_Detail_2026_Region'}-Two`, columns, rows },
      { name: 'History', columns, rows },
    ]);

    const zip = parseZipArchive(bytes);
    expect(zip.has('[Content_Types].xml')).toBe(true);
    expect(zip.has('_rels/.rels')).toBe(true);
    expect(zip.has('xl/workbook.xml')).toBe(true);
    expect(zip.has('xl/_rels/workbook.xml.rels')).toBe(true);
    expect(zip.has('xl/styles.xml')).toBe(true);

    const workbookXml = zip.get('xl/workbook.xml')!.text;
    const relsXml = zip.get('xl/_rels/workbook.xml.rels')!.text;
    const contentTypesXml = zip.get('[Content_Types].xml')!.text;

    const sheets = extractWorkbookSheets(workbookXml);
    expect(sheets).toHaveLength(9);

    const lowerSeen = new Set<string>();
    const seenIds = new Set<number>();
    for (let i = 0; i < sheets.length; i++) {
      const sheet = sheets[i]!;
      expect(sheet.name.length).toBeGreaterThanOrEqual(1);
      expect(sheet.name.length).toBeLessThanOrEqual(31);
      expect(sheet.name.startsWith("'")).toBe(false);
      expect(sheet.name.endsWith("'")).toBe(false);
      expect(/[\\/?*[\]:]/.test(sheet.name)).toBe(false);
      expect(sheet.name.toLowerCase()).not.toBe('history');

      const lower = sheet.name.toLowerCase();
      expect(lowerSeen.has(lower)).toBe(false);
      lowerSeen.add(lower);

      expect(seenIds.has(sheet.sheetId)).toBe(false);
      seenIds.add(sheet.sheetId);

      // Cross-check relationship target, content type override, and worksheet XML entry
      const expectedTarget = `worksheets/sheet${i + 1}.xml`;
      expect(relsXml).toContain(`Id="${sheet.rId}"`);
      expect(relsXml).toContain(`Target="${expectedTarget}"`);
      expect(contentTypesXml).toContain(`PartName="/xl/${expectedTarget}"`);

      const sheetXml = zip.get(`xl/${expectedTarget}`)?.text ?? '';
      expect(sheetXml).toContain('<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">');
      expect(sheetXml).toContain('</worksheet>');
      // XML 1.0 illegal control characters stripped & xml:space preserved for multiline text
      expect(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/.test(sheetXml)).toBe(false);
      expect(sheetXml).toContain('North &amp; South &lt;Co&gt;');
      expect(sheetXml).toContain('<t xml:space="preserve">  Line 1\nLine 2  </t>');
    }

    expect(sheets.map((s) => s.name)).toEqual([
      'Report',
      'report (2)',
      'REPORT (3)',
      'Quarter Summary',
      'Sheet5',
      'Sheet6',
      'Quarterly_Revenue_Detail_2026_R',
      'Quarterly_Revenue_Detail_20 (2)',
      'History Sheet',
    ]);
  });

  it('normalizes single-sheet toXlsx edge-case names cleanly', () => {
    const bytes = toXlsx([{ a: 1 }], [{ key: 'a', label: 'A' }], {
      sheetName: "''[Invalid/Name]:2026''",
    });
    const zip = parseZipArchive(bytes);
    const sheets = extractWorkbookSheets(zip.get('xl/workbook.xml')!.text);
    expect(sheets).toHaveLength(1);
    expect(sheets[0]!.name).toBe('Invalid Name  2026');
  });
});
