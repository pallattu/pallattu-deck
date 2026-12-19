import type { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { buildFlowSvgMarkup } from '@pallattu/flow';
import { serializeFlowDsl } from '@pallattu/flow/dsl';
import { z } from 'zod';
import { readDiagram, replaceOnce, SOURCE_LIMIT } from './diagram.js';

const source = z.string().min(1).max(SOURCE_LIMIT).describe(
  'Raw Pallattu Flow DSL or schemaVersion 1 Flow JSON, without fences. Examples: flow LR\nA[API] --> B[(Store)] or sequence\nA ->> B: Request\nB -->> A: Response'
);
const input = z.strictObject({ source });
const annotations = {
  readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: false,
};

function result(text: string, structuredContent: Record<string, unknown>) {
  return { content: [{ type: 'text' as const, text }], structuredContent };
}

function show(source: string) {
  const { kind } = readDiagram(source);
  return result('Editable Pallattu Flow diagram. Use this source for subsequent edits.\n' + source, { kind, source });
}

export function registerFlowTools(server: McpServer, resourceUri?: string) {
  const ui = resourceUri ? { _meta: { ui: { resourceUri } } } : {};
  server.registerTool('create_diagram', {
    title: 'Create diagram',
    description: 'Create an editable flowchart, sequence or architecture diagram from Pallattu Flow source.',
    inputSchema: input, annotations, ...ui,
  }, ({ source }) => show(source));

  server.registerTool('render_diagram', {
    title: 'Open diagram',
    description: 'Display existing Pallattu Flow JSON or DSL. Preserve supplied coordinates and text.',
    inputSchema: input, annotations, ...ui,
  }, ({ source }) => show(source));

  server.registerTool('update_diagram', {
    title: 'Edit diagram',
    description: 'Replace a unique literal fragment of the latest diagram source, preserving other edits. Returns a new complete source. No storage.',
    inputSchema: input.extend({
      before: z.string().min(1).max(SOURCE_LIMIT),
      after: z.string().max(SOURCE_LIMIT),
    }), annotations, ...ui,
  }, ({ source, before, after }) => show(replaceOnce(source, before, after)));

  server.registerTool('validate_diagram', {
    title: 'Validate diagram',
    description: 'Check Pallattu Flow DSL or JSON before rendering. Invalid input produces a tool error.',
    inputSchema: input, annotations,
  }, ({ source }) => {
    const { kind, config } = readDiagram(source);
    return result('Valid Pallattu Flow diagram.', {
      valid: true, kind, nodes: config.nodes.length, edges: config.edges.length,
      messages: config.sequence?.messages.length ?? 0,
    });
  });

  server.registerTool('convert_diagram', {
    title: 'Convert diagram',
    description: 'Convert between Pallattu Flow JSON and DSL. Prefer JSON to retain positions and metadata.',
    inputSchema: input.extend({ format: z.enum(['json', 'dsl']) }), annotations,
  }, ({ source, format }) => {
    const { config, json } = readDiagram(source);
    const converted = format === 'json' ? json : serializeFlowDsl(config);
    readDiagram(converted);
    return result(converted, { format, source: converted });
  });

  server.registerTool('export_diagram', {
    title: 'Export diagram',
    description: 'Return SVG or editable JSON as file contents. For PNG use the interactive view.',
    inputSchema: input.extend({ format: z.enum(['svg', 'json']) }), annotations,
  }, ({ source, format }) => {
    const { config, json } = readDiagram(source);
    const data = format === 'json' ? json : buildFlowSvgMarkup(config, { direction: config.direction });
    if (data.length > 512 * 1024) throw new Error('Export exceeds 512 KiB. Split the diagram.');
    return result(data, { filename: format === 'json' ? 'diagram.pflow' : 'diagram.svg', format });
  });
}
