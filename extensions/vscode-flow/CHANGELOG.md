# Changelog

## 1.5.0

- Updated bundled `@pallattu/flow/markdown` and `@pallattu/flow/dsl` support to `v1.5.0`.
- Added rendering support for all 28+ diagram syntaxes and all 14 official UML 2.5 diagram types (including Activity, Component, Object, Package, Timing, Communication, Interaction Overview, Composite Structure, and Profile diagrams), plus Cloud/K8s Deployment, Packet Bit-Field, BPMN 2.0, Requirement Traceability, and Quadrant Priority Matrix diagrams.

## 1.4.0

- Initial release of Pallattu Flow Markdown Preview for VS Code.
- Renders fenced `pallattu-flow`, `pflow`, and `pallattu-flow-json` code blocks directly in VS Code's built-in Markdown preview.
- Supports all 19 `@pallattu/flow/dsl` diagram families plus `FlowGraphConfig` JSON blocks.
- Adapts automatically to VS Code Light, Dark, and High-Contrast themes (`pallattuFlow.theme: "auto"`).
- Includes TextMate syntax highlighting for `pallattu-flow` and `pflow` fenced Markdown blocks.
