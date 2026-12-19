import {
  isFlowFenceLanguage,
  parseFlowFenceMeta,
  renderFlowBlockToHtml,
  type FlowBlockHtmlMode,
  type RenderFlowBlockHtmlOptions,
} from './markdown-core.js';

export interface RemarkMdastNode {
  type: string;
  lang?: string | null;
  meta?: string | null;
  value?: string;
  children?: RemarkMdastNode[];
  [key: string]: unknown;
}

export interface RemarkFlowOptions extends RenderFlowBlockHtmlOptions {
  languages?: readonly string[];
}

/** @deprecated Use `RemarkFlowOptions` instead. */
export type RemarkPallattuFlowOptions = RemarkFlowOptions;

export interface MarkdownItTokenLike {
  info?: string;
  content: string;
  [key: string]: unknown;
}

export type MarkdownItFenceRule = (
  tokens: readonly MarkdownItTokenLike[],
  idx: number,
  options: Record<string, unknown>,
  env: unknown,
  self: {
    renderToken(
      tokens: readonly MarkdownItTokenLike[],
      idx: number,
      options: Record<string, unknown>
    ): string;
  }
) => string;

export interface MarkdownItLike {
  renderer: {
    rules: {
      fence?: MarkdownItFenceRule;
      [key: string]: unknown;
    };
  };
}

export interface MarkdownItFlowOptions extends RenderFlowBlockHtmlOptions {
  languages?: readonly string[];
}

/** @deprecated Use `MarkdownItFlowOptions` instead. */
export type MarkdownItPallattuFlowOptions = MarkdownItFlowOptions;

function resolveStaticHtmlMode(
  fenceMode: 'svg' | 'interactive' | 'web-component' | undefined,
  defaultMode: FlowBlockHtmlMode | undefined
): FlowBlockHtmlMode | undefined {
  if (fenceMode === 'interactive' || fenceMode === 'web-component') {
    return 'web-component';
  }
  if (fenceMode === 'svg') {
    return 'svg';
  }
  return defaultMode;
}

function mergeFenceOptions(
  base: RenderFlowBlockHtmlOptions,
  langOrInfo: string | null | undefined,
  meta?: string | null
): RenderFlowBlockHtmlOptions {
  const parsedMeta = parseFlowFenceMeta(langOrInfo, meta);
  const mode = resolveStaticHtmlMode(parsedMeta.mode, base.mode);
  const format = parsedMeta.format ?? base.format;
  const theme = parsedMeta.theme ?? base.theme;
  const direction = parsedMeta.direction ?? base.direction;
  const height = parsedMeta.height ?? base.height;
  const title = parsedMeta.title ?? base.title;

  return {
    ...base,
    ...(format ? { format } : {}),
    ...(theme ? { theme } : {}),
    ...(direction ? { direction } : {}),
    ...(mode ? { mode } : {}),
    ...(height !== undefined ? { height } : {}),
    ...(title ? { title } : {}),
  };
}

function visitMdastTree(
  node: RemarkMdastNode,
  options: RemarkFlowOptions
): void {
  if (
    node.type === 'code' &&
    isFlowFenceLanguage(node.lang, options.languages)
  ) {
    const merged = mergeFenceOptions(options, node.lang, node.meta);
    node.type = 'html';
    node.value = renderFlowBlockToHtml(node.value ?? '', merged);
    delete node.lang;
    delete node.meta;
    return;
  }

  if (Array.isArray(node.children)) {
    for (const child of node.children) {
      visitMdastTree(child, options);
    }
  }
}

export function remarkFlow(
  options: RemarkFlowOptions = {}
): (tree: RemarkMdastNode) => void {
  return (tree: RemarkMdastNode): void => {
    visitMdastTree(tree, options);
  };
}

export function markdownItFlow(
  md: MarkdownItLike,
  options: MarkdownItFlowOptions = {}
): void {
  const prevFence = md.renderer.rules.fence;
  md.renderer.rules.fence = (tokens, idx, mdOptions, env, self) => {
    const token = tokens[idx];
    if (token && isFlowFenceLanguage(token.info, options.languages)) {
      const merged = mergeFenceOptions(options, token.info);
      return renderFlowBlockToHtml(token.content, merged);
    }
    if (prevFence) {
      return prevFence(tokens, idx, mdOptions, env, self);
    }
    return self.renderToken(tokens, idx, mdOptions);
  };
}

/** @deprecated Use `remarkFlow` instead. */
export { remarkFlow as remarkPallattuFlow };
/** @deprecated Use `markdownItFlow` instead. */
export { markdownItFlow as markdownItPallattuFlow };
