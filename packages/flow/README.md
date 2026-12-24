# @pallattu/flow

Zero-dependency TypeScript visual node and flow graph engine and interactive SVG/DOM canvas (`Flow`) with 15 diagram shapes (including `interactionFrame`, `package`, `object`, `sendSignal`, `acceptEvent`, `syncBar`, ER entity cards, and UML class cards), 27 built-in infrastructure, component, and BPMN SVG icon badges (`FlowNodeIcon`), container subtitles & stereotypes, 14 edge markers (including `filledTriangle`, `lollipop`, and `socket`), typed port compatibility, group-aware and swimlane auto-layout, orthogonal and Bezier edge routing, sequence interaction diagrams (lifelines, activations, frames, notes), git branch commit graphs, timeline roadmaps, user journey maps, protocol packet bit-field headers, 2x2 quadrant priority matrices, fullscreen and minimap toolbar controls, alignment guides, undo/redo, SVG/PNG export, schema-validated JSON serialization, and an optional text-to-graph DSL subpath (`@pallattu/flow/dsl`) supporting flowcharts, state machines, ER schemas, class diagrams, architectures, mindmaps, sequence diagrams, swimlanes, org charts, git branch graphs, timelines, user journeys, C4 context/container/component architecture diagrams, Cloud/Kubernetes deployment topologies, packet diagrams, BPMN 2.0 processes, requirement/block traceability diagrams, quadrant matrices, UML use-case views, UML activity workflows, UML component diagrams, UML object snapshots, UML package diagrams, UML timing diagrams, UML communication diagrams, UML interaction overview diagrams, UML composite structure diagrams, and UML profile diagrams (all 14 UML 2.5 diagram types).

## Chat integration

The optional [MCP server](../../extensions/mcp-flow/README.md) accepts DSL and Flow JSON. A [Cloudflare Worker](../../extensions/mcp-worker/README.md) serves the same tools at `/flow`. The [ChatGPT widget](../../extensions/chatgpt-flow/README.md) embeds the canvas. Both run from a repository checkout. Installing this package alone does not start a server or transmit diagrams.

## Install

```bash
npm install @pallattu/flow
```

Runs in modern browsers, Node, Bun, and edge runtimes with `"dependencies": {}` and zero sibling `@pallattu/*` imports.

