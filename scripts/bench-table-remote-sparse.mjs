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
  const { RemoteRowModel } = await vite.ssrLoadModule('/packages/table/src/remote-row-model.ts');
  const { buildRemoteDisplayRows } = await vite.ssrLoadModule('/packages/table/src/remote-view.ts');

  const TOTAL_ROWS = 1_000_000;
  const BLOCK_SIZE = 100;
  const MAX_CACHED_BLOCKS = 5;

  const flatSource = {
    blockSize: BLOCK_SIZE,
    maxCachedBlocks: MAX_CACHED_BLOCKS,
    getRows: async (req) => {
      const end = Math.min(TOTAL_ROWS, req.endRow);
      const rows = [];
      for (let i = req.startRow; i < end; i++) {
        rows.push({ id: `R-${i}`, region: 'Global', value: i });
      }
      return { totalRows: TOTAL_ROWS, rows };
    },
  };

  // 1. Baseline comparison: dense 1M array creation vs sparse virtual proxy
  if (globalThis.gc) globalThis.gc();
  const heapDenseBefore = process.memoryUsage().heapUsed;
  const tDense0 = performance.now();
  const dense = new Array(TOTAL_ROWS);
  for (let i = 0; i < TOTAL_ROWS; i++) {
    dense[i] = { kind: 'loading', dataIndex: i };
  }
  const denseBuildMs = Number((performance.now() - tDense0).toFixed(2));
  const denseHeapMb = Number(
    ((process.memoryUsage().heapUsed - heapDenseBefore) / (1024 * 1024)).toFixed(2)
  );
  // Release dense before sparse measurement
  dense.length = 0;

  if (globalThis.gc) globalThis.gc();
  const heapSparseBefore = process.memoryUsage().heapUsed;

  const flatModel = new RemoteRowModel(flatSource, () => {});
  const tInit0 = performance.now();
  flatModel.ensureRange(0, 40, { sorts: [], searchQuery: '', columnFilters: {} });
  await new Promise((r) => setTimeout(r, 20));
  const initProjection = buildRemoteDisplayRows(flatModel, new Set());
  const sparseInitialLoadMs = Number((performance.now() - tInit0).toFixed(3));

  const tJump0 = performance.now();
  flatModel.ensureRange(950_000, 950_040, { sorts: [], searchQuery: '', columnFilters: {} });
  await new Promise((r) => setTimeout(r, 20));
  const jumpProjection = buildRemoteDisplayRows(flatModel, new Set());
  const deepJumpMs = Number((performance.now() - tJump0).toFixed(3));
  const jumpRowKind = jumpProjection.displayRows[950_005]?.kind;

  // Evict cache by fetching distinct blocks -> verify bounded cache & replacement cost
  const replaceTimes = [];
  for (let b = 0; b < 8; b++) {
    const start = b * 50_000;
    const t0 = performance.now();
    flatModel.ensureRange(start, start + 30, { sorts: [], searchQuery: '', columnFilters: {} });
    await new Promise((r) => setTimeout(r, 5));
    const proj = buildRemoteDisplayRows(flatModel, new Set());
    // Access visible slice of 25 rows at current position
    void proj.displayRows[start];
    void proj.displayRows[start + 24];
    replaceTimes.push(performance.now() - t0);
  }
  const blockReplaceBuildTimes = [];
  for (let i = 0; i < 10; i++) {
    const t0 = performance.now();
    const proj = buildRemoteDisplayRows(flatModel, new Set());
    void proj.displayRows[950_005];
    blockReplaceBuildTimes.push(performance.now() - t0);
  }

  // 2. Grouped remote with 1,000,000 children inside an expanded group
  const groupedSource = {
    blockSize: BLOCK_SIZE,
    maxCachedBlocks: MAX_CACHED_BLOCKS,
    getRows: async (req) => {
      if ((req.groupPath ?? []).length === 0) {
        return {
          totalRows: TOTAL_ROWS,
          rows: [],
          groups: [
            {
              groupKey: 'region::All',
              label: 'All',
              path: ['All'],
              childCount: TOTAL_ROWS,
            },
          ],
        };
      }
      const end = Math.min(TOTAL_ROWS, req.endRow);
      const rows = [];
      for (let i = req.startRow; i < end; i++) {
        rows.push({ id: `G-${i}`, region: 'All', value: i });
      }
      return { totalRows: TOTAL_ROWS, rows };
    },
  };
  const groupedModel = new RemoteRowModel(groupedSource, () => {});
  groupedModel.ensureRange(0, 20, {
    sorts: [],
    searchQuery: '',
    columnFilters: {},
    groupKeys: ['region'],
  });
  await new Promise((r) => setTimeout(r, 15));
  const expanded = new Set(['region::All']);
  groupedModel.ensureGroupChildren(
    ['All'],
    { sorts: [], searchQuery: '', columnFilters: {}, groupKeys: ['region'] },
    950_000,
    950_020
  );
  await new Promise((r) => setTimeout(r, 15));

  const tGrouped0 = performance.now();
  const groupedProj = buildRemoteDisplayRows(groupedModel, expanded);
  const groupedBuildMs = Number((performance.now() - tGrouped0).toFixed(3));
  const groupedJumpRow = groupedProj.displayRows[950_001];

  if (globalThis.gc) globalThis.gc();
  const sparseHeapDeltaMb = Number(
    ((process.memoryUsage().heapUsed - heapSparseBefore) / (1024 * 1024)).toFixed(2)
  );

  const percentile = (vals, p) => {
    const s = [...vals].sort((a, b) => a - b);
    return Number((s[Math.min(s.length - 1, Math.floor((s.length - 1) * p))] ?? 0).toFixed(3));
  };

  console.log(
    JSON.stringify(
      {
        reportedTotalRows: TOTAL_ROWS,
        maxCachedBlocks: MAX_CACHED_BLOCKS,
        baselineDenseBuildMs: denseBuildMs,
        baselineDenseHeapMb: denseHeapMb,
        sparseInitialLoadMs,
        sparseDeepJumpMs: deepJumpMs,
        sparseRebuildMedianMs: percentile(blockReplaceBuildTimes, 0.5),
        sparseRebuildP95Ms: percentile(blockReplaceBuildTimes, 0.95),
        grouped1MBuildMs: groupedBuildMs,
        sparseHeapDeltaMb,
        cachedBlockCount: flatModel.getCachedBlockCount(),
        initDisplayLength: initProjection.displayRows.length,
        jumpRowKind,
        postEvictionRowKind: jumpProjection.displayRows[950_005]?.kind,
        groupedJumpRowId: groupedJumpRow?.row?.id ?? null,
      },
      null,
      2
    )
  );
} finally {
  await vite.close();
}
