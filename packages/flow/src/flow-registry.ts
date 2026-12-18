import type {
  FlowGitGraph,
  FlowJourneyDiagram,
  FlowPacketDiagram,
  FlowQuadrantDiagram,
  FlowRect,
  FlowSequenceDiagram,
  FlowTimelineDiagram,
  FlowTimingDiagram,
} from './types.js';
import type { FlowTheme } from './ui-types.js';

export type FlowSpecialDiagramKind =
  | 'sequence'
  | 'gitgraph'
  | 'timeline'
  | 'journey'
  | 'packet'
  | 'quadrant'
  | 'timing';

export interface FlowSpecialGraphSlice {
  sequence?: FlowSequenceDiagram;
  gitGraph?: FlowGitGraph;
  timeline?: FlowTimelineDiagram;
  journey?: FlowJourneyDiagram;
  packet?: FlowPacketDiagram;
  quadrant?: FlowQuadrantDiagram;
  timing?: FlowTimingDiagram;
}

export interface FlowSpecialSvgBuildOptions {
  theme?: FlowTheme;
  padding?: number;
  title?: string;
  idPrefix?: string;
}

export interface FlowSpecialRendererEntry {
  kind: FlowSpecialDiagramKind;
  matches: (graph: FlowSpecialGraphSlice) => boolean;
  computeBounds: (graph: FlowSpecialGraphSlice) => FlowRect;
  renderCanvas: (
    doc: Document,
    svg: SVGSVGElement,
    graph: FlowSpecialGraphSlice,
    svgIdPrefix: string
  ) => void;
  renderMinimap: (
    doc: Document,
    minimapSvg: SVGSVGElement,
    graph: FlowSpecialGraphSlice
  ) => void;
  buildSvgMarkup: (
    graph: FlowSpecialGraphSlice,
    options: FlowSpecialSvgBuildOptions
  ) => string;
}

export interface FlowCoreConfig {
  renderers?: readonly FlowSpecialRendererEntry[];
}

const FLOW_SVG_NS = 'http://www.w3.org/2000/svg';
const REGISTRY_STORE_SYMBOL = Symbol.for('@pallattu/flow/registry/v1');

interface FlowRegistryStore {
  renderers: Map<FlowSpecialDiagramKind, FlowSpecialRendererEntry>;
}

function getSharedRegistryStore(): FlowRegistryStore {
  const host = globalThis as Record<symbol, FlowRegistryStore | undefined>;
  let store = host[REGISTRY_STORE_SYMBOL];
  if (!store) {
    store = {
      renderers: new Map<FlowSpecialDiagramKind, FlowSpecialRendererEntry>(),
    };
    host[REGISTRY_STORE_SYMBOL] = store;
  }
  return store;
}

const sharedStore = getSharedRegistryStore();
const globalRendererRegistry = sharedStore.renderers;

/** Shared SVG DOM creation helper for flow canvas and special diagram renderers. */
export function createFlowSvgElement<K extends keyof SVGElementTagNameMap>(
  doc: Document,
  tag: K,
  attrs: Record<string, string | number> = {}
): SVGElementTagNameMap[K] {
  const el = doc.createElementNS(FLOW_SVG_NS, tag);
  for (const [key, value] of Object.entries(attrs)) {
    el.setAttribute(key, String(value));
  }
  return el;
}

/** Registers one or more special diagram renderers in the global flow registry. */
export function registerFlowRenderers(entries: readonly FlowSpecialRendererEntry[]): void {
  for (const entry of entries) {
    globalRendererRegistry.set(entry.kind, entry);
  }
}

/** Unregisters specific diagram kinds (or clears all registered special renderers). */
export function unregisterFlowRenderers(kinds?: readonly FlowSpecialDiagramKind[]): void {
  if (!kinds) {
    globalRendererRegistry.clear();
    return;
  }
  for (const kind of kinds) {
    globalRendererRegistry.delete(kind);
  }
}

/** Returns the globally registered renderer entry for a diagram kind, if present. */
export function getRegisteredFlowRenderer(
  kind: FlowSpecialDiagramKind
): FlowSpecialRendererEntry | undefined {
  return globalRendererRegistry.get(kind);
}

/** Checks whether a special diagram kind is currently registered globally. */
export function isFlowDiagramRegistered(kind: FlowSpecialDiagramKind): boolean {
  return globalRendererRegistry.has(kind);
}

/** Lists all special diagram kinds currently registered globally. */
export function getRegisteredFlowDiagrams(): FlowSpecialDiagramKind[] {
  return Array.from(globalRendererRegistry.keys());
}

/** Returns true when a flow config carries any specialized diagram payload. */
export function hasSpecialDiagram(graph: FlowSpecialGraphSlice): boolean {
  return Boolean(
    graph.sequence ||
      graph.gitGraph ||
      graph.timeline ||
      graph.journey ||
      graph.packet ||
      graph.quadrant ||
      graph.timing
  );
}

/** Identifies which specialized diagram payload is active on a flow config, if any. */
export function detectSpecialDiagramKind(
  graph: FlowSpecialGraphSlice
): FlowSpecialDiagramKind | undefined {
  if (graph.sequence) return 'sequence';
  if (graph.gitGraph) return 'gitgraph';
  if (graph.timeline) return 'timeline';
  if (graph.journey) return 'journey';
  if (graph.packet) return 'packet';
  if (graph.quadrant) return 'quadrant';
  if (graph.timing) return 'timing';
  return undefined;
}

const SPECIAL_RENDERER_EXPORTS: Record<FlowSpecialDiagramKind, string> = {
  sequence: 'sequenceFlowRenderer',
  gitgraph: 'gitGraphFlowRenderer',
  timeline: 'timelineFlowRenderer',
  journey: 'journeyFlowRenderer',
  packet: 'packetFlowRenderer',
  quadrant: 'quadrantFlowRenderer',
  timing: 'timingFlowRenderer',
};

/** Formats an actionable missing-renderer error including a working registration snippet. */
export function formatMissingFlowRendererMessage(kind: FlowSpecialDiagramKind | string): string {
  const exportName =
    SPECIAL_RENDERER_EXPORTS[kind as FlowSpecialDiagramKind] ?? `${kind}FlowRenderer`;
  return (
    `Renderer for "${kind}" diagram is not registered. Register it with: ` +
    `import { registerFlowRenderers } from '@pallattu/flow'; ` +
    `import { ${exportName} } from '@pallattu/flow/${kind}'; ` +
    `registerFlowRenderers([${exportName}]);`
  );
}

/** Resolves the matching renderer entry from instance overrides first, then the global registry. */
export function resolveFlowSpecialRenderer(
  graph: FlowSpecialGraphSlice,
  instanceRenderers?: readonly FlowSpecialRendererEntry[]
): FlowSpecialRendererEntry | undefined {
  const kind = detectSpecialDiagramKind(graph);
  if (!kind) return undefined;
  if (instanceRenderers) {
    for (const entry of instanceRenderers) {
      if (entry.kind === kind && entry.matches(graph)) {
        return entry;
      }
    }
  }
  const globalEntry = globalRendererRegistry.get(kind);
  if (globalEntry && globalEntry.matches(graph)) {
    return globalEntry;
  }
  return undefined;
}
