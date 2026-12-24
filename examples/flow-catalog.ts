export interface FlowExampleSpec {
  mountId: string;
  sidebarLabel: string;
  title: string;
  subtitle: string;
  docId: string;
  docLabel: string;
  badge?: string;
  keywords: string;
}

export const FLOW_EXAMPLES: FlowExampleSpec[] = [
  {
    mountId: 'standalone-flow-canvas',
    sidebarLabel: 'Visual Pipeline Canvas',
    title: 'Visual Pipeline & Node Canvas (PallattuFlow)',
    subtitle:
      'Drag nodes with alignment guides, create connections between compatible typed ports, marquee multi-select with Shift+drag, navigate via minimap, undo/redo, or export SVG.',
    docId: 'flow-api',
    docLabel: 'Flow API →',
    badge: 'PallattuFlow',
    keywords: 'flow graph dag canvas node ports minimap undo redo autoLayoutFlowGraph routeAllFlowEdges',
  },
  {
    mountId: 'standalone-flow-editor',
    sidebarLabel: 'Visual Flow Editor',
    title: 'Visual Flow Editor Studio (@pallattu/flow/editor)',
    subtitle:
      'Embeddable zero-dependency visual editor with draggable and keyboard-accessible shape/icon palette, live property inspector (labels, shapes, icons, colors, stereotypes, cardinality), bidirectional DSL sync with parse error recovery, undo/redo, and SVG export.',
    docId: 'flow-editor-api',
    docLabel: 'Editor API →',
    badge: '@pallattu/flow/editor',
    keywords: 'flow editor FlowEditor pallattu-flow-editor palette inspector cardinality dsl bidirectional',
  },
  {
    mountId: 'standalone-flow-er-editor',
    sidebarLabel: 'ER Schema Visual Editor',
    title: 'ER Schema Visual Editor (@pallattu/flow/editor)',
    subtitle:
      'Edit entity fields, types, primary/foreign/unique keys, and nullable flags visually in the inspector without writing DSL, with live DSL sync, undo/redo, and SVG export.',
    docId: 'flow-editor-api',
    docLabel: 'Editor API →',
    badge: '@pallattu/flow/editor',
    keywords: 'er entity relationship schema database visual editor pk fk uk nullable',
  },
  {
    mountId: 'standalone-flow-class-editor',
    sidebarLabel: 'UML Class Visual Editor',
    title: 'UML Class Visual Editor (@pallattu/flow/editor)',
    subtitle:
      'Add, edit, reorder, and validate UML class attributes and methods (visibility, types, parameters, static flags) directly in the inspector with full DSL and undo sync.',
    docId: 'flow-editor-api',
    docLabel: 'Editor API →',
    badge: '@pallattu/flow/editor',
    keywords: 'uml class visual editor attributes methods visibility static',
  },
  {
    mountId: 'standalone-flow-sequence-editor',
    sidebarLabel: 'Sequence Visual Editor',
    title: 'Sequence Visual Editor (@pallattu/flow/editor)',
    subtitle:
      'Author sequence participants, kinds, message participants, arrow styles, and labels visually with inline reference validation, DSL round-tripping, undo/redo, and SVG export.',
    docId: 'flow-editor-api',
    docLabel: 'Editor API →',
    badge: '@pallattu/flow/editor',
    keywords: 'sequence visual editor participant lifeline message arrow dsl',
  },
  {
    mountId: 'standalone-flow-shapes',
    sidebarLabel: 'Diagram Shapes & Edge Markers',
    title: 'Diagram Shapes & Edge Markers',
    subtitle:
      'All 8 node shapes (rect, rounded, stadium, diamond, cylinder, hexagon, circle, entity), accent colors, dashed/dotted/thick edges, start/end markers, and group-aware auto-layout.',
    docId: 'flow-shapes-edges-api',
    docLabel: 'Shapes & Markers Docs →',
    badge: '@pallattu/flow',
    keywords: 'shapes diamond cylinder hexagon stadium circle entity markers dashed dotted thick',
  },
  {
    mountId: 'standalone-flow-dsl-flowchart',
    sidebarLabel: 'Flowchart Diagram',
    title: 'Flowchart Diagram',
    subtitle:
      'Edit live in synchronized Flow DSL or JSON (FlowGraphConfig) tabs with group blocks, decision diamonds, database cylinders, and chained edges.',
    docId: 'flow-dsl-api',
    docLabel: 'Flow DSL Docs →',
    keywords: 'flowchart dsl json FlowGraphConfig parseFlowDsl serializeFlowDsl',
  },
  {
    mountId: 'standalone-flow-dsl-state',
    sidebarLabel: 'State Machine Diagram',
    title: 'State Machine Diagram',
    subtitle:
      'Cyclic order lifecycle editable in Flow DSL or JSON (FlowGraphConfig), featuring start/end [*] terminals, state aliases, and feedback transitions.',
    docId: 'flow-dsl-api',
    docLabel: 'Flow DSL Docs →',
    keywords: 'state machine lifecycle transitions alias terminal dsl',
  },
  {
    mountId: 'standalone-flow-dsl-er',
    sidebarLabel: 'ER Schema Diagram',
    title: 'ER Schema Diagram',
    subtitle:
      'Entity tables with PK/FK/UK badges, nullable field types, group framing, and crow\'s-foot cardinality connectors editable in Flow DSL or JSON.',
    docId: 'flow-dsl-api',
    docLabel: 'Flow DSL Docs →',
    keywords: 'er entity schema pk fk uk cardinality crows foot dsl',
  },
  {
    mountId: 'standalone-flow-class',
    sidebarLabel: 'Class Diagram',
    title: 'Class Diagram',
    subtitle:
      'UML class cards with stereotypes, visibility (+, -, #, ~), static members, and inheritance/realization/composition/aggregation markers editable in Flow DSL or JSON.',
    docId: 'flow-shapes-edges-api',
    docLabel: 'Class & Shapes Docs →',
    keywords: 'uml class diagram stereotypes inheritance realization composition aggregation',
  },
  {
    mountId: 'standalone-flow-architecture',
    sidebarLabel: 'System Architecture',
    title: 'System Architecture',
    subtitle:
      'Multi-tier service and container topology with technology subtitles, group boundaries, and typed routing editable in Flow DSL or JSON.',
    docId: 'flow-dsl-api',
    docLabel: 'Flow DSL Docs →',
    keywords: 'system architecture service container topology boundaries routing',
  },
  {
    mountId: 'standalone-flow-mindmap',
    sidebarLabel: 'Mindmap Tree',
    title: 'Mindmap Tree',
    subtitle:
      'Indented hierarchy parsing and branch layout for product roadmaps and topic trees editable in Flow DSL or JSON.',
    docId: 'flow-dsl-api',
    docLabel: 'Flow DSL Docs →',
    keywords: 'mindmap tree hierarchy roadmap branch dsl',
  },
  {
    mountId: 'standalone-flow-sequence',
    sidebarLabel: 'Sequence Diagram',
    title: 'Sequence Diagram',
    subtitle:
      'Participant lifelines, activation bars, sync/async/reply arrows, combined frames (alt/par), and notes editable in Flow DSL or JSON.',
    docId: 'flow-sequence-swimlane-api',
    docLabel: 'Sequence & Fullscreen Docs →',
    keywords: 'sequence lifeline activation frame alt par note sync async reply',
  },
  {
    mountId: 'standalone-flow-swimlane',
    sidebarLabel: 'Swimlane Process',
    title: 'Swimlane Process',
    subtitle:
      'Cross-functional process lanes with aligned band headers and multi-stage transitions editable in Flow DSL or JSON.',
    docId: 'flow-sequence-swimlane-api',
    docLabel: 'Swimlane Docs →',
    keywords: 'swimlane lanes process band cross functional',
  },
  {
    mountId: 'standalone-flow-orgchart',
    sidebarLabel: 'Org Chart',
    title: 'Org Chart',
    subtitle:
      'Top-to-bottom organizational reporting tree with role subtitles and orthogonal connectors editable in Flow DSL or JSON.',
    docId: 'flow-sequence-swimlane-api',
    docLabel: 'Org Chart Docs →',
    keywords: 'org chart organization reporting tree hierarchy',
  },
  {
    mountId: 'standalone-flow-gitgraph',
    sidebarLabel: 'Git Branch Graph',
    title: 'Git Branch Graph',
    subtitle:
      'Chronological branch lanes with commit nodes, release tags, merges, cherry-picks, and reverse/highlight markers editable in Flow DSL or JSON.',
    docId: 'flow-gitgraph-api',
    docLabel: 'Git Graph Docs →',
    keywords: 'git branch commit tag merge cherry-pick gitgraph',
  },
  {
    mountId: 'standalone-flow-timeline',
    sidebarLabel: 'Timeline Roadmap',
    title: 'Timeline Roadmap',
    subtitle:
      'Chronological phase headers, milestone period pills, and stacked deliverable cards editable in Flow DSL or JSON.',
    docId: 'flow-timeline-api',
    docLabel: 'Timeline Docs →',
    keywords: 'timeline roadmap phase milestone deliverable',
  },
  {
    mountId: 'standalone-flow-journey',
    sidebarLabel: 'User Journey Map',
    title: 'User Journey Map',
    subtitle:
      'Stage sections with task satisfaction ratings (1-5), actor badges, and sentiment curve editable in Flow DSL or JSON.',
    docId: 'flow-journey-api',
    docLabel: 'Journey Docs →',
    keywords: 'user journey map stage satisfaction rating actor sentiment',
  },
  {
    mountId: 'standalone-flow-c4',
    sidebarLabel: 'C4 Architecture',
    title: 'C4 Architecture',
    subtitle:
      'Persons, systems, containers, databases, queues, system boundaries, and labeled sync/async relationships editable in Flow DSL or JSON.',
    docId: 'flow-c4-api',
    docLabel: 'C4 Architecture Docs →',
    keywords: 'c4 architecture context container component boundary',
  },
  {
    mountId: 'standalone-flow-deploy',
    sidebarLabel: 'Cloud & K8s Deploy',
    title: 'Cloud & Kubernetes Deployment Topology',
    subtitle:
      'Regions, VPCs, K8s clusters, pods, gateways, firewalls, databases, caches, and object stores with native SVG icons editable in Flow DSL or JSON.',
    docId: 'flow-deploy-api',
    docLabel: 'Deploy Topology Docs →',
    keywords: 'cloud kubernetes k8s deploy topology vpc region pod gateway firewall',
  },
  {
    mountId: 'standalone-flow-packet',
    sidebarLabel: 'Packet Bit-Field',
    title: 'Packet & Protocol Bit-Field Diagram',
    subtitle:
      'RFC-style 16/32/64-bit header layout grids with top bit rulers, row offsets, word-boundary splits, and explicit or incremental (+width) fields editable in Flow DSL or JSON.',
    docId: 'flow-packet-api',
    docLabel: 'Packet Docs →',
    keywords: 'packet protocol bit-field rfc header ruler',
  },
  {
    mountId: 'standalone-flow-bpmn',
    sidebarLabel: 'BPMN 2.0 Process',
    title: 'BPMN 2.0 Process Diagram',
    subtitle:
      'Pools and swimlanes with start/intermediate/end event rings, XOR/AND/OR gateways, user/service/script tasks, and message flows editable in Flow DSL or JSON.',
    docId: 'flow-bpmn-api',
    docLabel: 'BPMN Docs →',
    keywords: 'bpmn 2.0 process pool lane gateway xor and or task event',
  },
  {
    mountId: 'standalone-flow-req',
    sidebarLabel: 'Requirement & Block',
    title: 'Block & Requirement Traceability Diagram',
    subtitle:
      'System/security requirements, hardware blocks, test cases, and satisfies/verifies/derives/contains traceability links editable in Flow DSL or JSON.',
    docId: 'flow-req-api',
    docLabel: 'Requirement Docs →',
    keywords: 'requirement block traceability satisfies verifies derives',
  },
  {
    mountId: 'standalone-flow-quadrant',
    sidebarLabel: 'Quadrant Matrix',
    title: 'Quadrant Priority Matrix',
    subtitle:
      '2x2 strategic impact vs. effort grid with corner quadrant labels, X/Y axes, and normalized plotted items editable in Flow DSL or JSON.',
    docId: 'flow-quadrant-api',
    docLabel: 'Quadrant Docs →',
    keywords: 'quadrant matrix 2x2 impact effort priority',
  },
  {
    mountId: 'standalone-flow-usecase',
    sidebarLabel: 'UML Use-Case',
    title: 'UML Use-Case Diagram',
    subtitle:
      'Actors, system boundaries, oval use-case nodes, and uses/<<include>>/<<extend>>/generalization links editable in Flow DSL or JSON.',
    docId: 'flow-usecase-api',
    docLabel: 'Use-Case Docs →',
    keywords: 'uml use case actor boundary include extend',
  },
  {
    mountId: 'standalone-flow-activity',
    sidebarLabel: 'UML Activity',
    title: 'UML Activity Diagram',
    subtitle:
      'Initial, activity-final, and flow-final control nodes, fork/join sync bars, decisions, send/accept signals, object flows, and swimlane partitions in Flow DSL or JSON.',
    docId: 'flow-activity-api',
    docLabel: 'Activity Docs →',
    keywords: 'uml activity fork join sync bar decision signal partition',
  },
  {
    mountId: 'standalone-flow-component',
    sidebarLabel: 'UML Component',
    title: 'UML Component Diagram',
    subtitle:
      '<<component>> cards with square border ports, provided lollipop and required socket interface connectors, assemblies, artifacts, and subsystem boundaries in Flow DSL or JSON.',
    docId: 'flow-component-api',
    docLabel: 'Component Docs →',
    keywords: 'uml component lollipop socket port assembly artifact',
  },
  {
    mountId: 'standalone-flow-object',
    sidebarLabel: 'UML Object',
    title: 'UML Object Diagram',
    subtitle:
      'Runtime instance snapshots with underlined instance : Class headers, attribute name = value slot compartments, and association/composition links in Flow DSL or JSON.',
    docId: 'flow-object-api',
    docLabel: 'Object Docs →',
    keywords: 'uml object instance slot compartment snapshot',
  },
  {
    mountId: 'standalone-flow-package',
    sidebarLabel: 'UML Package',
    title: 'UML Package Diagram',
    subtitle:
      'Nested folder-tab package containers, visibility modifiers, and <<import>>, <<access>>, and <<merge>> dependency links in Flow DSL or JSON.',
    docId: 'flow-package-api',
    docLabel: 'Package Docs →',
    keywords: 'uml package container import access merge dependency',
  },
  {
    mountId: 'standalone-flow-timing',
    sidebarLabel: 'UML Timing',
    title: 'UML Timing Diagram',
    subtitle:
      'Stepped lifeline waveforms over a continuous time axis with state rows, duration constraints, and cross-lifeline event messages in Flow DSL or JSON.',
    docId: 'flow-timing-api',
    docLabel: 'Timing Docs →',
    keywords: 'uml timing waveform state duration constraint lifeline',
  },
  {
    mountId: 'standalone-flow-communication',
    sidebarLabel: 'UML Communication',
    title: 'UML Communication Diagram',
    subtitle:
      'Collaborating object/actor nodes connected by numbered sequence call and return message links (1:, 1.1:) in Flow DSL or JSON.',
    docId: 'flow-communication-api',
    docLabel: 'Communication Docs →',
    keywords: 'uml communication collaboration numbered message',
  },
  {
    mountId: 'standalone-flow-interaction',
    sidebarLabel: 'UML Interaction Overview',
    title: 'UML Interaction Overview Diagram',
    subtitle:
      'Activity control flow (initial, final, decision, fork/join) combined with notched sd / ref inline interaction frames in Flow DSL or JSON.',
    docId: 'flow-interaction-api',
    docLabel: 'Interaction Docs →',
    keywords: 'uml interaction overview sd ref frame',
  },
  {
    mountId: 'standalone-flow-composite',
    sidebarLabel: 'UML Composite Structure',
    title: 'UML Composite Structure Diagram',
    subtitle:
      'Structured classifier containers (variant: \'composite\'), internal parts, square boundary ports, and assembly/delegation connectors in Flow DSL or JSON.',
    docId: 'flow-composite-api',
    docLabel: 'Composite Docs →',
    keywords: 'uml composite structure classifier part port connector',
  },
  {
    mountId: 'standalone-flow-profile',
    sidebarLabel: 'UML Profile',
    title: 'UML Profile Diagram',
    subtitle:
      'UML metamodel extensions pairing <<metaclass>> targets, <<stereotype>> tagged-value definitions, and filled-triangle extension arrows (filledTriangle) in Flow DSL or JSON.',
    docId: 'flow-profile-api',
    docLabel: 'Profile Docs →',
    keywords: 'uml profile metaclass stereotype tagged value filledTriangle',
  },
  {
    mountId: 'standalone-flow-markdown',
    sidebarLabel: 'Markdown Embedding',
    title: 'Markdown Embedding (@pallattu/flow/markdown)',
    subtitle:
      'Render fenced pallattu-flow, pflow, and pallattu-flow-json Markdown code blocks as static SVGs or interactive PallattuFlow canvases.',
    docId: 'flow-markdown-api',
    docLabel: 'Markdown Docs →',
    keywords: 'markdown fenced code block pallattu-flow pflow renderFlowBlocks',
  },
  {
    mountId: 'standalone-flow-wc',
    sidebarLabel: '<pallattu-flow> Element',
    title: '<pallattu-flow> Web Component',
    subtitle:
      'SSR-safe custom element preserving graph edits and viewport state across DOM reconnection, with pf-* custom events.',
    docId: 'flow-ui-wc-api',
    docLabel: 'Element Docs →',
    badge: '<pallattu-flow>',
    keywords: 'web component custom element pallattu-flow pf-select pf-change pf-connect',
  },
];
