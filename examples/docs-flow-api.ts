import type { DocPage } from './docs-types.js';

export const FLOW_API_PAGES: DocPage[] = [
  {
    id: 'flow-api',
    title: 'Flow API (@pallattu/flow)',
    category: 'API Reference',
    summary:
      'Zero-dependency visual node & flow canvas with 9 diagram shapes, edge markers, sequence diagrams, swimlanes, org charts, fullscreen/minimap controls, typed port validation, group-aware hierarchical auto-layout, orthogonal/Bezier routing, SVG/PNG export, <pallattu-flow>, and optional @pallattu/flow/dsl.',
    keywords: [
      'flow',
      'graph',
      'dag',
      'workflow',
      'pipeline',
      'shapes',
      'er',
      'entity',
      'Flow',
      'pallattu-flow',
      'autoLayoutFlowGraph',
      'canConnectPorts',
      'routeAllFlowEdges',
    ],
    sections: [
      {
        id: 'flow-quickstart',
        heading: 'Quick Start (Interactive Canvas or Pure Graph Engine)',
        paragraphs: [
          'Install @pallattu/flow standalone with zero runtime dependencies and zero sibling @pallattu/* imports. Use Flow for an interactive pan/zoom node canvas, or run the pure graph layout and routing engine directly in Node or browser workers.',
        ],
        codeTabs: [
          {
            label: 'Interactive Canvas',
            language: 'ts',
            content: `import { Flow } from '@pallattu/flow';

const flow = new Flow(document.getElementById('flow-host')!, {
  direction: 'LR',
  snapToGrid: true,
  showMinimap: true,
  groups: [{ id: 'pipeline', label: 'ETL Pipeline' }],
  nodes: [
    {
      id: 'src',
      label: 'CSV Ingest',
      type: 'source',
      groupId: 'pipeline',
      x: 40,
      y: 80,
      ports: [{ id: 'out', direction: 'out', dataType: 'table' }],
    },
    {
      id: 'agg',
      label: 'Aggregate',
      type: 'transform',
      groupId: 'pipeline',
      x: 320,
      y: 80,
      ports: [
        { id: 'in', direction: 'in', dataType: 'table' },
        { id: 'out', direction: 'out', dataType: 'table' },
      ],
    },
  ],
  edges: [
    { id: 'e1', sourceNodeId: 'src', sourcePortId: 'out', targetNodeId: 'agg', targetPortId: 'in' },
  ],
  onChange: (ev) => console.log(ev.action, ev.affectedIds),
});`,
          },
          {
            label: 'Pure Engine',
            language: 'ts',
            content: `import {
  autoLayoutFlowGraph,
  buildFlowSvgMarkup,
  canConnectPorts,
  parseFlowConfig,
  routeAllFlowEdges,
  serializeFlowConfig,
  validateFlowGraph,
} from '@pallattu/flow';

const layout = autoLayoutFlowGraph(nodes, edges, { direction: 'LR' }, groups);
const routed = routeAllFlowEdges(layout.nodes, edges, { direction: 'LR' });
const compat = canConnectPorts(layout.nodes, edges, 'src', 'out', 'agg', 'in');
const svg = buildFlowSvgMarkup({ nodes: layout.nodes, edges, groups });
const json = serializeFlowConfig({ schemaVersion: 1, direction: 'LR', nodes: layout.nodes, edges, groups });
const restored = parseFlowConfig(json);`,
          },
        ],
      },
      {
        id: 'flow-exports',
        heading: 'Package Guarantees & Key Exports',
        paragraphs: [
          'Runs without third-party dependencies, DOM globals on import, or eval()/dynamic code generation.',
        ],
        apiRows: [
          { name: 'Flow', type: 'Class', description: 'Interactive SVG/DOM canvas with pan/zoom, minimap, alignment guides, port snap, Shift+drag marquee select, undo/redo, keyboard editing, and SVG/PNG export.' },
          { name: 'FlowElement', type: 'CustomElement', description: 'SSR-safe <pallattu-flow> Web Component with JSON config slots, live attributes, reconnect snapshot restore, and pf-* custom events.' },
          { name: 'autoLayoutFlowGraph()', type: 'Function', description: 'Cycle-safe Sugiyama-style hierarchical rank assignment, barycenter crossing reduction, and group-aware separation across LR, RL, TB, and BT directions.' },
          { name: 'resolveNodeSize() / sanitizeFlowColor()', type: 'Functions', description: 'Computes field-aware node bounds (such as entity tables) and validates safe CSS/SVG accent colors.' },
          { name: 'canConnectPorts() / detectFlowCycles() / validateFlowGraph()', type: 'Functions', description: 'Typed port compatibility checks, duplicate/self-loop guards, node shape/field validation, and edge style checks.' },
          { name: 'routeAllFlowEdges() / resolvePortAnchor()', type: 'Functions', description: 'Multi-port slot distribution and Bezier, orthogonal, or straight edge path generation.' },
          { name: 'computeAlignmentGuides() / buildFlowSvgMarkup()', type: 'Functions', description: 'Zero-DOM alignment snapping calculation and standalone SVG export generation.' },
          { name: 'serializeFlowConfig() / parseFlowConfig()', type: 'Functions', description: 'Schema-validated JSON persistence with prototype-pollution protection.' },
        ],
      },
    ],
  },
  {
    id: 'flow-shapes-edges-api',
    title: 'Diagram Shapes & Edge Markers',
    category: 'API Reference',
    parentTitle: 'Flow API',
    summary:
      'Configure 9 node shapes (including ER entity cards and UML class cards with stereotypes, attributes, and methods), subtitles, sanitized accent colors, edge line styles, stroke widths, 11 endpoint markers, and cardinality labels.',
    keywords: [
      'FlowNodeShape',
      'FlowEntityField',
      'FlowClassMember',
      'FlowClassVisibility',
      'FlowEdgeLineStyle',
      'FlowEdgeStrokeWidth',
      'FlowEdgeMarker',
      'resolveNodeSize',
      'sanitizeFlowColor',
      'diamond',
      'cylinder',
      'hexagon',
      'entity',
      'class',
      'openTriangle',
      'openDiamond',
    ],
    sections: [
      {
        id: 'shapes-edges-overview',
        heading: 'Node Shapes, Entity Fields & Edge Semantics',
        paragraphs: [
          'Every FlowNode supports an optional shape, accent color, and typed ER fields array. Edges support lineStyle, strokeWidth, independent markerStart/markerEnd shapes, and sourceLabel/targetLabel endpoint labels across both Flow and buildFlowSvgMarkup().',
        ],
        codeTabs: [
          {
            label: 'Shapes & ER Card',
            language: 'ts',
            content: `import { Flow } from '@pallattu/flow';

const flow = new Flow(document.getElementById('flow')!, {
  nodes: [
    {
      id: 'orders',
      label: 'Orders',
      shape: 'entity',
      color: '#2563eb',
      x: 40,
      y: 40,
      fields: [
        { name: 'id', type: 'uuid', key: 'PK' },
        { name: 'customer_id', type: 'uuid', key: 'FK' },
        { name: 'memo', type: 'text', nullable: true },
      ],
    },
    { id: 'gate', label: 'Approved?', shape: 'diamond', x: 340, y: 60 },
    { id: 'warehouse', label: 'Archive DB', shape: 'cylinder', x: 600, y: 60 },
  ],
  edges: [
    {
      id: 'e1',
      sourceNodeId: 'orders',
      targetNodeId: 'gate',
      lineStyle: 'dashed',
      strokeWidth: 'thick',
      markerStart: 'one',
      markerEnd: 'zeroOrMany',
      sourceLabel: '1',
      targetLabel: '0..*',
    },
  ],
});`,
          },
        ],
        apiRows: [
          { name: 'shape', type: "'rect' | 'rounded' | 'stadium' | 'diamond' | 'cylinder' | 'hexagon' | 'circle' | 'entity' | 'class'", description: 'Selects node geometry in both interactive DOM/SVG canvas and standalone SVG export.' },
          { name: 'fields / subtitle / color', type: 'FlowEntityField[] / string', description: 'Renders PK/FK/UK badges inside entity nodes, secondary subtitles under node labels, and sanitized hex/rgb/hsl/CSS-var stroke accents.' },
          { name: 'stereotype / attributes / methods', type: 'string / FlowClassMember[]', description: 'Renders UML class compartments with visibility (+, -, #, ~), parameters, return types, and static underlining.' },
          { name: 'resolveNodeSize() / sanitizeFlowColor()', type: 'Functions', description: 'Computes field- and member-aware bounds for entity/class cards and validates CSS/SVG color strings safely.' },
          { name: 'lineStyle / strokeWidth', type: "'solid' | 'dashed' | 'dotted' / 'normal' | 'thick'", description: 'Controls SVG dash pattern and stroke weight per edge.' },
          { name: 'markerStart / markerEnd / sourceLabel / targetLabel', type: 'FlowEdgeMarker / string', description: 'Supports none, arrow, openArrow, openTriangle, diamond, openDiamond, circle, one, many, zeroOrOne, and zeroOrMany markers plus endpoint labels.' },
        ],
      },
    ],
  },
  {
    id: 'flow-layout-routing-api',
    title: 'Auto-Layout, Ports & Edge Routing',
    category: 'API Reference',
    parentTitle: 'Flow API',
    summary:
      'Configure typed port compatibility rules, multi-direction group-aware hierarchical layout, orthogonal and Bezier routing, and alignment guides.',
    keywords: [
      'autoLayoutFlowGraph',
      'canConnectPorts',
      'routeFlowEdge',
      'orthogonal',
      'bezier',
      'computeAlignmentGuides',
      'respectGroups',
      'groupGap',
    ],
    sections: [
      {
        id: 'layout-routing',
        heading: 'Group-Aware Hierarchical Layout & Routing Options',
        paragraphs: [
          'autoLayoutFlowGraph breaks feedback cycles deterministically before assigning ranks, clusters group members along each layer, and separates distinct group bounding boxes before restoring original edges for rendering and routing.',
        ],
        apiRows: [
          { name: 'respectGroups / groupGap', type: 'FlowAutoLayoutOptions', description: 'Keep group members contiguous per layer and separate distinct group containers by groupGap (default 48 px).' },
          { name: 'direction', type: "'LR' | 'RL' | 'TB' | 'BT'", description: 'Flow layout orientation; controls default input/output port sides and rank progression.' },
          { name: 'routing', type: "'bezier' | 'orthogonal' | 'straight'", description: 'Per-edge or canvas default routing geometry with obstacle-aware orthogonal routing, parallel/reverse lane separation, and optional manual edge.waypoints bends.' },
          { name: 'setEdgeWaypoints / addEdgeWaypoint / resetEdgeWaypoints', type: 'Flow methods', description: 'Adds, moves, removes, or resets manual bend waypoints via pointer drag, keyboard arrows/Delete, or programmatic API with matching SVG output.' },
          { name: 'dataType / maxConnections', type: 'FlowPort fields', description: 'Enforces typed port compatibility and optional fan-in/fan-out limits during pointer connections.' },
          { name: 'computeAlignmentGuides()', type: 'Function', description: 'Snaps moving node bounds to nearby stationary edges and centers within the configured pixel threshold.' },
        ],
      },
    ],
  },
  {
    id: 'flow-dsl-api',
    title: 'Flow DSL (@pallattu/flow/dsl)',
    category: 'API Reference',
    parentTitle: 'Flow API',
    summary:
      'Optional zero-dependency declarative text-to-graph parser and serializer for flowcharts, state machines, ER schemas, UML class diagrams, system architectures, mindmaps, sequence diagrams, swimlane processes, org charts, git branch graphs, timelines, and user journeys, tree-shaken into its own subpath.',
    keywords: ['dsl', 'parseFlowDsl', 'serializeFlowDsl', 'FlowDslError', 'flowchart', 'state', 'er', 'entity', 'class', 'architecture', 'mindmap', 'sequence', 'sequenceDiagram', 'swimlane', 'orgchart', 'gitgraph', 'timeline', 'journey'],
    sections: [
      {
        id: 'flow-dsl-quickstart',
        heading: 'Two-Way Text & Visual Diagram Authoring',
        paragraphs: [
          'Import from @pallattu/flow/dsl only when you want text-to-graph parsing or serialization. Root @pallattu/flow excludes the DSL parser so JSON-only consumers pay zero extra bundle bytes.',
        ],
        codeTabs: [
          {
            label: 'Parse & Render',
            language: 'ts',
            content: `import { Flow } from '@pallattu/flow';
import { parseFlowDsl, serializeFlowDsl } from '@pallattu/flow/dsl';

const parsed = parseFlowDsl(\`
  flow LR
  group intake "Intake" {
    start([Receive])::trigger
    orders[(Orders DB)]::storage
  }
  gate{Approved?}
  start --> orders --> gate
\`);

const flow = new Flow(document.getElementById('flow')!, {
  nodes: parsed.config.nodes,
  edges: parsed.config.edges,
  groups: parsed.config.groups,
  direction: parsed.config.direction,
});

// Round-trip visual edits back to Flow DSL
const dslText = serializeFlowDsl({
  schemaVersion: 1,
  direction: 'LR',
  ...flow.getState(),
});`,
          },
          {
            label: 'ER & State Syntax',
            language: 'ts',
            content: `import { parseFlowDsl } from '@pallattu/flow/dsl';

const er = parseFlowDsl(\`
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
\`);

const state = parseFlowDsl(\`
  state LR
  [*] --> draft : create
  draft --> approved : approve
  approved --> [*]
\`);`,
          },
          {
            label: 'Class, Arch & Mindmap',
            language: 'ts',
            content: `import { parseFlowDsl } from '@pallattu/flow/dsl';

const cls = parseFlowDsl(\`
  class LR
  class OrderService <<service>> {
    - repo: OrderRepo
    + submit(orderId: uuid): boolean
  }
  class BaseService
  BaseService <|-- OrderService : extends
\`);

const arch = parseFlowDsl(\`
  architecture LR
  group core "Core" {
    api[API Gateway | Node.js / REST]
    db[(Primary DB | PostgreSQL)]
  }
  api -->|SQL| db
\`);

const mind = parseFlowDsl(\`
  mindmap LR
  root([Product Roadmap])
    Data Engine
      Filtering
    Visual Canvas
      Class Diagrams
\`);`,
          },
          {
            label: 'Sequence, Swimlane & Org Chart',
            language: 'ts',
            content: `import { parseFlowDsl } from '@pallattu/flow/dsl';

const seq = parseFlowDsl(\`
  sequenceDiagram
  actor user as "Browser User"
  service api as "API Gateway"
  user ->>+ api: POST /checkout
  api -->>- user: 201 Created
\`);

const lane = parseFlowDsl(\`
  swimlane LR
  lane intake "Intake" {
    start([Request])::start
  }
  lane ops "Platform Ops" {
    ship([Deploy])::end
  }
  start --> ship
\`);

const org = parseFlowDsl(\`
  orgchart
  Maya Lin | CEO
    David Park | VP Engineering
\`);`,
          },
        ],
      },
      {
        id: 'flow-dsl-exports',
        heading: 'DSL Exports & Supported Subset',
        paragraphs: [
          'Supports flow/flowchart/graph, state, er, class, arch/architecture, mindmap, sequence/sequenceDiagram, swimlane, orgchart, gitgraph/gitGraph, timeline, journey, c4/c4context/c4container/c4component, deploy/infra/topology, packet/packet-beta, bpmn, req/requirement/requirementDiagram/sysml, quadrant/quadrantChart, and usecase/usecaseDiagram headers (LR, RL, TB, TD, BT), comments (%%, #, //), brace groups, C4/usecase boundary blocks, deploy zone blocks, BPMN pool/lane blocks, requirement package/subsystem blocks, lane blocks, and subgraph...end blocks, node shapes ([] rect, () rounded, ([]) stadium, {} diamond, [()] cylinder, {{}} hexagon, (()) circle, entity blocks, class blocks with stereotypes and visibility), Title | Subtitle splits, chained edges, ER cardinality connectors, sequence participants/frames/notes/activations, git commits/branches/merges/cherry-picks, timeline sections/periods, user journey ratings, C4 calls, deploy links, packet bit ranges, BPMN calls, requirement traceability links, quadrant axes/points, usecase actors/include/extend calls, and indented mindmap/orgchart trees.',
        ],
        apiRows: [
          { name: 'parseFlowDsl(source, options?)', type: 'Function', description: 'Parses flow, state, er, class, architecture, mindmap, sequence, swimlane, orgchart, gitgraph, timeline, journey, c4, deploy, packet, bpmn, req, quadrant, or usecase DSL text into a validated FlowGraphConfig and runs auto-layout by default.' },
          { name: 'serializeFlowDsl(config, options?)', type: 'Function', description: 'Serializes a FlowGraphConfig back into canonical Pallattu Flow DSL text with round-trip fidelity.' },
          { name: 'FlowDslError', type: 'Error Class', description: 'Typed parse error exposing line, column, and machine-readable code (UNCLOSED_BLOCK, SELF_LOOP, DUPLICATE_EDGE, etc.).' },
        ],
      },
    ],
  },
  {
    id: 'flow-sequence-swimlane-api',
    title: 'Sequence Diagrams, Swimlanes, Org Charts & Fullscreen',
    category: 'API Reference',
    parentTitle: 'Flow API',
    summary:
      'Dedicated sequence interaction layout (lifelines, activations, frames, notes), full-band swimlanes, org hierarchy trees, and WCAG-accessible fullscreen canvas controls.',
    keywords: [
      'sequence',
      'sequenceDiagram',
      'layoutSequenceDiagram',
      'buildSequenceSvgMarkup',
      'swimlane',
      'orgchart',
      'toggleFullscreen',
      'setFullscreen',
      'showFullscreen',
    ],
    sections: [
      {
        id: 'flow-fullscreen-api',
        heading: 'Fullscreen Canvas Mode',
        paragraphs: [
          'Every Flow instance includes a toolbar fullscreen icon button (enabled by default, configurable via showFullscreen or <pallattu-flow show-fullscreen>). Clicking the icon or calling toggleFullscreen() expands the canvas to an accessible viewport overlay and automatically exits on Escape or toggle.',
        ],
        codeTabs: [
          {
            label: 'TypeScript',
            language: 'ts',
            content: `import { Flow } from '@pallattu/flow';

const flow = new Flow(container, {
  nodes,
  edges,
  showFullscreen: true,
  onFullscreenChange: (isFullscreen) => {
    console.log('Fullscreen:', isFullscreen);
  },
});

flow.setFullscreen(true);
const active = flow.isFullscreen();
flow.toggleFullscreen();`,
          },
          {
            label: 'Web Component',
            language: 'html',
            content: `<pallattu-flow show-fullscreen="true" show-minimap="true"></pallattu-flow>`,
          },
        ],
        apiRows: [
          { name: 'showFullscreen', type: 'boolean (default true)', description: 'Shows or hides the fullscreen icon button in the interactive toolbar and on <pallattu-flow show-fullscreen>.' },
          { name: 'isFullscreen() / setFullscreen(next) / toggleFullscreen()', type: 'Methods', description: 'Inspect or imperatively toggle fixed-viewport fullscreen mode and announce transitions to screen readers.' },
          { name: 'onFullscreenChange(fullscreen)', type: 'Callback', description: 'Invoked whenever fullscreen state changes via button click, Escape key, or API method.' },
        ],
      },
      {
        id: 'flow-sequence-api',
        heading: 'Sequence Diagrams, Swimlanes & Org Charts',
        paragraphs: [
          'Pass sequence: FlowSequenceDiagram to Flow or buildSequenceSvgMarkup() to render lifelines, activation bars, self-calls, alt/opt/loop/par/critical frames with else/and dividers, and positioned notes. Set layoutMode: "swimlane" to align group bands edge-to-edge across ranks, or parse orgchart indented trees for TB reporting charts.',
        ],
        codeTabs: [
          {
            label: 'Headless Sequence',
            language: 'ts',
            content: `import { layoutSequenceDiagram, buildSequenceSvgMarkup } from '@pallattu/flow';

const sequence = {
  participants: [
    { id: 'client', label: 'Web App', kind: 'actor' as const },
    { id: 'api', label: 'Gateway', kind: 'service' as const },
  ],
  messages: [
    { id: 'm1', from: 'client', to: 'api', label: 'GET /health', style: 'sync' as const, activateTarget: true },
    { id: 'm2', from: 'api', to: 'client', label: '200 OK', style: 'reply' as const, deactivateSource: true },
  ],
};

const layout = layoutSequenceDiagram(sequence);
const svg = buildSequenceSvgMarkup(sequence, { theme: 'dark', title: 'Health Check' });`,
          },
          {
            label: 'Swimlane Config',
            language: 'ts',
            content: `import { autoLayoutFlowGraph } from '@pallattu/flow';

const laidOut = autoLayoutFlowGraph(nodes, edges, {
  direction: 'LR',
  layoutMode: 'swimlane',
}, groups);`,
          },
        ],
        apiRows: [
          { name: 'layoutSequenceDiagram(sequence)', type: 'Function', description: 'Zero-DOM geometric solver returning participant boxes, lifelines, activation bars, routed messages, frames, notes, and total bounds.' },
          { name: 'buildSequenceSvgMarkup(sequence, options?)', type: 'Function', description: 'Generates standalone light or dark SVG markup directly from a FlowSequenceDiagram object.' },
          { name: "layoutMode: 'hierarchical' | 'swimlane'", type: 'FlowLayoutMode', description: 'Selects full-band cross-functional lane layout in autoLayoutFlowGraph(), computeGroupBounds(), Flow, and SVG export.' },
        ],
      },
    ],
  },
  {
    id: 'flow-gitgraph-api',
    title: 'Git Branch & Commit Graph (@pallattu/flow)',
    category: 'API Reference',
    parentTitle: 'Flow API',
    summary:
      'Chronological branch rails, normal/highlight/reverse commit shapes, merges, dashed cherry-picks, release tags, LR/TB orientations, and standalone SVG export.',
    keywords: [
      'gitgraph',
      'gitGraph',
      'FlowGitGraph',
      'FlowGitBranch',
      'FlowGitCommit',
      'layoutGitGraph',
      'buildGitGraphSvgMarkup',
      'cherry-pick',
      'merge',
    ],
    sections: [
      {
        id: 'gitgraph-api-overview',
        heading: 'Git Branch Graph Configuration & Layout',
        paragraphs: [
          'Pass gitGraph: FlowGitGraph to Flow or buildGitGraphSvgMarkup(), or parse gitgraph LR / gitgraph TB scripts via @pallattu/flow/dsl using branch, checkout, commit, merge, and cherry-pick commands.',
        ],
        codeTabs: [
          {
            label: 'Headless & SVG',
            language: 'ts',
            content: `import { layoutGitGraph, buildGitGraphSvgMarkup } from '@pallattu/flow';

const gitGraph = {
  mainBranchName: 'main',
  orientation: 'LR' as const,
  branches: [
    { name: 'main', order: 0 },
    { name: 'feature/auth', order: 1 },
  ],
  commits: [
    { id: 'c1', branch: 'main', label: 'Init', tag: 'v0.1' },
    { id: 'c2', branch: 'feature/auth', label: 'PKCE', parents: ['c1'], type: 'highlight' as const },
    { id: 'c3', branch: 'main', label: 'Merge auth', parents: ['c1', 'c2'], tag: 'v1.0' },
  ],
};

const layout = layoutGitGraph(gitGraph);
const svg = buildGitGraphSvgMarkup(gitGraph, { theme: 'light', title: 'Release Flow' });`,
          },
          {
            label: 'Flow DSL',
            language: 'ts',
            content: `import { parseFlowDsl } from '@pallattu/flow/dsl';

const parsed = parseFlowDsl(\`
  gitgraph LR
  commit id: "c1" msg: "Init" tag: "v0.1"
  branch develop order: 1
  commit id: "c2" msg: "Core API"
  checkout main
  merge develop id: "c3" tag: "v1.0"
\`);`,
          },
        ],
        apiRows: [
          { name: 'layoutGitGraph(graph)', type: 'Function', description: 'Zero-DOM layout engine computing branch rail tracks, commit coordinates, Bezier merge/cherry-pick curves, tag badge bounds, and graph bounds.' },
          { name: 'buildGitGraphSvgMarkup(graph, options?)', type: 'Function', description: 'Generates self-contained light or dark SVG markup directly from a FlowGitGraph object.' },
          { name: 'FlowGitBranch / FlowGitCommit / FlowGitCommitType', type: 'Types', description: 'Typed branch lane ordering/color metadata and commits with parents, cherryPickFrom, tag, label, and normal/reverse/highlight shapes.' },
        ],
      },
    ],
  },
  {
    id: 'flow-timeline-api',
    title: 'Timeline & Milestone Roadmap (@pallattu/flow)',
    category: 'API Reference',
    parentTitle: 'Flow API',
    summary:
      'Chronological phase sections, milestone period pills along a horizontal axis, stacked event cards, and standalone light/dark SVG export.',
    keywords: [
      'timeline',
      'FlowTimelineDiagram',
      'FlowTimelineSection',
      'FlowTimelinePeriod',
      'layoutTimelineDiagram',
      'buildTimelineSvgMarkup',
    ],
    sections: [
      {
        id: 'timeline-api-overview',
        heading: 'Timeline Roadmap Configuration & Layout',
        paragraphs: [
          'Pass timeline: FlowTimelineDiagram to Flow or buildTimelineSvgMarkup(), or parse timeline scripts via @pallattu/flow/dsl using title, section, and <period> : <event> statements.',
        ],
        codeTabs: [
          {
            label: 'Headless & SVG',
            language: 'ts',
            content: `import { layoutTimelineDiagram, buildTimelineSvgMarkup } from '@pallattu/flow';

const timeline = {
  title: 'Platform Roadmap',
  sections: [
    {
      id: 'phase1',
      title: 'Phase 1',
      periods: [
        { id: 'q1', label: 'Q1', events: ['Core Schema', 'Streaming Ingest'] },
        { id: 'q2', label: 'Q2', events: ['Auto-Layout Engine'] },
      ],
    },
  ],
};

const layout = layoutTimelineDiagram(timeline);
const svg = buildTimelineSvgMarkup(timeline, { theme: 'light' });`,
          },
          {
            label: 'Flow DSL',
            language: 'ts',
            content: `import { parseFlowDsl } from '@pallattu/flow/dsl';

const parsed = parseFlowDsl(\`
  timeline
  title Platform Roadmap
  section Phase 1
    Q1 : Core Schema : Streaming Ingest
    Q2 : Auto-Layout Engine
\`);`,
          },
        ],
        apiRows: [
          { name: 'layoutTimelineDiagram(timeline)', type: 'Function', description: 'Zero-DOM layout engine computing section header spans, horizontal axis coordinates, period badges, stacked event cards, and bounds.' },
          { name: 'buildTimelineSvgMarkup(timeline, options?)', type: 'Function', description: 'Generates self-contained light or dark SVG markup directly from a FlowTimelineDiagram object.' },
          { name: 'FlowTimelineSection / FlowTimelinePeriod', type: 'Types', description: 'Typed roadmap sections, color overrides, period labels, and ordered event descriptions.' },
        ],
      },
    ],
  },
  {
    id: 'flow-journey-api',
    title: 'User Journey Map (@pallattu/flow)',
    category: 'API Reference',
    parentTitle: 'Flow API',
    summary:
      'Stage sections, 1-5 satisfaction scores, actor legends, smooth sentiment curves, facial markers, and standalone light/dark SVG export.',
    keywords: [
      'journey',
      'FlowJourneyDiagram',
      'FlowJourneySection',
      'FlowJourneyTask',
      'layoutJourneyDiagram',
      'buildJourneySvgMarkup',
    ],
    sections: [
      {
        id: 'journey-api-overview',
        heading: 'User Journey Configuration & Sentiment Layout',
        paragraphs: [
          'Pass journey: FlowJourneyDiagram to Flow or buildJourneySvgMarkup(), or parse journey scripts via @pallattu/flow/dsl using title, section, and <task>: <score 1..5>: <actors> statements.',
        ],
        codeTabs: [
          {
            label: 'Headless & SVG',
            language: 'ts',
            content: `import { layoutJourneyDiagram, buildJourneySvgMarkup } from '@pallattu/flow';

const journey = {
  title: 'Onboarding Journey',
  sections: [
    {
      id: 'discover',
      title: 'Discovery',
      tasks: [
        { id: 'docs', label: 'Find API Docs', score: 5, actors: ['Developer'] },
        { id: 'sso', label: 'Configure SSO', score: 2, actors: ['Admin'] },
      ],
    },
  ],
};

const layout = layoutJourneyDiagram(journey);
const svg = buildJourneySvgMarkup(journey, { theme: 'light' });`,
          },
          {
            label: 'Flow DSL',
            language: 'ts',
            content: `import { parseFlowDsl } from '@pallattu/flow/dsl';

const parsed = parseFlowDsl(\`
  journey
  title Onboarding Journey
  section Discovery
    Find API Docs: 5: Developer
    Configure SSO: 2: Admin
\`);`,
          },
        ],
        apiRows: [
          { name: 'layoutJourneyDiagram(journey)', type: 'Function', description: 'Zero-DOM layout engine computing actor legend pills, section headers, task cards, score-mapped Y coordinates, sentiment curve path, and bounds.' },
          { name: 'buildJourneySvgMarkup(journey, options?)', type: 'Function', description: 'Generates self-contained light or dark SVG markup directly from a FlowJourneyDiagram object.' },
          { name: 'FlowJourneySection / FlowJourneyTask', type: 'Types', description: 'Typed journey stages, task satisfaction scores (1-5), and associated actor names.' },
        ],
      },
    ],
  },
  {
    id: 'flow-c4-api',
    title: 'C4 Architecture Diagrams',
    category: 'API Reference',
    parentTitle: 'Flow API',
    summary:
      'C4 Context, Container, and Component diagrams parsed via @pallattu/flow/dsl into interactive Flow nodes, boundary groups, shapes, and sync/async orthogonal relationships.',
    keywords: [
      'c4',
      'c4context',
      'c4container',
      'c4component',
      'system_boundary',
      'container_boundary',
      'enterprise_boundary',
      'person',
      'container_db',
      'container_queue',
      'rel',
      'rel_async',
      'rel_bi',
    ],
    sections: [
      {
        id: 'flow-c4-overview',
        heading: 'C4 Model Directives & Interactive Graph Compilation',
        paragraphs: [
          'Author C4 Context, Container, and Component views with @pallattu/flow/dsl using c4, c4context, c4container, or c4component headers. Elements compile into native interactive FlowNode shapes (stadium actors, rounded containers, cylinders for databases, hexagons for queues, rectangles for systems), boundaries compile into FlowGroup frames, and relationships compile into orthogonal sync/async/bidirectional edges.',
        ],
        codeTabs: [
          {
            label: 'C4 Container DSL',
            language: 'ts',
            content: `import { Flow } from '@pallattu/flow';
import { parseFlowDsl, serializeFlowDsl } from '@pallattu/flow/dsl';

const parsed = parseFlowDsl(\`
  c4 TB
  title Online Ordering Architecture
  person(customer, "Customer", "Places orders")
  system_boundary(orders, "Ordering Platform") {
    container(web, "Web App", "TypeScript UI", "Catalog & cart")
    container(api, "Order API", "Node.js HTTPS", "Checkout logic")
    container_db(db, "Orders DB", "PostgreSQL", "Order ledger")
    container_queue(events, "Event Bus", "Async Queue", "Fulfillment stream")
  }
  system_ext(payment, "Payment Gateway", "HTTPS API", "Card settlement")
  rel(customer, web, "Browses", "HTTPS")
  rel(web, api, "Places order", "JSON")
  rel(api, db, "Persists", "SQL/TLS")
  rel_async(api, events, "OrderPlaced", "Async")
  rel(api, payment, "Charges card", "REST")
\`);

const flow = new Flow(document.getElementById('flow')!, {
  nodes: parsed.config.nodes,
  edges: parsed.config.edges,
  groups: parsed.config.groups,
  direction: parsed.config.direction,
});

const roundTripDsl = serializeFlowDsl({
  schemaVersion: 1,
  direction: parsed.config.direction,
  ...flow.getState(),
});`,
          },
        ],
        apiRows: [
          { name: 'person / person_ext', type: 'C4 Element Calls', description: 'Declares internal or external human actors mapped to stadium-shaped nodes.' },
          { name: 'system / system_ext / system_db', type: 'C4 Element Calls', description: 'Declares software systems or external system stores mapped to rect and cylinder nodes.' },
          { name: 'container / container_db / container_queue / component', type: 'C4 Element Calls', description: 'Declares runtime containers, database stores (cylinder), message queues (hexagon), and internal components (rounded).' },
          { name: 'boundary / enterprise_boundary / system_boundary / container_boundary', type: 'Boundary Blocks', description: 'Groups contained elements inside labeled FlowGroup boundary boxes during group-aware auto-layout.' },
          { name: 'rel / rel_async / rel_bi', type: 'Relationship Calls', description: 'Creates orthogonal solid, dashed async, or bidirectional relationships with optional label and protocol metadata.' },
        ],
      },
    ],
  },
  {
    id: 'flow-deploy-api',
    title: 'Cloud & Kubernetes Deployment Topologies',
    category: 'API Reference',
    parentTitle: 'Flow API',
    summary:
      'Infrastructure and Kubernetes topology diagrams with native FlowNodeIcon badges, nested VPC/cluster/zone frames, and deploy/infra/topology DSL.',
    keywords: [
      'deploy',
      'infra',
      'topology',
      'kubernetes',
      'k8s',
      'pod',
      'vpc',
      'region',
      'cluster',
      'cdn',
      'firewall',
      'gateway',
      'FlowNodeIcon',
      'VALID_FLOW_NODE_ICONS',
    ],
    sections: [
      {
        id: 'flow-deploy-overview',
        heading: 'Infrastructure Icons, Zones & Deploy DSL',
        paragraphs: [
          'Use node.icon (FlowNodeIcon) on any FlowNode to render a native SVG infrastructure icon in both the interactive DOM canvas and exported SVG, or author full infrastructure topologies using deploy, infra, or topology scripts via @pallattu/flow/dsl.',
        ],
        codeTabs: [
          {
            label: 'Deploy Topology DSL',
            language: 'ts',
            content: `import { Flow } from '@pallattu/flow';
import { parseFlowDsl, serializeFlowDsl } from '@pallattu/flow/dsl';

const parsed = parseFlowDsl(\`
  deploy LR
  title Cloud & Kubernetes Production Topology
  user(users, "End Users", "HTTPS")
  cdn(edge, "Edge CDN", "Global Anycast")
  vpc(prod_vpc, "Production VPC", "10.0.0.0/16") {
    cluster(k8s, "K8s Compute Cluster") {
      pod(api_pod, "API Pods x6", "2 vCPU / 4 GB")
    }
    db(pg, "Primary RDS", "Multi-AZ Postgres")
  }
  link(users, edge, "HTTPS")
  link(edge, api_pod, "Route", "gRPC")
  api_pod --> pg : SQL/TLS
\`);

const flow = new Flow(document.getElementById('flow')!, {
  nodes: parsed.config.nodes,
  edges: parsed.config.edges,
  groups: parsed.config.groups,
  direction: parsed.config.direction,
});

const roundTripDsl = serializeFlowDsl({
  schemaVersion: 1,
  direction: parsed.config.direction,
  ...flow.getState(),
});`,
          },
        ],
        apiRows: [
          { name: 'FlowNode.icon / FlowNodeIcon', type: 'Option & Type', description: 'Optional built-in SVG icon badge ("cloud", "region", "vpc", "cluster", "pod", "service", "gateway", "lb", "db", "cache", "queue", "storage", "cdn", "firewall", "function", "user", "actor").' },
          { name: 'region / vpc / subnet / cluster / zone', type: 'Zone Blocks', description: 'Groups infrastructure nodes into color-coded FlowGroup network/cluster frames.' },
          { name: 'cdn / firewall / lb / gateway / pod / k8s_pod / service / fn / db / cache / queue / storage / user / cloud', type: 'Deploy Elements', description: 'Declares typed infrastructure components with automatic icons, shapes, and spec subtitles.' },
          { name: 'link / async_link / bi_link (and --> / -.-> / <->)', type: 'Network Links', description: 'Defines orthogonal solid, async dashed, or bidirectional network connections with protocol labels.' },
        ],
      },
    ],
  },
  {
    id: 'flow-packet-api',
    title: 'Packet & Protocol Bit-Field Diagrams',
    category: 'API Reference',
    parentTitle: 'Flow API',
    summary:
      'Dedicated RFC-style bit-field layout (top bit ruler, row offsets, word wrapping) rendered via Flow packet option, buildPacketSvgMarkup(), or packet DSL.',
    keywords: [
      'packet',
      'packet-beta',
      'layoutPacketDiagram',
      'buildPacketSvgMarkup',
      'FlowPacketDiagram',
      'FlowPacketField',
      'bitsPerRow',
    ],
    sections: [
      {
        id: 'flow-packet-overview',
        heading: 'Bit-Field Layout & Packet DSL',
        paragraphs: [
          'Pass packet: FlowPacketDiagram to Flow or buildPacketSvgMarkup(), or author packet scripts via @pallattu/flow/dsl using explicit bit ranges (0-15: "Label"), single-bit flags (106: "URG"), or incremental widths (+16: "Length"). Multi-row wrapping automatically splits fields across configurable 8..64-bit rows.',
        ],
        codeTabs: [
          {
            label: 'Headless & SVG',
            language: 'ts',
            content: `import { layoutPacketDiagram, buildPacketSvgMarkup } from '@pallattu/flow';

const packet = {
  title: 'TCP Header',
  bitsPerRow: 32,
  fields: [
    { id: 'src', startBit: 0, endBit: 15, label: 'Source Port' },
    { id: 'dst', startBit: 16, endBit: 31, label: 'Destination Port' },
    { id: 'seq', startBit: 32, endBit: 63, label: 'Sequence Number' },
  ],
};

const layout = layoutPacketDiagram(packet);
const svg = buildPacketSvgMarkup(packet, { theme: 'light' });`,
          },
          {
            label: 'Flow DSL',
            language: 'ts',
            content: `import { parseFlowDsl } from '@pallattu/flow/dsl';

const parsed = parseFlowDsl(\`
  packet
  title TCP Header
  bits 32
  0-15: "Source Port"
  +16: "Destination Port"
  32-63: "Sequence Number"
\`);`,
          },
        ],
        apiRows: [
          { name: 'layoutPacketDiagram(packet)', type: 'Function', description: 'Zero-DOM bit-grid engine computing ruler ticks, row offsets, row-wrapped field blocks, and bounds.' },
          { name: 'buildPacketSvgMarkup(packet, options?)', type: 'Function', description: 'Produces standalone light or dark SVG markup directly from a FlowPacketDiagram.' },
          { name: 'FlowPacketDiagram / FlowPacketField', type: 'Types', description: 'Typed packet schema with optional bitsPerRow (8-64, default 32) and non-overlapping [startBit, endBit] fields.' },
        ],
      },
    ],
  },
  {
    id: 'flow-bpmn-api',
    title: 'BPMN 2.0 Process Diagrams',
    category: 'API Reference',
    parentTitle: 'Flow API',
    summary:
      'BPMN 2.0 process choreography with start, double-ring intermediate/timer/message, and thick-ring end/error events, XOR/AND/OR gateways, tasks, pools/lanes, and message flows.',
    keywords: [
      'bpmn',
      'pool',
      'lane',
      'start_event',
      'intermediate_event',
      'timer_event',
      'message_event',
      'end_event',
      'error_end',
      'xor_gateway',
      'and_gateway',
      'or_gateway',
      'user_task',
      'service_task',
      'script_task',
      'message_flow',
    ],
    sections: [
      {
        id: 'flow-bpmn-overview',
        heading: 'BPMN Event Rings, Gateways & Swimlane Pools',
        paragraphs: [
          'Author BPMN 2.0 diagrams via bpmn DSL scripts or standard Flow nodes and swimlane groups. Events render semantic BPMN circle strokes (thin start ring, concentric double-ring intermediate/timer/message events, thick 3.5px terminating end/error rings) in both the interactive canvas and buildFlowSvgMarkup().',
        ],
        codeTabs: [
          {
            label: 'BPMN 2.0 DSL',
            language: 'ts',
            content: `import { Flow } from '@pallattu/flow';
import { parseFlowDsl, serializeFlowDsl } from '@pallattu/flow/dsl';

const parsed = parseFlowDsl(\`
  bpmn LR
  lane(intake, "Order Intake") {
    start_event(start, "Order Placed")
    user_task(review, "Review Credit", "Manual queue")
    xor_gateway(gw1, "Approved?")
    end_event(done, "Closed")
  }
  flow(start, review)
  flow(review, gw1)
  flow(gw1, done, "Yes")
\`);

const flow = new Flow(document.getElementById('flow')!, {
  nodes: parsed.config.nodes,
  edges: parsed.config.edges,
  groups: parsed.config.groups,
  layoutMode: parsed.config.layoutMode,
  direction: parsed.config.direction,
});

const roundTripDsl = serializeFlowDsl({
  schemaVersion: 1,
  direction: parsed.config.direction,
  ...flow.getState(),
});`,
          },
        ],
        apiRows: [
          { name: 'start_event / intermediate_event / timer_event / message_event / end_event / error_end', type: 'BPMN Events', description: 'Renders circle event nodes with BPMN stroke semantics (double ring on intermediate events, thick 3.5px border on end events).' },
          { name: 'xor_gateway / and_gateway / or_gateway', type: 'BPMN Gateways', description: 'Renders diamond gateway nodes with XOR, parallel AND (+), or inclusive OR (O) icons.' },
          { name: 'task / user_task / service_task / script_task', type: 'BPMN Tasks', description: 'Declares typed activity cards with optional role/service subtitles.' },
          { name: 'pool / lane & flow / message_flow / default_flow', type: 'Pools & Connectors', description: 'Enables swimlane pool bands and orthogonal sequence vs. dashed circle-start message flows.' },
        ],
      },
    ],
  },
  {
    id: 'flow-req-api',
    title: 'Block & Requirement Traceability Diagrams',
    category: 'API Reference',
    parentTitle: 'Flow API',
    summary:
      'Systems engineering requirement cards, hardware/constraint blocks, test cases, package boundaries, and satisfies/verifies/derives/refines/contains traceability links.',
    keywords: [
      'req',
      'requirement',
      'requirementDiagram',
      'sysml',
      'functional_req',
      'security_req',
      'performance_req',
      'design_constraint',
      'block',
      'test_case',
      'satisfies',
      'verifies',
      'derives',
      'contains',
    ],
    sections: [
      {
        id: 'flow-req-overview',
        heading: 'Requirement Blocks & Traceability Links',
        paragraphs: [
          'Author systems and hardware traceability graphs via req, requirement, requirementDiagram, or sysml DSL scripts in @pallattu/flow/dsl. Elements compile cleanly into interactive stereotype cards (FlowNode with shape: "class") inside optional package/subsystem boundaries, and traceability edges render labeled dashed/diamond connectors.',
        ],
        codeTabs: [
          {
            label: 'Requirement & Block DSL',
            language: 'ts',
            content: `import { Flow } from '@pallattu/flow';
import { parseFlowDsl, serializeFlowDsl } from '@pallattu/flow/dsl';

const parsed = parseFlowDsl(\`
  req TB
  package(sys_pkg, "ECU Safety System") {
    functional_req r_heartbeat "Telemetry Heartbeat" {
      id: REQ-101
      risk: High
      verifymethod: Test
    }
    block ecu_fw "Telemetry MCU" {
      target: Cortex-M4
    }
  }
  ecu_fw - satisfies -> r_heartbeat
\`);

const flow = new Flow(document.getElementById('flow')!, {
  nodes: parsed.config.nodes,
  edges: parsed.config.edges,
  groups: parsed.config.groups,
  direction: parsed.config.direction,
});`,
          },
        ],
        apiRows: [
          { name: 'requirement / functional_req / interface_req / performance_req / security_req / design_constraint', type: 'Requirement Blocks', description: 'Declares typed requirement stereotype cards with arbitrary id/text/risk/verifymethod property rows.' },
          { name: 'block / element / test_case & package / subsystem', type: 'Design & Verification', description: 'Declares hardware/software design blocks, test verification cases, and enclosing package/subsystem groups.' },
          { name: 'satisfies / verifies / derives / refines / traces / copies / contains', type: 'Traceability Links', description: 'Supports both arrow (a - satisfies -> b) and call syntax with stereotyped orthogonal links.' },
        ],
      },
    ],
  },
  {
    id: 'flow-quadrant-api',
    title: 'Quadrant Priority Matrix Diagrams',
    category: 'API Reference',
    parentTitle: 'Flow API',
    summary:
      'Dedicated 2x2 strategic quadrant chart layout and SVG generator (layoutQuadrantDiagram, buildQuadrantSvgMarkup) plus quadrant/quadrantChart DSL and JSON.',
    keywords: [
      'quadrant',
      'quadrantChart',
      'layoutQuadrantDiagram',
      'buildQuadrantSvgMarkup',
      'FlowQuadrantDiagram',
      'FlowQuadrantPoint',
    ],
    sections: [
      {
        id: 'flow-quadrant-overview',
        heading: '2x2 Priority Matrix & Quadrant DSL',
        paragraphs: [
          'Pass quadrant: FlowQuadrantDiagram to Flow or buildQuadrantSvgMarkup(), or author quadrant/quadrantChart DSL scripts in @pallattu/flow/dsl with custom x-axis/y-axis endpoints, corner quadrant labels (quadrant-1 through quadrant-4), and normalized [x, y] items.',
        ],
        codeTabs: [
          {
            label: 'Headless & SVG',
            language: 'ts',
            content: `import { layoutQuadrantDiagram, buildQuadrantSvgMarkup } from '@pallattu/flow';

const quadrant = {
  title: 'Engineering Priorities',
  xAxis: ['Low Effort', 'High Effort'] as [string, string],
  yAxis: ['Low Impact', 'High Impact'] as [string, string],
  quadrants: ['Strategic Bets', 'Quick Wins', 'Fill-Ins', 'Re-evaluate'] as [string, string, string, string],
  points: [
    { id: 'q1', label: 'CSV Fix', x: 0.22, y: 0.86 },
    { id: 'q2', label: 'OIDC SSO', x: 0.76, y: 0.84 },
  ],
};

const layout = layoutQuadrantDiagram(quadrant);
const svg = buildQuadrantSvgMarkup(quadrant, { theme: 'light' });`,
          },
        ],
        apiRows: [
          { name: 'layoutQuadrantDiagram(quadrant)', type: 'Function', description: 'Computes 2x2 cell rects, crosshair lines, normalized point coordinates, and diagram bounds.' },
          { name: 'buildQuadrantSvgMarkup(quadrant, options?)', type: 'Function', description: 'Generates self-contained light or dark SVG markup directly from a FlowQuadrantDiagram.' },
          { name: 'FlowQuadrantDiagram / FlowQuadrantPoint', type: 'Types', description: 'Typed 4-quadrant metadata and [0..1, 0..1] normalized point items.' },
        ],
      },
    ],
  },
  {
    id: 'flow-usecase-api',
    title: 'UML Use-Case Diagrams',
    category: 'API Reference',
    parentTitle: 'Flow API',
    summary:
      'Actors, system boundaries, oval use-case nodes, and uses/include/extend/generalizes associations parsed via @pallattu/flow/dsl into interactive Flow graphs.',
    keywords: [
      'usecase',
      'usecaseDiagram',
      'actor',
      'system',
      'uses',
      'include',
      'extend',
      'generalizes',
    ],
    sections: [
      {
        id: 'flow-usecase-overview',
        heading: 'Actors, Boundaries & Include/Extend Links',
        paragraphs: [
          'Author UML use-case views using usecase or usecaseDiagram in @pallattu/flow/dsl. Declare actors with actor(), system boundaries with system(), stadium use-case nodes with usecase(), and semantic associations with uses(), include(), extend(), and generalizes().',
        ],
        codeTabs: [
          {
            label: 'Use-Case DSL',
            language: 'ts',
            content: `import { Flow } from '@pallattu/flow';
import { parseFlowDsl } from '@pallattu/flow/dsl';

const parsed = parseFlowDsl(\`
  usecase LR
  actor(shopper, "Shopper")
  system(store, "Ordering Platform") {
    usecase(uc_checkout, "Checkout Cart")
    usecase(uc_auth, "Sign In (OAuth2)")
  }
  uses(shopper, uc_checkout)
  include(uc_checkout, uc_auth)
\`);

const flow = new Flow(document.getElementById('flow')!, {
  nodes: parsed.config.nodes,
  edges: parsed.config.edges,
  groups: parsed.config.groups,
  direction: parsed.config.direction,
});`,
          },
        ],
        apiRows: [
          { name: 'actor(id, "Label", "Role?")', type: 'Actor Declaration', description: 'Renders an actor node with the built-in actor icon badge.' },
          { name: 'usecase(id, "Label", "Note?") & system(id, "Label")', type: 'Use Cases & System', description: 'Creates stadium use-case pills nested inside a FlowGroup system boundary frame.' },
          { name: 'uses / include / extend / generalizes', type: 'Associations', description: 'Generates solid association, dashed <<include>>/<<extend>>, or hollow-triangle generalization connectors.' },
        ],
      },
    ],
  },
  {
    id: 'flow-activity-api',
    title: 'UML Activity Diagrams',
    category: 'API Reference',
    parentTitle: 'Flow API',
    summary:
      'UML 2.5 control-flow and object-flow activity diagrams with initial, activity-final, flow-final, fork/join sync bars, decision/merge diamonds, send-signal and accept-event nodes, and swimlane partitions.',
    keywords: [
      'activity',
      'activityDiagram',
      'initial',
      'final',
      'activity_final',
      'flow_final',
      'action',
      'decision',
      'merge',
      'fork',
      'join',
      'send_signal',
      'accept_event',
      'object_node',
      'object_flow',
      'partition',
      'syncBar',
      'sendSignal',
      'acceptEvent',
    ],
    sections: [
      {
        id: 'flow-activity-overview',
        heading: 'Control Nodes, Signal Shapes & Activity Partitions',
        paragraphs: [
          'Author UML 2.5 Activity diagrams via activity DSL scripts (@pallattu/flow/dsl) or standard Flow node shapes (circle control nodes, sendSignal convex pentagons, acceptEvent concave notch shapes, and syncBar fork/join bars) across both interactive DOM canvases and standalone SVG export.',
        ],
        codeTabs: [
          {
            label: 'Activity DSL',
            language: 'ts',
            content: `import { Flow } from '@pallattu/flow';
import { parseFlowDsl, serializeFlowDsl } from '@pallattu/flow/dsl';

const parsed = parseFlowDsl(\`
  activity TB
  partition(fulfillment, "Fulfillment") {
    initial(start, "Start")
    fork(fk, "Split")
    action(pack, "Pack Items")
    send_signal(notify, "Send Receipt")
    join(jn, "Join")
    accept_event(ack, "Confirmed")
    final(done, "Done")
  }
  start --> fk
  fk --> pack
  fk --> notify
  pack --> jn
  notify --> jn
  jn --> ack
  ack --> done
\`);

const flow = new Flow(document.getElementById('flow')!, {
  nodes: parsed.config.nodes,
  edges: parsed.config.edges,
  groups: parsed.config.groups,
  layoutMode: parsed.config.layoutMode,
  direction: parsed.config.direction,
});

const roundTripDsl = serializeFlowDsl({
  schemaVersion: 1,
  direction: parsed.config.direction,
  ...flow.getState(),
});`,
          },
        ],
        apiRows: [
          { name: 'initial / final / flow_final', type: 'Control Circles', description: 'Renders UML initial dot, bullseye activity-final ring, and X-crossed flow-final circle.' },
          { name: 'fork / join', type: 'syncBar Shapes', description: 'Renders orientation-aware horizontal (TB/BT) or vertical (LR/RL) synchronization bars.' },
          { name: 'send_signal / accept_event', type: 'sendSignal / acceptEvent', description: 'Renders convex send-signal pentagons and concave accept-event flag shapes.' },
          { name: 'decision / merge / action / object_node & partition', type: 'Actions & Partitions', description: 'Declares decision/merge diamonds, actions, object state cards, swimlane partitions, and solid control or dashed object_flow links.' },
        ],
      },
    ],
  },
  {
    id: 'flow-component-api',
    title: 'UML Component Diagrams',
    category: 'API Reference',
    parentTitle: 'Flow API',
    summary:
      'UML 2.5 <<component>> cards with tab icon badges, square border ports, provided/required lollipop and socket interface connectors, assemblies, delegation/dependency edges, artifacts, and subsystem boundaries.',
    keywords: [
      'component',
      'componentDiagram',
      'port',
      'interface',
      'artifact',
      'database',
      'subsystem',
      'provides',
      'requires',
      'assembly',
      'delegates',
      'depends',
      'lollipop',
      'socket',
    ],
    sections: [
      {
        id: 'flow-component-overview',
        heading: 'Components, Border Ports & Ball-and-Socket Interfaces',
        paragraphs: [
          'Author UML 2.5 Component diagrams via component DSL scripts (@pallattu/flow/dsl) or standard Flow nodes with icon: "component", stereotype: "component", border ports, and lollipop/socket edge markers across both interactive DOM canvases and SVG export.',
        ],
        codeTabs: [
          {
            label: 'Component DSL',
            language: 'ts',
            content: `import { Flow } from '@pallattu/flow';
import { parseFlowDsl, serializeFlowDsl } from '@pallattu/flow/dsl';

const parsed = parseFlowDsl(\`
  component LR
  subsystem(edge, "Edge Layer") {
    component(gw, "API Gateway", "Edge router") {
      port(p_auth, "Auth", out, right)
    }
    interface(auth_if, "ITokenVerifier")
  }
  component(auth, "Auth Service") {
    port(p_verify, "Verify", out, left)
  }
  provides(gw.p_auth, auth_if, "JWT")
  requires(auth.p_verify, auth_if)
\`);

const flow = new Flow(document.getElementById('flow')!, {
  nodes: parsed.config.nodes,
  edges: parsed.config.edges,
  groups: parsed.config.groups,
  direction: parsed.config.direction,
});

const roundTripDsl = serializeFlowDsl({
  schemaVersion: 1,
  direction: parsed.config.direction,
  ...flow.getState(),
});`,
          },
        ],
        apiRows: [
          { name: 'component(id, "Label", "Subtitle?") { port(...) }', type: 'Component & Ports', description: 'Renders a <<component>> card with the UML component tab icon and square border ports.' },
          { name: 'interface / artifact / database & subsystem', type: 'Elements & Boundaries', description: 'Declares interface nodes, <<artifact>> cards, cylinder stores, and nested subsystem group frames.' },
          { name: 'provides / requires / assembly', type: 'Interface Connectors', description: 'Renders provided lollipop (ball), required socket (cup), and paired lollipop-to-socket assembly connectors.' },
          { name: 'delegates / depends', type: 'Routing & Dependencies', description: 'Declares <<delegate>> arrows and dashed <<use>> dependency links between components or ports.' },
        ],
      },
    ],
  },
  {
    id: 'flow-object-api',
    title: 'UML Object Diagrams',
    category: 'API Reference',
    parentTitle: 'Flow API',
    summary:
      'UML 2.5 runtime instance snapshots with underlined instanceName : ClassName headers, attribute = value slot compartments (FlowObjectSlot), snapshot boundaries, and instance association/composition links.',
    keywords: [
      'object',
      'objectDiagram',
      'FlowObjectSlot',
      'slots',
      'snapshot',
      'link',
      'instance',
      'uml_object',
    ],
    sections: [
      {
        id: 'flow-object-overview',
        heading: 'Object Instances, Runtime Slots & Snapshot Links',
        paragraphs: [
          'Author UML 2.5 Object diagrams via object DSL scripts (@pallattu/flow/dsl) or Flow nodes with shape: "object" and typed FlowObjectSlot[] compartments across both interactive DOM cards and standalone SVG export.',
        ],
        codeTabs: [
          {
            label: 'Object Snapshot DSL',
            language: 'ts',
            content: `import { Flow } from '@pallattu/flow';
import { parseFlowDsl, serializeFlowDsl } from '@pallattu/flow/dsl';

const parsed = parseFlowDsl(\`
  object LR
  snapshot(tx, "Runtime Cart") {
    object order104 "order104 : Order" {
      orderId = "ORD-104"
      totalUsd : number = 249.50
    }
    object item1 "item1 : LineItem" {
      sku = "SKU-PRO-1"
      qty = 2
    }
  }
  order104 *-- item1 : items
\`);

const flow = new Flow(document.getElementById('flow')!, {
  nodes: parsed.config.nodes,
  edges: parsed.config.edges,
  groups: parsed.config.groups,
  direction: parsed.config.direction,
});

const roundTripDsl = serializeFlowDsl({
  schemaVersion: 1,
  direction: parsed.config.direction,
  ...flow.getState(),
});`,
          },
        ],
        apiRows: [
          { name: 'object id "inst : Class" { attr = val }', type: 'Object Card', description: 'Renders an underlined instance : Class header and monospace attribute slot rows (or attr : Type = val).' },
          { name: 'snapshot(id, "Label") { ... }', type: 'Snapshot Frame', description: 'Groups related runtime object instances inside a FlowGroup boundary.' },
          { name: '-- / --> / *-- / o-- / link()', type: 'Instance Links', description: 'Creates undirected, navigable, composition, or aggregation instance links with optional roles.' },
        ],
      },
    ],
  },
  {
    id: 'flow-package-api',
    title: 'UML Package Diagrams',
    category: 'API Reference',
    parentTitle: 'Flow API',
    summary:
      'UML 2.5 nested folder-tab package containers (parentGroupId, variant: "package"), leaf package nodes (shape: "package"), visibility modifiers, and <<import>>/<<access>>/<<merge>> dependencies.',
    keywords: [
      'package',
      'packageDiagram',
      'parentGroupId',
      'variant',
      'import',
      'access',
      'merge',
      'depends',
      'namespace',
      'uml_package',
    ],
    sections: [
      {
        id: 'flow-package-overview',
        heading: 'Nested Folder Containers, Visibility & Package Dependencies',
        paragraphs: [
          'Author UML 2.5 Package diagrams via package DSL scripts (@pallattu/flow/dsl) or Flow nodes (shape: "package") and nested FlowGroup containers (variant: "package", parentGroupId) across both interactive DOM canvases and standalone SVG export.',
        ],
        codeTabs: [
          {
            label: 'Package Dependency DSL',
            language: 'ts',
            content: `import { Flow } from '@pallattu/flow';
import { parseFlowDsl, serializeFlowDsl } from '@pallattu/flow/dsl';

const parsed = parseFlowDsl(\`
  package LR
  package(platform, "Platform", +) {
    package(core, "Core Domain", +) {
      package(orders_pkg, "Orders Model", +, "Entities")
      package(pricing_pkg, "Pricing Rules", ~)
    }
  }
  package(checkout_pkg, "Checkout App", +)
  import(checkout_pkg, orders_pkg)
  access(checkout_pkg, pricing_pkg)
  merge(pricing_pkg, orders_pkg)
\`);

const flow = new Flow(document.getElementById('flow')!, {
  nodes: parsed.config.nodes,
  edges: parsed.config.edges,
  groups: parsed.config.groups,
  direction: parsed.config.direction,
});

const roundTripDsl = serializeFlowDsl({
  schemaVersion: 1,
  direction: parsed.config.direction,
  ...flow.getState(),
});`,
          },
        ],
        apiRows: [
          { name: 'package(id, "Label", vis?) { ... }', type: 'Nested Container', description: 'Creates a folder-tab FlowGroup (variant: "package") with optional parentGroupId nesting and visibility badge (+, -, #, ~).' },
          { name: 'package(id, "Label", vis?, "Sub?") & element(...)', type: 'Leaf Nodes', description: 'Creates a standalone folder-tab node (shape: "package") or enclosed element inside the active package block.' },
          { name: 'import / access / merge / depends', type: 'Package Dependencies', description: 'Generates dashed open-arrow dependency edges labeled <<import>>, <<access>>, <<merge>>, or <<use>>.' },
        ],
      },
    ],
  },
  {
    id: 'flow-timing-api',
    title: 'UML Timing Diagrams',
    category: 'API Reference',
    parentTitle: 'Flow API',
    summary:
      'Stepped lifeline state waveforms over a continuous numeric time axis (layoutTimingDiagram, buildTimingSvgMarkup), duration constraint brackets, and cross-lifeline event messages.',
    keywords: [
      'timing',
      'timingDiagram',
      'FlowTimingDiagram',
      'layoutTimingDiagram',
      'buildTimingSvgMarkup',
      'lifeline',
      'waveform',
      'constraint',
    ],
    sections: [
      {
        id: 'flow-timing-overview',
        heading: 'Lifeline Waveforms, Duration Constraints & Time-Stamped Messages',
        paragraphs: [
          'Author UML 2.5 Timing diagrams using timing DSL scripts (@pallattu/flow/dsl) or programmatic FlowTimingDiagram configs passed into Flow, layoutTimingDiagram(), and buildTimingSvgMarkup().',
        ],
        codeTabs: [
          {
            label: 'Timing Diagram DSL & API',
            language: 'ts',
            content: `import { Flow, layoutTimingDiagram, buildTimingSvgMarkup } from '@pallattu/flow';
import { parseFlowDsl } from '@pallattu/flow/dsl';

const parsed = parseFlowDsl(\`
  timing
  title TCP Handshake Timing
  unit ms
  range 0..60
  lifeline client "Client" states [Closed, SynSent, Established]
  lifeline server "Server" states [Listen, SynRcvd, Established]
  at 0 client is Closed
  at 10 client is SynSent : Send SYN
  at 25 client is Established : ACK
  at 0 server is Listen
  at 15 server is SynRcvd : Recv SYN
  at 35 server is Established : Connected
  constraint client 10..25 : RTT 15 ms
  client@10 -> server@15 : SYN
  server@15 -> client@25 : SYN-ACK
\`);

const layout = layoutTimingDiagram(parsed.config.timing!);
const svg = buildTimingSvgMarkup(parsed.config.timing!, { theme: 'light' });

const flow = new Flow(document.getElementById('flow')!, {
  nodes: [],
  edges: [],
  timing: parsed.config.timing,
});`,
          },
        ],
        apiRows: [
          { name: 'lifeline <id> "Label" states [s1, s2, ...]', type: 'Timing Lifeline', description: 'Declares a horizontal state band with ordered discrete states (lowest state at bottom, highest at top).' },
          { name: 'at <time> <id> is <state> : <note>', type: 'State Change', description: 'Adds a stepped waveform transition at a timestamp, keeping the previous state until the next timestamp.' },
          { name: 'constraint <id> <t1>..<t2> : <label>', type: 'Duration Constraint', description: 'Draws a horizontal duration bracket across [t1, t2] inside the target lifeline band.' },
          { name: '<from>@<t1> -> <to>@<t2> : <label>', type: 'Event Message', description: 'Connects two lifeline states across timestamps with a labeled directional arrow.' },
        ],
      },
    ],
  },
  {
    id: 'flow-communication-api',
    title: 'UML Communication Diagrams',
    category: 'API Reference',
    parentTitle: 'Flow API',
    summary:
      'Collaborating object and actor instances connected by numbered sequence call and return message links (1:, 1.1:) across DOM canvas, SVG export, and Flow DSL.',
    keywords: [
      'communication',
      'communicationDiagram',
      'collaboration',
      'call',
      'return',
      'numbered',
      'uml_comm_object',
    ],
    sections: [
      {
        id: 'flow-communication-overview',
        heading: 'Collaboration Objects & Numbered Message Links',
        paragraphs: [
          'Author UML 2.5 Communication diagrams via communication DSL scripts (@pallattu/flow/dsl) or Flow configs with underlined object cards and numbered call/return message edges.',
        ],
        codeTabs: [
          {
            label: 'Communication DSL & API',
            language: 'ts',
            content: `import { Flow } from '@pallattu/flow';
import { parseFlowDsl } from '@pallattu/flow/dsl';

const parsed = parseFlowDsl(\`
  communication LR
  title Checkout Collaboration
  actor(cust, "customer : Actor")
  object(ctrl, "checkout : Controller")
  object(inv, "inventory : InventorySvc")
  cust -> ctrl : 1: submitOrder(cartId)
  ctrl -> inv : 1.1: reserveStock(items)
  inv -.-> ctrl : 1.2: reservationId
  ctrl -.-> cust : 2: confirmation
\`);

const flow = new Flow(document.getElementById('flow')!, {
  nodes: parsed.config.nodes,
  edges: parsed.config.edges,
  direction: parsed.config.direction,
});`,
          },
        ],
        apiRows: [
          { name: 'object / actor / component / participant', type: 'Collaboration Nodes', description: 'Declares collaborating instances participating in numbered message exchanges.' },
          { name: 'src -> dst : 1: label  |  src -.-> dst : 1.1: reply', type: 'Numbered Links', description: 'Renders synchronous call (solid open arrow) and return (dashed open arrow) edges.' },
        ],
      },
    ],
  },
  {
    id: 'flow-interaction-api',
    title: 'UML Interaction Overview Diagrams',
    category: 'API Reference',
    parentTitle: 'Flow API',
    summary:
      'Activity control flow (initial, final, decision, fork/join) combined with notched sd/ref interaction frames (shape: "interactionFrame", interactionLines) in Flow DSL or JSON.',
    keywords: [
      'interaction',
      'interactionOverview',
      'interactionDiagram',
      'interactionFrame',
      'interactionLines',
      'sd',
      'ref',
      'resolveInteractionFrameLayout',
    ],
    sections: [
      {
        id: 'flow-interaction-overview',
        heading: 'Control Flow Nodes & Inline sd / ref Frames',
        paragraphs: [
          'Combine UML Activity control glyphs (initial, decision, fork/join, final) with notched pentagon-tag sd and ref frames (shape: "interactionFrame", interactionLines) in a single graph.',
        ],
        codeTabs: [
          {
            label: 'Interaction Overview DSL & API',
            language: 'ts',
            content: `import { Flow } from '@pallattu/flow';
import { parseFlowDsl } from '@pallattu/flow/dsl';

const parsed = parseFlowDsl(\`
  interaction TB
  initial(start, "Start")
  sd pay_flow "Capture Payment" {
    Checkout -> PaymentSvc: charge(orderId)
    PaymentSvc --> Checkout: receiptId
  }
  ref(audit_ref, "Log Audit", "AuditSvc -> Ledger: append")
  final(done, "Done")
  start -> pay_flow
  pay_flow -> audit_ref
  audit_ref -> done
\`);

const flow = new Flow(document.getElementById('flow')!, {
  nodes: parsed.config.nodes,
  edges: parsed.config.edges,
  direction: parsed.config.direction,
});`,
          },
        ],
        apiRows: [
          { name: 'sd <id> "Title" { ... } & ref(id, "Title", "Lines")', type: 'Interaction Frames', description: 'Creates FlowNode with shape: "interactionFrame", pentagon header tag ("sd" or "ref"), and interactionLines.' },
          { name: 'initial / final / decision / merge / fork / join', type: 'Control Flow', description: 'Connects inline interaction frames through guarded control branches and concurrency bars.' },
        ],
      },
    ],
  },
  {
    id: 'flow-composite-api',
    title: 'UML Composite Structure Diagrams',
    category: 'API Reference',
    parentTitle: 'Flow API',
    summary:
      'Structured classifier containers (FlowGroup.variant: "composite"), internal part instances with square boundary ports, collaborations, and assembly/delegation connectors.',
    keywords: [
      'composite',
      'compositeStructure',
      'compositeDiagram',
      'classifier',
      'part',
      'assembly',
      'delegate',
      'collaboration',
      'variant',
    ],
    sections: [
      {
        id: 'flow-composite-overview',
        heading: 'Structured Classifiers, Parts, Boundary Ports & Assembly Links',
        paragraphs: [
          'Author UML 2.5 Composite Structure diagrams via composite DSL scripts (@pallattu/flow/dsl) or Flow structured groups (variant: "composite") with internal parts and boundary ports across DOM canvas and standalone SVG export.',
        ],
        codeTabs: [
          {
            label: 'Composite Structure DSL & API',
            language: 'ts',
            content: `import { Flow } from '@pallattu/flow';
import { parseFlowDsl } from '@pallattu/flow/dsl';

const parsed = parseFlowDsl(\`
  composite LR
  classifier(proc, "OrderProcessor") {
    port(http_in, "api : HttpPort")
    part(val, "validator : OrderValidator") {
      port(p_in, "ValidateIn", in, left)
      port(p_out, "ValidOrder", out, right)
    }
    part(pricer, "pricing : PricingEngine") {
      port(p_req, "QuoteReq", in, left)
    }
  }
  delegate(http_in, val.p_in, "POST /orders")
  assembly(val.p_out, pricer.p_req, "IPricing")
\`);

const flow = new Flow(document.getElementById('flow')!, {
  nodes: parsed.config.nodes,
  edges: parsed.config.edges,
  groups: parsed.config.groups,
  direction: parsed.config.direction,
});`,
          },
        ],
        apiRows: [
          { name: 'classifier(id, "Label") { ... }', type: 'Structured Container', description: 'Creates a solid composite classifier FlowGroup (variant: "composite") with header divider bar.' },
          { name: 'part(id, "name : Type") { port(...) }', type: 'Internal Part', description: 'Creates a structured part node with square UML boundary ports (data-uml-composite).' },
          { name: 'assembly / delegate / connect', type: 'Connectors', description: 'Emits socket-to-lollipop assembly links, dashed delegation edges, and plain structural connectors.' },
        ],
      },
    ],
  },
  {
    id: 'flow-profile-api',
    title: 'UML Profile Diagrams',
    category: 'API Reference',
    parentTitle: 'Flow API',
    summary:
      'Metamodel extension diagrams combining <<metaclass>>, <<stereotype>> tagged-value attributes, <<enumeration>>, and solid filled-triangle extension arrows (markerEnd: "filledTriangle"), completing all 14 UML 2.5 diagram types.',
    keywords: [
      'profile',
      'profileDiagram',
      'metaclass',
      'stereotype',
      'filledTriangle',
      'extends',
      'enumeration',
      'tagged value',
    ],
    sections: [
      {
        id: 'flow-profile-overview',
        heading: 'Metaclasses, Stereotypes, Tagged Values & Extension Arrows',
        paragraphs: [
          'Author UML 2.5 Profile diagrams via profile DSL scripts (@pallattu/flow/dsl) or Flow class cards (stereotype: "metaclass" | "stereotype") and solid filled-triangle extension edges (markerEnd: "filledTriangle").',
        ],
        codeTabs: [
          {
            label: 'UML Profile DSL & API',
            language: 'ts',
            content: `import { Flow } from '@pallattu/flow';
import { parseFlowDsl } from '@pallattu/flow/dsl';

const parsed = parseFlowDsl(\`
  profile TB
  profile(orm_prof, "persistenceProfile") {
    metaclass(mc_class, "Class")
    stereotype(st_entity, "Entity") {
      + tableName: String
      + audited: Boolean
    }
  }
  st_entity --|> mc_class : <<extend>>
\`);

const flow = new Flow(document.getElementById('flow')!, {
  nodes: parsed.config.nodes,
  edges: parsed.config.edges,
  groups: parsed.config.groups,
  direction: parsed.config.direction,
});`,
          },
        ],
        apiRows: [
          { name: 'metaclass(id, "Class") & stereotype(id, "Name") { ... }', type: 'Profile Elements', description: 'Declares UML metaclasses, stereotypes with tagged-value attributes, and enumerations.' },
          { name: 'st --|> mc  |  extends(st, mc)', type: 'Extension Edge', description: 'Creates a solid extension edge ending with a filled triangle marker (markerEnd: "filledTriangle").' },
        ],
      },
    ],
  },
  {
    id: 'flow-markdown-api',
    title: 'Markdown Embedding (@pallattu/flow/markdown)',
    category: 'API Reference',
    parentTitle: 'Flow API',
    summary:
      'Zero-dependency fenced code block renderer (pallattu-flow, pflow, pallattu-flow-json) supporting all 19 DSL diagram syntaxes and JSON configs via headless SVG/HTML generation, browser DOM hydration, remark AST transforms, and markdown-it fence rules.',
    keywords: [
      'markdown',
      'pallattu-flow',
      'pflow',
      'pallattu-flow-json',
      'renderFlowBlockToSvg',
      'renderFlowBlockToHtml',
      'renderFlowBlocks',
      'parseFlowBlock',
      'parseFlowFenceMeta',
      'remarkFlow',
      'markdownItFlow',
    ],
    sections: [
      {
        id: 'flow-markdown-fences',
        heading: 'Fenced Code Blocks, Auto-Detection & Fence Metadata',
        paragraphs: [
          'Author diagrams directly inside standard Markdown fenced code blocks using pallattu-flow, pflow, or pallattu-flow-json. The parser automatically detects JSON (content starting with { or pallattu-flow-json) versus any of the 19 Flow DSL diagram types, and runs auto-layout automatically when JSON nodes are unpositioned.',
          'Optional fence metadata tokens override per-block rendering: theme=light|dark, direction=LR|RL|TB|BT, height=<px>, title="...", format=dsl|json, and mode=svg|interactive|web-component.',
        ],
        codeTabs: [
          {
            label: 'Markdown Authoring',
            language: 'markdown',
            content: `\`\`\`pallattu-flow theme=light direction=LR
flow LR
ingest([CSV Ingest]) --> validate{Schema OK?}
validate -->|yes| store[(Warehouse)]
\`\`\`

\`\`\`pallattu-flow-json
{
  "schemaVersion": 1,
  "direction": "LR",
  "nodes": [
    { "id": "api", "label": "API", "x": 0, "y": 0 },
    { "id": "db", "label": "Postgres", "x": 0, "y": 0 }
  ],
  "edges": [{ "id": "e1", "sourceNodeId": "api", "targetNodeId": "db" }]
}
\`\`\``,
          },
        ],
        apiRows: [
          { name: 'DEFAULT_FLOW_FENCE_LANGUAGES', type: "readonly ['pallattu-flow', 'pflow', 'pallattu-flow-json']", description: 'Default fenced code block language tags recognized by plugins and DOM selectors.' },
          { name: 'isFlowFenceLanguage(info, languages?)', type: 'Helper', description: 'Checks whether a Markdown fence info string matches a supported flow block language.' },
          { name: 'parseFlowFenceMeta(langOrInfo, meta?)', type: 'Helper', description: 'Extracts theme, direction, format, mode, height (clamped 160..2400), and title tokens.' },
          { name: 'parseFlowBlock(source, options?)', type: 'Headless Parser', description: 'Auto-detects DSL vs JSON, validates schema, and runs autoLayoutFlowGraph when unpositioned JSON nodes are supplied.' },
        ],
      },
      {
        id: 'flow-markdown-renderers',
        heading: 'Headless SVG/HTML, Browser Hydration & Parser Plugins',
        paragraphs: [
          'Use renderFlowBlockToSvg() and renderFlowBlockToHtml() in Node, Bun, edge workers, or browsers without launching a headless browser. Call renderFlowBlocks() on the client to upgrade rendered <pre><code> blocks into static SVGs or interactive Flow canvases, or wire remarkFlow() and markdownItFlow() directly into build-time docs pipelines.',
        ],
        codeTabs: [
          {
            label: 'Headless & Browser',
            language: 'ts',
            content: `import {
  renderFlowBlockToSvg,
  renderFlowBlocks,
} from '@pallattu/flow/markdown';

// 1. Headless SVG in Node or Edge runtimes
const svg = renderFlowBlockToSvg('sequence\\nactor user\\nservice api\\nuser ->> api: Query', {
  theme: 'light',
});

// 2. Client-side DOM hydration (static SVG or interactive Flow canvas)
const result = renderFlowBlocks(document.querySelector('#article'), {
  mode: 'interactive',
  theme: 'auto',
  height: 360,
});
// Later on teardown: result.destroy();`,
          },
          {
            label: 'Remark & markdown-it',
            language: 'ts',
            content: `import {
  remarkFlow,
  markdownItFlow,
} from '@pallattu/flow/markdown';

// unified / remark pipeline (Astro, Docusaurus, MDX)
// processor.use(remarkFlow, { theme: 'light' });

// markdown-it pipeline (VitePress, Eleventy, VS Code Markdown preview)
// md.use(markdownItFlow, { mode: 'svg', theme: 'light' });`,
          },
        ],
        apiRows: [
          { name: 'renderFlowBlockToSvg(source, options?)', type: 'Headless SVG', description: 'Compiles DSL or JSON directly into standalone SVG markup across all diagram types.' },
          { name: 'renderFlowBlockToHtml(source, options?)', type: 'Headless HTML', description: 'Emits <figure class="pf-md-diagram"> SVG markup or <pallattu-flow> Web Component HTML with XSS-safe escaping and fallback error alerts.' },
          { name: 'renderFlowBlocks(root?, options?)', type: 'Browser Hydrator', description: 'SSR-safe DOM scanner replacing code blocks with static SVGs or interactive Flow canvases and returning a destroy() handle.' },
          { name: 'remarkFlow(options?)', type: 'Remark Plugin', description: 'Zero-dependency MDAST transformer converting matching code nodes into inline HTML nodes.' },
          { name: 'markdownItFlow(md, options?)', type: 'markdown-it Plugin', description: 'Wraps md.renderer.rules.fence to render flow blocks while delegating all other code fences.' },
        ],
      },
      {
        id: 'flow-markdown-vscode',
        heading: 'VS Code Markdown Preview Extension (extensions/vscode-flow)',
        paragraphs: [
          'For live preview while authoring Markdown locally in VS Code, the zero-dependency extension in extensions/vscode-flow/ registers markdown.markdownItPlugins and markdown.previewStyles plus a TextMate injection grammar for pallattu-flow and pflow blocks.',
          'When flow.theme is set to "auto" (the default), the extension emits both light and dark SVGs toggled via VS Code theme CSS classes (body.vscode-dark and body.vscode-high-contrast) with zero webview scripts, and automatically refreshes previews when settings change.',
        ],
        apiRows: [
          { name: 'flow.theme', type: "'auto' | 'light' | 'dark'", description: 'Default theme mode (auto adapts to VS Code light, dark, and high-contrast themes via CSS).' },
          { name: 'flow.languages', type: 'string[]', description: 'Fenced language identifiers rendered in preview (default ["pallattu-flow", "pflow", "pallattu-flow-json"]).' },
          { name: 'flow.padding', type: 'number (16..128)', description: 'Outer SVG padding in pixels around rendered diagrams (default 32).' },
        ],
      },
      {
        id: 'flow-markdown-obsidian',
        heading: 'Obsidian Code-Block Plugin (extensions/obsidian-flow)',
        paragraphs: [
          'For note-taking inside Obsidian vaults, extensions/obsidian-flow/ provides a zero-dependency plugin registering markdown code-block processors via registerMarkdownCodeBlockProcessor for pallattu-flow, pflow, and pallattu-flow-json blocks.',
          'Supports static SVG mode (fast, printable) and interactive Flow canvas mode with automatic ctx.addChild cleanup on note unload, plus automatic light/dark theme detection from body.theme-dark.',
        ],
        apiRows: [
          { name: 'mode', type: "'svg' | 'interactive'", description: 'Render static SVG markup or an interactive pan/zoom/minimap Flow canvas.' },
          { name: 'theme', type: "'auto' | 'light' | 'dark'", description: 'Auto-detects Obsidian theme-dark vs light or pins a specific SVG/canvas palette.' },
          { name: 'height / padding / languages', type: 'number / number / string[]', description: 'Interactive canvas height (180..1600 px), SVG padding (16..128 px), and registered fence languages.' },
        ],
      },
      {
        id: 'flow-markdown-svg-service',
        heading: 'Self-Hostable Stateless SVG Service & Gateway Adapter (extensions/svg-service)',
        paragraphs: [
          'When rendering Markdown in hosted Git wikis, email notifications, or external static viewers without committing SVG files into source control, deploy extensions/svg-service/ as a zero-dependency Node server or Docker container.',
          'Supports compressed base64url GET routes (/svg/:encoded, /pallattu-flow/svg/:encoded) with immutable caching and ETag 304 validation, plus POST /svg (text/plain or JSON) and POST /pallattu-flow/svg (accepting { diagram_source, diagram_options } gateway envelopes) returning sandboxed image/svg+xml.',
        ],
        apiRows: [
          { name: 'GET /svg/:encoded & /pallattu-flow/svg/:encoded', type: 'ETag + Cache-Control', description: 'Decodes deflate/zlib base64url diagram payloads up to maxSourceBytes and returns immutable cached SVG.' },
          { name: 'POST /svg & /pallattu-flow/svg', type: 'text/plain | application/json', description: 'Renders raw DSL/JSON or open diagram gateway { diagram_source, diagram_options } JSON payloads.' },
          { name: 'GET /healthz', type: 'JSON Liveness', description: 'Returns { status: "ok", service, version } for container and orchestrator health checks.' },
        ],
      },
      {
        id: 'flow-markdown-browser-ext',
        heading: 'Repository-Clean Browser Extension (extensions/browser-flow)',
        paragraphs: [
          'For developers browsing fenced pallattu-flow, pflow, or pallattu-flow-json blocks on hosted Git platforms without modifying repositories, extensions/browser-flow/ ships a zero-permission Manifest V3 content script.',
          'Renders SVG diagrams locally in the browser beside hidden original <pre> blocks, includes an accessible Diagram / Source view toggle, tracks dynamic SPA navigation via MutationObserver, and follows light/dark host themes.',
        ],
        apiRows: [
          { name: 'renderHostMarkdownFlows(root, options?)', type: 'BrowserFlowRenderResult', description: 'Non-destructively inserts SVG diagrams with Diagram/Source toggles and destroy()/setTheme() lifecycle methods.' },
          { name: 'observeHostMarkdownFlows(doc, options?)', type: '{ refresh(), disconnect() }', description: 'Watches SPA DOM updates and host color-mode changes for continuous zero-network rendering.' },
        ],
      },
      {
        id: 'flow-markdown-security',
        heading: 'XSS Escaping & Host Boundaries',
        paragraphs: [
          'All HTML attributes, titles, error diagnostics, and raw source fallback blocks are HTML-escaped. When emitting <pallattu-flow><script type="application/json">...</script></pallattu-flow> in web-component mode, closing </ sequences are escaped as <\\/ to prevent script-tag breakout. Host applications remain responsible for Markdown sanitization policies and repository hosting pipelines.',
        ],
      },
    ],
  },
  {
    id: 'flow-ui-wc-api',
    title: 'Interactive Canvas & <pallattu-flow> Element',
    category: 'API Reference',
    parentTitle: 'Flow API',
    summary:
      'Complete FlowOptions, controller methods, FlowState, keyboard editing, minimap and fullscreen controls, WCAG 2.2 AA contrast tokens, RTL mirroring, SVG/PNG export, and SSR-safe <pallattu-flow> Web Component lifecycle.',
    keywords: [
      'Flow',
      'FlowOptions',
      'FlowState',
      'pallattu-flow',
      'showMinimap',
      'toggleMinimap',
      'setMinimapVisible',
      'showGrid',
      'showToolbar',
      'showFullscreen',
      'editable',
      'snapToGrid',
      'gridSize',
      'minZoom',
      'maxZoom',
      'fitView',
      'autoLayout',
      'exportSvg',
      'pf-change',
      'pf-connect',
      'rtl',
      'wcag',
    ],
    sections: [
      {
        id: 'flow-canvas-options',
        heading: 'FlowOptions & Event Callbacks',
        paragraphs: [
          'Every configuration option and lifecycle callback accepted by new Flow(container, options) and flow.update(nextOptions).',
        ],
        apiRows: [
          { name: 'nodes / edges / groups', type: 'FlowNode[] / FlowEdge[] / FlowGroup[]', description: 'Graph data arrays rendered cleanly in both DOM card mode and standalone SVG export.' },
          { name: 'sequence / gitGraph / timeline / journey / layoutMode', type: 'FlowSequenceDiagram / FlowGitGraph / FlowTimelineDiagram / FlowJourneyDiagram / FlowLayoutMode', description: 'Optional sequence diagram, git branch graph, timeline roadmap, user journey map, or layoutMode ("hierarchical" | "swimlane").' },
          { name: 'direction / defaultRouting', type: "'LR' | 'RL' | 'TB' | 'BT' / 'bezier' | 'orthogonal' | 'straight'", description: 'Default layout orientation and edge curve geometry.' },
          { name: 'theme / dir', type: "'light' | 'dark' / 'ltr' | 'rtl'", description: 'Palette theme (aligned with --pd-* CSS custom properties) and right-to-left canvas mirroring.' },
          { name: 'editable / snapToGrid / gridSize', type: 'boolean / boolean / number', description: 'Enables interactive node drag/connect/delete (default true), grid snapping (default true), and grid step in px (default 16).' },
          { name: 'showGrid / showMinimap / showToolbar / showFullscreen', type: 'boolean (all default true)', description: 'Controls dot grid visibility, bottom-right interactive pan minimap + toolbar toggle button, top toolbar, and fullscreen icon button.' },
          { name: 'minZoom / maxZoom / viewport', type: 'number / number / Partial<FlowViewport>', description: 'Clamps zoom factor (defaults 0.25 to 2.5) and sets initial pan/zoom coordinates ({ x, y, zoom }).' },
          { name: 'messages', type: 'Partial<FlowMessages>', description: 'Overrides toolbar labels, aria-labels, and screen-reader announcements for localization.' },
          { name: 'onChange / onSelect / onConnect / onViewportChange / onFullscreenChange / onError', type: 'Callbacks', description: 'Notifies host code of graph edits, selection changes, new links, pan/zoom changes, fullscreen transitions, and validation/export errors.' },
        ],
      },
      {
        id: 'flow-controller-methods',
        heading: 'Flow Controller Methods & State',
        paragraphs: [
          'Imperative methods exposed on Flow for dynamic updates, viewport navigation, selection, minimap/fullscreen controls, history, and export.',
        ],
        apiRows: [
          { name: 'update(nextOptions) / getState()', type: 'Methods', description: 'Updates presentation options without disturbing edits when nodes/edges/groups refs stay unchanged, replaces graph state when array refs or specialized payloads change, or returns a cloned FlowState snapshot.' },
          { name: '@pallattu/flow vs /core vs /editor', type: 'Entry Points', description: 'Root preloads all renderers; /core + /<family> subpaths isolate per-diagram code with zero global leakage; /editor pre-wires DEFAULT_FLOW_DSL_ADAPTER (root FlowEditor requires explicit dslAdapter).' },
          { name: 'setViewport(next) / zoomBy(factor, focal?) / zoomIn() / zoomOut() / fitView(padding?)', type: 'Viewport Methods', description: 'Updates pan/zoom programmatically or fits all nodes and sequence bounds into the viewport.' },
          { name: 'autoLayout(options?) / undo() / redo()', type: 'Editing Methods', description: 'Runs hierarchical/swimlane layout on the current graph (when not in sequence mode) or steps through edit history.' },
          { name: 'selectNodes(ids) / selectEdges(ids) / clearSelection()', type: 'Selection Methods', description: 'Programmatically selects specific nodes/edges or clears selection.' },
          { name: 'isMinimapVisible() / setMinimapVisible(v) / toggleMinimap()', type: 'Minimap Methods', description: 'Inspects or toggles visibility of the bottom-right pan/overview minimap and announces state changes.' },
          { name: 'isFullscreen() / setFullscreen(v) / toggleFullscreen()', type: 'Fullscreen Methods', description: 'Inspects or toggles fixed-viewport fullscreen mode with automatic fitView() reflow and Escape exit.' },
          { name: 'exportSvg() / downloadSvg(filename?) / exportPngDataUrl(width?, height?) / destroy()', type: 'Export & Lifecycle', description: 'Generates standalone SVG markup, triggers a browser SVG file download (also wired to the toolbar Export SVG button), exports PNG data URLs, or tears down DOM listeners and ResizeObserver cleanly.' },
        ],
      },
      {
        id: 'ui-controls',
        heading: 'Web Component Attributes, Keyboard Shortcuts & Reconnect Behavior',
        paragraphs: [
          'Every node card and toolbar action supports full keyboard operation: Tab to move between nodes, Arrow keys (or Shift+Arrow) to nudge unlocked nodes, Delete/Backspace to remove selection, Ctrl/Cmd+Z / Ctrl/Cmd+Y for undo/redo, +/-/0 for zoom/fitView, and Escape to clear selection or exit fullscreen. Temporary DOM detachment snapshots edits and restores them on reconnection.',
        ],
        apiRows: [
          { name: 'theme / dir / direction / options', type: 'HTML Attributes', description: 'Reflect palette theme, text direction, layout direction, and serialized JSON FlowOptions onto <pallattu-flow>.' },
          { name: 'editable / snap-to-grid / show-grid / show-minimap / show-toolbar / show-fullscreen', type: 'Boolean HTML Attributes', description: 'Declarative boolean attributes matching FlowOptions ("true" / "false" or empty attribute).' },
          { name: 'pf-change / pf-select / pf-connect / pf-viewport / pf-error', type: 'CustomEvents', description: 'Bubbling composed events emitted by <pallattu-flow> on edits, selection, new links, pan/zoom changes, and errors.' },
        ],
      },
    ],
  },
  {
    id: 'flow-mcp-api',
    title: 'Flow MCP and ChatGPT',
    category: 'API Reference',
    summary: 'Run the optional diagram server and edit diagrams in a chat.',
    keywords: ['Flow', 'MCP', 'ChatGPT', 'plugin', 'pflow', 'server', 'stdio'],
    sections: [
      {
        id: 'flow-mcp-start',
        heading: 'Run the integration from a checkout',
        paragraphs: [
          'Use Node.js 22 or newer. The server installs its dependencies separately. The widget bundles Flow and does not fetch remote scripts.',
        ],
        code: {
          label: 'From the repository root',
          language: 'bash',
          content: 'npm ci\nnpm ci --prefix extensions/mcp-flow\nnpm run build:flow-plugin\nnpm run start:flow-plugin',
        },
      },
      {
        id: 'flow-mcp-edit',
        heading: 'Edit a diagram',
        paragraphs: [
          'Connect a compatible client to http://127.0.0.1:8787/flow locally. For ChatGPT, use /flow on the deployed Worker or a supported HTTPS tunnel. Ask for a client, API and database. Edit the source, then select Use edits in chat to share your changes.',
          'The server processes the source supplied with each request. Keep the current source for follow-up edits. Download Flow JSON to preserve positions. Use only endpoints you trust with your diagram data.',
        ],
        apiRows: [
          { name: 'create_diagram', type: 'source', description: 'Generate an editable diagram from DSL or JSON.' },
          { name: 'render_diagram', type: 'source', description: 'Open existing source.' },
          { name: 'update_diagram', type: 'source, before, after', description: 'Replace one unambiguous fragment.' },
          { name: 'validate_diagram', type: 'source', description: 'Check syntax and graph constraints.' },
          { name: 'convert_diagram', type: 'source, format', description: 'Convert to json or dsl.' },
          { name: 'export_diagram', type: 'source, format', description: 'Return svg or json content.' },
        ],
      },
    ],
  },
  {
    id: 'flow-modular-api',
    title: 'Modular Flow Subpaths & Registry',
    category: 'API Reference',
    parentTitle: 'Flow API',
    summary:
      'Tree-shakeable subpath entry points (@pallattu/flow/core plus sequence, gitgraph, timeline, journey, packet, quadrant, and timing) paired with FlowCore and a runtime renderer registry.',
    keywords: [
      'core',
      'subpath',
      'modular',
      'FlowCore',
      'createFlow',
      'registerFlowRenderers',
      'sequence',
      'gitgraph',
      'timeline',
      'journey',
      'packet',
      'quadrant',
      'timing',
    ],
    sections: [
      {
        id: 'flow-subpath-imports',
        heading: 'Core Engine vs Per-Family Subpath Entry Points',
        paragraphs: [
          'Standard node/edge flowcharts, state machines, ER schemas, UML class/use-case/activity/component/object/package/communication/interaction/composite/profile diagrams, C4, Deploy, and BPMN all run on @pallattu/flow/core (188.06 kB raw / 42.95 kB gzip ESM closure vs 280.39 kB raw / 71.28 kB gzip full bundle).',
          'Apps that only need one specialized layout engine can import @pallattu/flow/<diagram> directly or register selected renderers into FlowCore.',
        ],
        codeTabs: [
          {
            label: 'Minimal Core + Subpath',
            language: 'ts',
            content: `import { createFlow, buildFlowSvgMarkup, registerFlowRenderers } from '@pallattu/flow/core';
import { createSequenceFlow, sequenceFlowRenderer } from '@pallattu/flow/sequence';

// Option A: Dedicated subpath factory (bundles core + sequence only)
const seq = createSequenceFlow(document.getElementById('seq-host')!, {
  sequence: {
    participants: [
      { id: 'client', label: 'Client' },
      { id: 'api', label: 'API' },
    ],
    messages: [{ id: 'm1', from: 'client', to: 'api', label: 'GET /health' }],
  },
});

// Option B: Register selected special renderers globally for FlowCore / core buildFlowSvgMarkup
registerFlowRenderers([sequenceFlowRenderer]);
const coreFlow = createFlow(document.getElementById('core-host')!, {
  direction: 'LR',
  nodes: [{ id: 'a', label: 'Start', x: 40, y: 60 }, { id: 'b', label: 'Done', x: 240, y: 60 }],
  edges: [{ id: 'e1', sourceNodeId: 'a', targetNodeId: 'b' }],
});
void buildFlowSvgMarkup({ nodes: coreFlow.getState().nodes, edges: coreFlow.getState().edges });`,
          },
        ],
        apiRows: [
          { name: '@pallattu/flow/core', type: '42.95 kB gzip ESM closure', description: 'Exports FlowCore, createFlow, buildFlowSvgMarkup, exportFlowPngDataUrl, shapes, layout, routing, and validation with zero specialized diagram renderers.' },
          { name: '@pallattu/flow/sequence', type: '45.84 kB gzip ESM closure', description: 'Exports createSequenceFlow, sequenceFlowRenderer, layoutSequenceDiagram, and buildSequenceSvgMarkup.' },
          { name: '@pallattu/flow/gitgraph, timeline, journey, packet, quadrant, timing', type: 'Per-family subpaths', description: 'Each exports a dedicated create<Diagram>Flow() factory, *FlowRenderer entry, layout helper, and SVG markup builder.' },
          { name: 'registerFlowRenderers / unregisterFlowRenderers / isFlowDiagramRegistered', type: 'Registry API', description: 'Registers or removes specialized diagram renderers globally via Symbol.for("@pallattu/flow/registry/v1").' },
        ],
      },
    ],
  },
  {
    id: 'flow-editor-api',
    title: 'Visual Flow Editor (@pallattu/flow/editor)',
    category: 'API Reference',
    summary:
      'Standalone visual diagram editor with an optional drag/click/keyboard shape & icon palette, live node & relationship inspector, bidirectional text DSL sync with parse error recovery, undo/redo, and SVG export.',
    highlights: ['Zero Deck / Studio CSS', 'Shape & Icon Palette', 'Live Property Inspector', 'Bidirectional DSL Sync'],
    keywords: [
      'editor',
      'FlowEditor',
      'createFlowEditor',
      'pallattu-flow-editor',
      'palette',
      'inspector',
      'cardinality',
      'stereotype',
      'dsl',
      'bidirectional',
    ],
    sections: [
      {
        id: 'flow-editor-quickstart',
        heading: 'Embed the Standalone Visual Editor',
        paragraphs: [
          'Import FlowEditor or <pallattu-flow-editor> from @pallattu/flow/editor. All .pfe-* layout and light/dark theme styles are injected automatically with --pd-* fallback tokens and require zero Deck or Studio CSS.',
          'Palette items support click insertion, pointer drag-and-drop onto the canvas, and Enter/Space keyboard insertion (moving DOM focus directly to the newly inserted node).',
        ],
        code: {
          label: 'TypeScript',
          language: 'ts',
          content: `import {
  FlowEditor,
  DEFAULT_FLOW_PALETTE_ITEMS,
  FLOW_CARDINALITY_PRESETS,
} from '@pallattu/flow/editor';

const editor = new FlowEditor(document.getElementById('editor-host')!, {
  theme: 'light',
  direction: 'LR',
  initialDsl: \`flow LR
api(API Gateway)::gateway --> db[(Orders DB)]::db\`,
  showPalette: true,
  showInspector: true,
  showDsl: true,
  onDslError: (err) => {
    if (err) console.warn(\`DSL Line \${err.line}:\${err.column}: \${err.message}\`);
  },
});

// Programmatic undo / redo / SVG export:
editor.undo();
editor.redo();
const svgMarkup = editor.exportSvg();`,
        },
      },
      {
        id: 'flow-editor-sync-contract',
        heading: 'Bidirectional DSL Synchronization & Supported Edits',
        paragraphs: [
          'Canvas edits (adding/moving/deleting nodes, connecting ports, updating labels, shapes, stereotypes, or ER/UML relationship cardinality) serialize immediately to the DSL pane. Text DSL edits debounce (default 160 ms, or immediate on Apply / Ctrl+Enter), parse via parseFlowDsl(), and apply onto the canvas while keeping a single undoable history entry.',
          'Supported round-tripped DSL edits: node IDs, labels, subtitles, core shapes, entity fields, class members/stereotypes, groups/lanes, and edge operators/labels/cardinality. Visual-only fields omitted by text syntax (manual x/y coordinates, accent colors, icons, ports, and edge routing) are preserved automatically across valid text edits via mergeParsedDslWithVisualState(). When invalid DSL syntax is entered, a role="alert" error banner reports the line and column while the canvas retains the last valid diagram.',
        ],
        apiRows: [
          {
            name: 'FlowEditor / createFlowEditor',
            signature: 'new FlowEditor(container, options?, config?)',
            description: 'Mounts the complete standalone visual editor with toolbar, palette, canvas, inspector, and bidirectional DSL pane.',
          },
          {
            name: '<pallattu-flow-editor> / registerFlowEditorElement',
            signature: '@pallattu/flow/editor',
            description: 'SSR-safe Custom Element supporting theme, dir, direction, editable, show-palette, show-inspector, and show-dsl attributes plus reconnection state preservation.',
          },
          {
            name: 'updateNode / updateEdge / updateSequence / setEdgeWaypoints',
            signature: 'FlowEditor methods',
            description: 'Programmatic graph, structured entity/class/sequence, and waypoint mutation APIs recorded on the editor undo/redo stack.',
          },
          {
            name: 'applyDslText / resetDslToLastValid / getDslState',
            signature: 'FlowEditor methods',
            description: 'Applies DSL text to the canvas with parse error reporting, restores the last valid diagram text, or inspects current sync/error state.',
          },
          {
            name: 'undo / redo / exportSvg / downloadSvg / exportPngDataUrl',
            signature: 'FlowEditor methods',
            description: 'Connects the underlying FlowHistoryStack and SVG/PNG exporters directly to the editor toolbar and keyboard shortcuts.',
          },
        ],
      },
    ],
  },
];
