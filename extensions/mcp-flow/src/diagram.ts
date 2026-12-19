import { parseFlowConfig, serializeFlowConfig } from '@pallattu/flow';
import { parseFlowBlock } from '@pallattu/flow/markdown';

export const SOURCE_LIMIT = 48 * 1024;

export function readDiagram(source: string) {
  if (!source.trim() || source.length > SOURCE_LIMIT) {
    throw new Error('Supply a nonempty Flow diagram up to 49,152 characters.');
  }
  // Limit expansion before layout. A short chain can still contain hundreds of nodes.
  const raw = parseFlowBlock(source, { autoLayout: false });
  const { nodes, edges, groups, sequence } = raw.config;
  if (nodes.length > 150 || edges.length > 300 || (groups?.length ?? 0) > 50 ||
      (sequence?.participants.length ?? 0) > 30 || (sequence?.messages.length ?? 0) > 200) {
    throw new Error('Split this diagram into smaller views (150 nodes, 300 edges, 50 groups or 30 participants and 200 messages).');
  }
  if (!nodes.length && !sequence?.participants.length && !raw.config.gitGraph &&
      !raw.config.timing && !raw.config.timeline && !raw.config.packet &&
      !raw.config.quadrant && !raw.config.journey) {
    throw new Error('Include at least one node or participant.');
  }
  const { config, kind } = parseFlowBlock(source);
  const checked = parseFlowConfig(config);
  const json = serializeFlowConfig(checked);
  if (json.length > SOURCE_LIMIT) throw new Error('Split this diagram into smaller views before editing.');
  return { config: checked, json, kind: checked.diagramKind ?? kind };
}

export function replaceOnce(source: string, before: string, after: string) {
  const at = source.indexOf(before);
  if (!before || at < 0 || source.lastIndexOf(before) !== at) {
    throw new Error('Match exactly one fragment of the latest source. Include more surrounding text if needed.');
  }
  return source.slice(0, at) + after + source.slice(at + before.length);
}