[Live Playground & Docs (flow.pallattu.dev)](https://flow.pallattu.dev) | [Try the standalone `@pallattu/flow` Visual Editor starter in StackBlitz](https://stackblitz.com/github/pallattu/pallattu-deck/tree/main/starters/flow).

## Interactive Canvas Quick Start (`Flow`)

```ts
import { Flow } from '@pallattu/flow';

const flow = new Flow(document.getElementById('flow')!, {
  direction: 'LR',
  theme: 'light',
  snapToGrid: true,
  gridSize: 16,
  showMinimap: true,
  nodes: [
    {
      id: 'ingest',
      label: 'CSV Ingest',
      type: 'source',
      x: 40,
      y: 80,
      ports: [{ id: 'rows', direction: 'out', dataType: 'table' }],
    },
    {
      id: 'transform',
      label: 'Aggregate',
      type: 'transform',
      x: 320,
      y: 80,
      ports: [
        { id: 'in', direction: 'in', dataType: 'table' },
        { id: 'out', direction: 'out', dataType: 'table' },
      ],
    },
  ],
  edges: [
    {
      id: 'e1',
      sourceNodeId: 'ingest',
      sourcePortId: 'rows',
      targetNodeId: 'transform',
      targetPortId: 'in',
      routing: 'bezier',
    },
  ],
  onChange: (ev) => console.log('Changed:', ev.action, ev.nodes.length),
  onConnect: (ev) => console.log('Connected:', ev.edge.id),
});

const svgMarkup = flow.exportSvg();
```

## Headless Engine Quick Start

```ts
import {
  FLOW_SCHEMA_VERSION,
  autoLayoutFlowGraph,
  buildFlowSvgMarkup,
  canConnectPorts,
  parseFlowConfig,
  routeAllFlowEdges,
  serializeFlowConfig,
  validateFlowGraph,
  type FlowGraphConfig,
} from '@pallattu/flow';

const config: FlowGraphConfig = {
  schemaVersion: FLOW_SCHEMA_VERSION,
  direction: 'LR',
  nodes: [
    { id: 'ingest', label: 'CSV Ingest', x: 0, y: 0, ports: [{ id: 'rows', direction: 'out', dataType: 'table' }] },
    { id: 'transform', label: 'Aggregate', x: 0, y: 0, ports: [{ id: 'in', direction: 'in', dataType: 'table' }] },
  ],
  edges: [{ id: 'e1', sourceNodeId: 'ingest', sourcePortId: 'rows', targetNodeId: 'transform', targetPortId: 'in' }],
};

const validation = validateFlowGraph(config);
const laidOut = autoLayoutFlowGraph(config.nodes, config.edges, { direction: 'LR' });
const routed = routeAllFlowEdges(laidOut.nodes, config.edges, { direction: 'LR' });
const compatible = canConnectPorts(laidOut.nodes, config.edges, 'ingest', 'rows', 'transform', 'in');
const svg = buildFlowSvgMarkup({ nodes: laidOut.nodes, edges: config.edges });
const restored = parseFlowConfig(serializeFlowConfig({ ...config, nodes: laidOut.nodes }));
```

## Declarative Text-to-Graph DSL (`@pallattu/flow/dsl`)

Import the optional `@pallattu/flow/dsl` subpath for two-way text parsing and serialization (excluded from the root `@pallattu/flow` bundle so JSON-only consumers pay zero extra bytes):

```ts
import { Flow } from '@pallattu/flow';
import { parseFlowDsl, serializeFlowDsl } from '@pallattu/flow/dsl';

const parsed = parseFlowDsl(`
  er LR
  entity customers "Customers" {
    PK id uuid
    UK email string
  }
  entity orders "Orders" {
    PK id uuid
    FK customer_id uuid
    notes text?
  }
  customers ||--o{ orders : places
`);

const flow = new Flow(document.getElementById('flow')!, {
  nodes: parsed.config.nodes,
  edges: parsed.config.edges,
  groups: parsed.config.groups,
  direction: parsed.config.direction,
});

// Round-trip canvas edits back to DSL text
const dslText = serializeFlowDsl({
  schemaVersion: 1,
  direction: 'LR',
  ...flow.getState(),
});
```

## Markdown Embedding (`@pallattu/flow/markdown`)

Import the optional `@pallattu/flow/markdown` subpath to render fenced `pallattu-flow`, `pflow`, or `pallattu-flow-json` code blocks in Node, edge runtimes, browsers, `remark`, or `markdown-it` pipelines (excluded from the root `@pallattu/flow` bundle):

```ts
import {
  markdownItFlow,
  remarkFlow,
  renderFlowBlockToSvg,
  renderFlowBlocks,
} from '@pallattu/flow/markdown';

// 1. Headless SVG in Node / Edge / SSR (auto-detects DSL vs JSON)
const svg = renderFlowBlockToSvg('flow LR\ningest([Ingest]) --> store[(Warehouse)]', {
  theme: 'light',
});

// 2. Client-side DOM hydration (static SVG or interactive Flow canvas)
const result = renderFlowBlocks(document.querySelector('#markdown-article'), {
  mode: 'interactive',
  theme: 'auto',
  height: 360,
});
// Later on teardown: result.destroy();

// 3. Static docs plugins (zero runtime dependencies on remark or markdown-it)
// remarkProcessor.use(remarkFlow, { theme: 'light' });
// markdownIt.use(markdownItFlow, { mode: 'svg', theme: 'light' });
```

For live local Markdown preview and syntax highlighting inside VS Code, see [`extensions/vscode-flow/`](../../extensions/vscode-flow/README.md). For Obsidian notes, see [`extensions/obsidian-flow/`](../../extensions/obsidian-flow/README.md). For self-hosted stateless SVG endpoints and hosted Git repository browser rendering without committing assets, see [`extensions/svg-service/`](../../extensions/svg-service/README.md) and [`extensions/browser-flow/`](../../extensions/browser-flow/README.md).

## Modular Subpath Entry Points (`@pallattu/flow/core` + Per-Family Subpaths)

Standard node-and-edge flowcharts, state machines, ER schemas, class diagrams, architectures, mindmaps, swimlanes, C4, deployment, BPMN, requirement, use-case, activity, component, object, package, communication, interaction overview, composite structure, and profile diagrams use only the shared graph engine (`@pallattu/flow/core`: `188.06 kB` raw / `42.95 kB` gzip ESM closure, vs `280.39 kB` raw / `71.28 kB` gzip when bundling every specialized diagram renderer).

Import `@pallattu/flow/core` when you do not need specialized SVG layout modules, or pair it with a single diagram subpath (`sequence`, `gitgraph`, `timeline`, `journey`, `packet`, `quadrant`, `timing`):

```ts
// 1. Minimal standard flow/UML/architecture build (excludes specialized diagram renderers)
import { FlowCore, buildFlowSvgMarkup, createFlow } from '@pallattu/flow/core';

const flow = createFlow(document.getElementById('flow')!, {
  direction: 'LR',
  nodes: [
    { id: 'a', label: 'API', x: 40, y: 60 },
    { id: 'b', label: 'DB', type: 'cylinder', x: 260, y: 60 },
  ],
  edges: [{ id: 'e1', sourceNodeId: 'a', targetNodeId: 'b' }],
});

// 2. Single specialized diagram subpath (for example Sequence only: 198.62 kB raw / 45.84 kB gz)
import {
  createSequenceFlow,
  sequenceFlowRenderer,
  layoutSequenceDiagram,
  buildSequenceSvgMarkup,
} from '@pallattu/flow/sequence';

// Or register selected renderers into FlowCore / core buildFlowSvgMarkup()
import { registerFlowRenderers } from '@pallattu/flow/core';
registerFlowRenderers([sequenceFlowRenderer]);
```

Available modular subpaths: `@pallattu/flow/core`, `@pallattu/flow/editor`, `@pallattu/flow/sequence`, `@pallattu/flow/gitgraph`, `@pallattu/flow/timeline`, `@pallattu/flow/journey`, `@pallattu/flow/packet`, `@pallattu/flow/quadrant`, `@pallattu/flow/timing`. Full `import { Flow, buildFlowSvgMarkup } from '@pallattu/flow'` preloads all built-in renderers for convenience.

### Entry Point & Host Replacement Contracts

- **Root (`@pallattu/flow`) vs Core (`@pallattu/flow/core`) vs Family Subpaths (`@pallattu/flow/<family>`):** Importing `@pallattu/flow/core` or a single family subpath (`sequence`, `gitgraph`, `timeline`, `journey`, `packet`, `quadrant`, `timing`) creates instances scoped with only those explicit renderers and zero global registry side effects. Use `registerFlowRenderers([...])` only when dynamically extending `FlowCore` or core `buildFlowSvgMarkup()`.
- **Editor (`@pallattu/flow/editor`) vs Root `FlowEditor`:** Importing `FlowEditor` from `@pallattu/flow/editor` pre-wires the built-in `DEFAULT_FLOW_DSL_ADAPTER` and all specialized diagram renderers. Importing `FlowEditor` from `@pallattu/flow` omits the DSL parser from the root bundle, so you supply `dslAdapter` explicitly when enabling the DSL pane.
- **Controlled `update(nextOptions)` Replacement Rules:** Keeping the same `nodes`, `edges`, and `groups` array references (and equal specialized payload reference) while updating presentation options (`theme`, `dir`, `direction`, `messages`, callbacks, `viewport`) preserves in-progress edits, selection, and undo/redo history. Passing new `nodes`, `edges`, or `groups` array references or a changed specialized diagram payload replaces graph state and clears edit history. When switching back from a specialized diagram (such as `sequence`) to ordinary `nodes`/`edges`, omitting or clearing the specialized payload tears down the specialized SVG layer automatically.
- **Persistence, Locks & Errors:** `serializeFlowConfig(config, { onUnsupported })` defaults to `onUnsupported: 'error'` and rejects functions, `Date` instances, symbols, non-plain objects, circular references, and non-finite numbers (pass `'strip'` to drop unsupported keys explicitly). Nodes with `locked: true` reject move, property edit, delete, and auto-layout mutations while remaining readable and selectable. Missing specialized renderers and invalid JSON attributes trigger `onError` and `<pallattu-flow>` `pf-error` events with actionable diagnostics.

## Standalone Visual Editor (`@pallattu/flow/editor`)

Embed the full visual diagram studio without Deck or Studio CSS using `@pallattu/flow/editor`:

```ts
import { FlowEditor } from '@pallattu/flow/editor';

const editor = new FlowEditor(document.getElementById('flow-editor')!, {
  theme: 'light',
  direction: 'LR',
  initialDsl: 'flow LR\napi(API Gateway)::gateway --> db[(Orders DB)]::db',
  showPalette: true,
  showInspector: true,
  showDsl: true,
});
```

- **Shape & Icon Palette:** Insert nodes by click, drag-and-drop onto the canvas, or `Enter`/`Space` keyboard activation (focus moves immediately to the inserted node).
- **Live Property Inspector:** Edit labels, subtitles, shapes, icons, accent colors, stereotypes, ports, manual edge bends, ER entity fields/keys, UML class attributes/methods, sequence participants/messages, and ER/UML relationship cardinality/markers with context-relevant controls.
- **Bidirectional DSL Sync & Parse Error Recovery:** Round-trips node IDs, labels, subtitles, shapes, entity fields, class members/stereotypes, groups/lanes, and edge operators/labels/cardinality while preserving visual-only coordinates, colors, icons, ports, and routing across valid text edits. Syntax errors appear in a `role="alert"` banner with line/column while the last valid canvas remains active.
- **Undo / Redo / SVG Export:** Connected to `editor.undo()`, `editor.redo()`, `editor.exportSvg()`, `editor.downloadSvg()`, toolbar buttons, and `Ctrl/Cmd+Z` / `Ctrl/Cmd+Y`.

## `<pallattu-flow>` Web Component & Framework Adapters

```html
<pallattu-flow direction="LR" show-minimap="true" style="height: 360px;">
  <script type="application/json">
    {
      "nodes": [
        { "id": "n1", "label": "Source", "x": 40, "y": 80, "ports": [{ "id": "out", "direction": "out" }] },
        { "id": "n2", "label": "Sink", "x": 300, "y": 80, "ports": [{ "id": "in", "direction": "in" }] }
      ],
      "edges": [{ "id": "e1", "sourceNodeId": "n1", "sourcePortId": "out", "targetNodeId": "n2", "targetPortId": "in" }]
    }
  </script>
</pallattu-flow>
<script type="module">
  import { registerFlowElement } from '@pallattu/flow';
  registerFlowElement();
</script>
```

Optional thin adapters are also available from `@pallattu/react/flow`, `@pallattu/vue/flow`, `@pallattu/angular/flow`, and `@pallattu/svelte/flow`.

## Options & Controller Methods (`FlowOptions`)

| Option / Attribute | Default | Description |
| --- | --- | --- |
| `nodes`, `edges`, `groups` | required / `[]` | Graph data arrays; `<pallattu-flow>` reads these via `.options` or JSON script slot |
| `sequence`, `gitGraph`, `timeline`, `journey`, `packet`, `quadrant`, `timing`, `layoutMode` | `undefined` / `'hierarchical'` | Dedicated sequence, git graph, timeline roadmap, user journey (`FlowJourneyDiagram`), packet bit-field (`FlowPacketDiagram`), quadrant priority matrix (`FlowQuadrantDiagram`), timing waveform (`FlowTimingDiagram`), or `'swimlane'` mode |
| `direction`, `defaultRouting` | `'LR'`, `'bezier'` | Graph orientation (`'LR' \| 'RL' \| 'TB' \| 'BT'`) and edge curve routing |
| `theme`, `dir` | `'light'`, `'ltr'` | Palette theme (`'light' \| 'dark'`) and text direction (`'ltr' \| 'rtl'`) |
| `editable`, `snapToGrid`, `gridSize` | `true`, `true`, `16` | Interactive drag/connect/delete (`editable`), snap (`snap-to-grid`), and grid spacing |
| `showGrid`, `showMinimap`, `showToolbar`, `showFullscreen` | `true` (all) | Toggle dot grid (`show-grid`), interactive bottom-right pan minimap (`show-minimap`), toolbar (`show-toolbar`), and fullscreen icon (`show-fullscreen`) |
| `minZoom`, `maxZoom`, `viewport`, `messages` | `0.25`, `2.5`, auto | Zoom bounds, initial viewport (`{ x, y, zoom }`), and i18n `FlowMessages` overrides |
| `onChange`, `onSelect`, `onConnect`, `onViewportChange`, `onFullscreenChange`, `onError` | callbacks | Event hooks (mirrored as `pf-change`, `pf-select`, `pf-connect`, `pf-viewport`, `pf-error` on `<pallattu-flow>`) |

Key controller methods: `update()`, `getState()`, `setViewport()`, `zoomBy()`, `zoomIn()`, `zoomOut()`, `fitView()`, `autoLayout()`, `selectNodes()`, `selectEdges()`, `clearSelection()`, `undo()`, `redo()`, `isMinimapVisible()`, `setMinimapVisible()`, `toggleMinimap()`, `isFullscreen()`, `setFullscreen()`, `toggleFullscreen()`, `exportSvg()`, `downloadSvg()`, `exportPngDataUrl()`, and `destroy()`.

## Key Exports

- **Interactive Canvas & Web Component (`flow.ts`, `flow-core.ts`, `flow-registry.ts`, `web-component.ts`, `history.ts`, `render-canvas.ts`, `export-svg.ts`)**: `Flow`, `FlowCore`, `createFlow`, `registerFlowRenderers`, `unregisterFlowRenderers`, `getRegisteredFlowRenderer`, `isFlowDiagramRegistered`, `getRegisteredFlowDiagrams`, `ALL_FLOW_SPECIAL_RENDERERS` (`toggleMinimap`, `setMinimapVisible`, `isMinimapVisible`, `toggleFullscreen`, `setFullscreen`, `isFullscreen`), `FlowElement` (`show-minimap`, `show-fullscreen`), `registerFlowElement`, `FlowHistoryStack`, `computeAlignmentGuides`, `buildFlowSvgMarkup`, `exportFlowPngDataUrl`, `ensureFlowStyles`, `defaultFlowMessages`.
- **Modular Subpaths (`@pallattu/flow/core`, `/sequence`, `/gitgraph`, `/timeline`, `/journey`, `/packet`, `/quadrant`, `/timing`)**: `createSequenceFlow`, `sequenceFlowRenderer`, `createGitGraphFlow`, `gitGraphFlowRenderer`, `createTimelineFlow`, `timelineFlowRenderer`, `createJourneyFlow`, `journeyFlowRenderer`, `createPacketFlow`, `packetFlowRenderer`, `createQuadrantFlow`, `quadrantFlowRenderer`, `createTimingFlow`, `timingFlowRenderer`.
- **Sequence Diagrams (`sequence.ts`)**: `layoutSequenceDiagram`, `buildSequenceSvgMarkup`, `FlowSequenceDiagram`, `FlowSequenceParticipant`, `FlowSequenceMessage`, `FlowSequenceFrame`, `FlowSequenceNote`.
- **Git Branch Graphs (`gitgraph.ts`)**: `layoutGitGraph`, `buildGitGraphSvgMarkup`, `FlowGitGraph`, `FlowGitBranch`, `FlowGitCommit`, `FlowGitCommitType`.
- **Timeline Roadmaps (`timeline.ts`)**: `layoutTimelineDiagram`, `buildTimelineSvgMarkup`, `FlowTimelineDiagram`, `FlowTimelineSection`, `FlowTimelinePeriod`.
- **User Journey Maps (`journey.ts`)**: `layoutJourneyDiagram`, `buildJourneySvgMarkup`, `FlowJourneyDiagram`, `FlowJourneySection`, `FlowJourneyTask`.
- **Packet Bit-Field Diagrams (`packet.ts`)**: `layoutPacketDiagram`, `buildPacketSvgMarkup`, `FlowPacketDiagram`, `FlowPacketField`.
- **Quadrant Priority Matrices (`quadrant.ts`)**: `layoutQuadrantDiagram`, `buildQuadrantSvgMarkup`, `FlowQuadrantDiagram`, `FlowQuadrantPoint`.
- **Timing Diagrams (`timing.ts`)**: `layoutTimingDiagram`, `buildTimingSvgMarkup`, `FlowTimingDiagram`, `FlowTimingLifeline`, `FlowTimingChange`, `FlowTimingConstraint`, `FlowTimingMessage`.
- **Shapes, Icons & Validation (`shapes.ts`, `icons.ts`, `validate.ts`)**: `resolveNodeSize`, `resolveClassNodeLayout`, `resolveObjectNodeLayout`, `resolveInteractionFrameLayout`, `sanitizeFlowColor`, `VALID_FLOW_NODE_ICONS`, `getFlowNodeIconPaths`, `isValidFlowNodeIcon`, `detectFlowCycles`, `canConnectPorts`, `validateFlowGraph`, `FlowNodeIcon`, `FlowNodeShape`, `FlowEntityField`, `FlowClassMember`, `FlowClassVisibility`, `FlowEdgeLineStyle`, `FlowEdgeStrokeWidth`, `FlowEdgeMarker`.
- **Hierarchical & Swimlane Layout (`layout.ts`)**: `DEFAULT_NODE_WIDTH`, `DEFAULT_NODE_HEIGHT`, `autoLayoutFlowGraph` (with `layoutMode: 'swimlane'`, `respectGroups`, `groupGap`), `computeGroupBounds`, `computeGraphBounds`, `FlowLayoutMode`.
- **Edge Routing (`routing.ts`)**: `resolvePortAnchor`, `routeFlowEdge`, `routeAllFlowEdges` (obstacle-aware orthogonal A* routing, parallel/reverse lane separation, and `edge.waypoints` manual bends), `computePolylineMidpoint`, `FlowObstacleRect`, `FlowRouteEdgeOptions`.
- **Structured Diagram Helpers (`structured-ops.ts`)**: `addEntityField`, `updateEntityField`, `removeEntityField`, `reorderEntityField`, `addClassMember`, `updateClassMember`, `removeClassMember`, `reorderClassMember`, `addSequenceParticipant`, `updateSequenceParticipant`, `removeSequenceParticipant`, `reorderSequenceParticipant`, `addSequenceMessage`, `updateSequenceMessage`, `removeSequenceMessage`, `reorderSequenceMessage`.
- **Serialization (`serialize.ts`)**: `FLOW_SCHEMA_VERSION`, `FlowConfigError`, `cloneFlowConfig`, `serializeFlowConfig`, `parseFlowConfig`.
- **Optional Text DSL Subpath (`@pallattu/flow/dsl`)**: `parseFlowDsl`, `serializeFlowDsl`, `FlowDslError`, `FlowDiagramKind`, `ParseFlowDslOptions`, `ParseFlowDslResult`, `SerializeFlowDslOptions`.
- **Optional Markdown Subpath (`@pallattu/flow/markdown`)**: `DEFAULT_FLOW_FENCE_LANGUAGES`, `DEFAULT_FLOW_BLOCK_SELECTOR`, `FLOW_BLOCK_RENDERED_ATTR`, `isFlowFenceLanguage`, `parseFlowFenceMeta`, `parseFlowBlock`, `renderFlowBlockToSvg`, `renderFlowBlockToHtml`, `renderFlowBlockErrorHtml`, `renderFlowBlocks`, `remarkFlow`, `markdownItFlow`, `escapeHtml`.

## Host Integration Boundary

`@pallattu/flow` runs 100% client-side or in Node runtimes with zero network calls. The host application owns persistence, authentication, and authorization for saved graphs.
