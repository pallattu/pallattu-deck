import { performance } from 'node:perf_hooks';
import { dirname, join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const { FlowHistoryStack, mergeParsedDslWithVisualState, validateFlowGraph } = await import(
  pathToFileURL(join(ROOT, 'packages/flow/dist/index.es.js')).href
);
const { parseFlowDsl } = await import(
  pathToFileURL(join(ROOT, 'packages/flow/dist/dsl.es.js')).href
);

function buildSyntheticGraph(nodeCount, edgeCount) {
  const nodes = [];
  for (let i = 0; i < nodeCount; i++) {
    nodes.push({
      id: `n${i}`,
      label: `Node ${i}`,
      x: (i % 16) * 200,
      y: Math.floor(i / 16) * 120,
      ports: [
        { id: 'in', direction: 'in', dataType: 'row' },
        { id: 'out', direction: 'out', dataType: 'row' },
      ],
    });
  }
  const edges = [];
  for (let i = 0; i < edgeCount; i++) {
    const srcIdx = i % nodeCount;
    const tgtIdx = (i + 1 + Math.floor(i / nodeCount)) % nodeCount;
    const finalTgt = tgtIdx === srcIdx ? (tgtIdx + 1) % nodeCount : tgtIdx;
    edges.push({
      id: `e${i}`,
      sourceNodeId: `n${srcIdx}`,
      sourcePortId: 'out',
      targetNodeId: `n${finalTgt}`,
      targetPortId: 'in',
    });
  }
  return { schemaVersion: 1, direction: 'LR', nodes, edges, groups: [] };
}

function buildDslText(nodeCount, edgeCount) {
  const lines = ['flow LR'];
  for (let i = 0; i < nodeCount; i++) {
    lines.push(`n${i}(Node ${i})`);
  }
  for (let i = 0; i < edgeCount; i++) {
    const s = i % nodeCount;
    const t = (s + 1 + Math.floor(i / nodeCount)) % nodeCount;
    const ft = t === s ? (t + 1) % nodeCount : t;
    lines.push(`n${s} --> n${ft}`);
  }
  return lines.join('\n');
}

function percentile(values, p) {
  const sorted = [...values].sort((a, b) => a - b);
  const idx = Math.min(sorted.length - 1, Math.floor((sorted.length - 1) * p));
  return Number((sorted[idx] ?? 0).toFixed(3));
}

function benchSuite(label, nodeCount, edgeCount) {
  const graph = buildSyntheticGraph(nodeCount, edgeCount);

  // Warmup
  validateFlowGraph(graph);

  const validateTimes = [];
  for (let i = 0; i < 30; i++) {
    const t0 = performance.now();
    validateFlowGraph(graph);
    validateTimes.push(performance.now() - t0);
  }

  const heapBefore = process.memoryUsage().heapUsed;
  const history = new FlowHistoryStack(100);
  const snapStart = performance.now();
  for (let i = 0; i < 100; i++) {
    graph.nodes[0].x = i * 4;
    history.push({ nodes: graph.nodes, edges: graph.edges, groups: [], direction: 'LR' });
  }
  for (let i = 0; i < 100; i++) {
    history.undo({ nodes: graph.nodes, edges: graph.edges, groups: [], direction: 'LR' });
  }
  for (let i = 0; i < 100; i++) {
    history.redo({ nodes: graph.nodes, edges: graph.edges, groups: [], direction: 'LR' });
  }
  const historyTotalMs = Number((performance.now() - snapStart).toFixed(2));
  const heapDeltaKb = Number(((process.memoryUsage().heapUsed - heapBefore) / 1024).toFixed(1));

  const dslSource = buildDslText(nodeCount, edgeCount);
  const dslTimes = [];
  for (let i = 0; i < 10; i++) {
    const t0 = performance.now();
    const parsed = parseFlowDsl(dslSource, { autoLayout: false });
    mergeParsedDslWithVisualState(parsed.config, graph);
    dslTimes.push(performance.now() - t0);
  }

  return {
    label,
    nodes: nodeCount,
    edges: edgeCount,
    validateMedianMs: percentile(validateTimes, 0.5),
    validateP95Ms: percentile(validateTimes, 0.95),
    history300OpsMs: historyTotalMs,
    historyHeapDeltaKb: heapDeltaKb,
    dslApplyMedianMs: percentile(dslTimes, 0.5),
    dslApplyP95Ms: percentile(dslTimes, 0.95),
  };
}

const sparse = benchSuite('sparse-50n-80e', 50, 80);
const dense = benchSuite('dense-250n-800e', 250, 800);
console.log(JSON.stringify({ sparse, dense }, null, 2));
