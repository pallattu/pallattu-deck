import { performance } from 'node:perf_hooks';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createServer } from 'vite';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');

const vite = await createServer({
  root: ROOT,
  logLevel: 'silent',
  server: { middlewareMode: true },
  appType: 'custom',
});

try {
  const cellRange = await vite.ssrLoadModule('/packages/table/src/cell-range.ts');
  const rowSpans = await vite.ssrLoadModule('/packages/table/src/row-spans.ts');

  const ROW_COUNT = 50_000;
  const rows = Array.from({ length: ROW_COUNT }, (_, i) => ({
    id: `R-${i}`,
    group: `Grp-${Math.floor(i / 4)}`,
    a: i + 1,
    b: (i % 100) + 10,
    c: (i % 50) * 2.5,
    d: i % 7 === 0 ? 'Hold' : 'Active',
  }));

  const columns = [
    { key: 'id', label: 'ID', width: 90 },
    {
      key: 'group',
      label: 'Group',
      width: 120,
      rowSpan: (_row, dataIndex) => (dataIndex % 4 === 0 ? 4 : 1),
    },
    { key: 'a', label: 'A', width: 90, editable: true },
    { key: 'b', label: 'B', width: 90, editable: true },
    { key: 'c', label: 'C', width: 90, editable: true },
    { key: 'd', label: 'D', width: 100, editable: true },
  ];

  const options = { rows, rowKey: 'id', columns, editable: true };
  const displayRows = rows.map((row, dataIndex) => ({ kind: 'data', row, dataIndex }));

  const coords = cellRange.resolveSelectedCellRange(
    [
      {
        start: { rowKey: 'R-44900', columnKey: 'a' },
        end: { rowKey: 'R-49899', columnKey: 'd' },
      },
    ],
    null,
    null,
    columns,
    displayRows,
    options
  ); // 5,000 rows x 4 cols = 20,000 cells

  const linearFindRow = (rk) => {
    for (let i = 0; i < rows.length; i++) {
      if (rows[i].id === rk) return { row: rows[i], index: i };
    }
    return null;
  };

  // Mimic pre-T5.6 unmemoized loop over all coords with linear lookup on each coord
  const baselineSummaryLinear = () => {
    let count = 0;
    let sum = 0;
    for (const c of coords) {
      const hit = linearFindRow(c.rowKey);
      if (hit) {
        count++;
        const v = hit.row[c.columnKey];
        if (typeof v === 'number') sum += v;
      }
    }
    return { count, sum };
  };

  const indexedLookupFactory = () => {
    const map = new Map();
    for (let i = 0; i < rows.length; i++) {
      map.set(rows[i].id, { row: rows[i], index: i });
    }
    return (rk) => map.get(rk) ?? null;
  };
  const indexedFindRow = indexedLookupFactory();

  const naiveBackwardRowSpan = (startIndex, endIndex, col) => {
    let r = 0;
    let found = null;
    while (r < startIndex) {
      const prev = displayRows[r];
      if (!prev || prev.kind !== 'data') {
        r += 1;
        continue;
      }
      const req = Math.floor(col.rowSpan(prev.row, prev.dataIndex));
      if (req <= 1) {
        r += 1;
        continue;
      }
      let effective = 1;
      while (effective < req && r + effective < displayRows.length) {
        const next = displayRows[r + effective];
        if (!next || next.kind !== 'data') break;
        effective += 1;
      }
      if (r + effective > startIndex) {
        found = { anchorDisplayIndex: r, remainingSpan: Math.min(endIndex, r + effective) - startIndex };
      }
      r += effective;
    }
    return found;
  };

  const percentile = (vals, p) => {
    const sorted = [...vals].sort((a, b) => a - b);
    return Number((sorted[Math.min(sorted.length - 1, Math.floor((sorted.length - 1) * p))] ?? 0).toFixed(3));
  };

  const measure = (runs, fn) => {
    const times = [];
    for (let i = 0; i < runs; i++) {
      const t0 = performance.now();
      fn(i);
      times.push(performance.now() - t0);
    }
    return { medianMs: percentile(times, 0.5), p95Ms: percentile(times, 0.95) };
  };

  const baselineSummary = measure(1, () => baselineSummaryLinear());
  // Reset memoized index cost included in cold run
  const tIndexStart = performance.now();
  const coldIndexLookup = indexedLookupFactory();
  const coldSummaryRes = cellRange.computeTableSelectionSummary(coords, columns, coldIndexLookup);
  const indexedColdSummaryMs = Number((performance.now() - tIndexStart).toFixed(3));

  const indexedWarmSummary = measure(10, () =>
    cellRange.computeTableSelectionSummary(coords, columns, indexedFindRow)
  );
  const indexedTsv = measure(5, () => cellRange.buildSelectionTsv(coords, columns, indexedFindRow, true));
  const indexedFillDown = measure(5, () =>
    cellRange.buildFillDownResult(coords, columns, options, indexedFindRow)
  );

  const spanCol = columns[1];
  const naiveSpanScroll = measure(10, (iter) =>
    naiveBackwardRowSpan(49_900 + iter, 49_925 + iter, spanCol)
  );

  const freshDisplayRows = displayRows.slice();
  const tSpanCold = performance.now();
  const coldSegs = rowSpans.getCachedColumnRowSpanSegments(freshDisplayRows, spanCol);
  const coldAnchor = rowSpans.findCoveringRowSpanSegment(coldSegs, 49_902);
  const cachedSpanColdMs = Number((performance.now() - tSpanCold).toFixed(3));

  const cachedSpanWarmScroll = measure(20, (iter) => {
    const segs = rowSpans.getCachedColumnRowSpanSegments(freshDisplayRows, spanCol);
    return rowSpans.findCoveringRowSpanSegment(segs, 49_900 + iter);
  });

  if (globalThis.gc) globalThis.gc();
  const heapMb = Number((process.memoryUsage().heapUsed / (1024 * 1024)).toFixed(2));

  console.log(
    JSON.stringify(
      {
        rowCount: ROW_COUNT,
        selectionCells: coords.length,
        baselineSummaryLinearMs: baselineSummary.medianMs,
        indexedColdSummaryMs,
        indexedWarmSummary,
        indexedTsv,
        indexedFillDown,
        baselineRowSpanNearEndMs: naiveSpanScroll,
        cachedRowSpanColdBuildMs: cachedSpanColdMs,
        cachedRowSpanWarmScrollMs: cachedSpanWarmScroll,
        sampleSpanStart: coldAnchor?.startDisplayIndex ?? null,
        summaryCellCount: coldSummaryRes.cellCount,
        processHeapUsedMb: heapMb,
      },
      null,
      2
    )
  );
} finally {
  await vite.close();
}
