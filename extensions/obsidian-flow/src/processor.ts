import { PallattuFlow, type FlowTheme } from '@pallattu/flow';
import {
  DEFAULT_FLOW_FENCE_LANGUAGES,
  parseFlowBlock,
  renderFlowBlockErrorHtml,
  renderFlowBlockToHtml,
  type FlowBlockRenderMode,
} from '@pallattu/flow/markdown';

export type ObsidianFlowThemeSetting = 'auto' | 'light' | 'dark';

export interface ObsidianFlowSettings {
  mode: FlowBlockRenderMode;
  theme: ObsidianFlowThemeSetting;
  height: number;
  padding: number;
  languages: readonly string[];
  editable: boolean;
  showMinimap: boolean;
  showFullscreen: boolean;
}

export const DEFAULT_OBSIDIAN_FLOW_SETTINGS: ObsidianFlowSettings = {
  mode: 'svg',
  theme: 'auto',
  height: 360,
  padding: 32,
  languages: DEFAULT_FLOW_FENCE_LANGUAGES,
  editable: false,
  showMinimap: true,
  showFullscreen: true,
};

export interface ObsidianMarkdownRenderChildLike {
  onload?(): void;
  onunload?(): void;
}

export interface ObsidianMarkdownPostProcessorContextLike {
  sourcePath?: string;
  addChild(child: ObsidianMarkdownRenderChildLike): void;
}

function isPlainRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

export function sanitizeObsidianFlowSettings(raw: unknown): ObsidianFlowSettings {
  if (!isPlainRecord(raw)) {
    return { ...DEFAULT_OBSIDIAN_FLOW_SETTINGS };
  }
  const mode: FlowBlockRenderMode =
    raw.mode === 'interactive' || raw.mode === 'svg'
      ? raw.mode
      : DEFAULT_OBSIDIAN_FLOW_SETTINGS.mode;
  const theme: ObsidianFlowThemeSetting =
    raw.theme === 'light' || raw.theme === 'dark' || raw.theme === 'auto'
      ? raw.theme
      : DEFAULT_OBSIDIAN_FLOW_SETTINGS.theme;
  const height =
    typeof raw.height === 'number' && Number.isFinite(raw.height)
      ? Math.max(180, Math.min(1600, Math.round(raw.height)))
      : DEFAULT_OBSIDIAN_FLOW_SETTINGS.height;
  const padding =
    typeof raw.padding === 'number' && Number.isFinite(raw.padding)
      ? Math.max(16, Math.min(128, Math.round(raw.padding)))
      : DEFAULT_OBSIDIAN_FLOW_SETTINGS.padding;

  let languages: readonly string[] = DEFAULT_OBSIDIAN_FLOW_SETTINGS.languages;
  if (Array.isArray(raw.languages)) {
    const cleaned = raw.languages
      .filter((item): item is string => typeof item === 'string')
      .map((item) => item.trim())
      .filter((item) => item.length > 0);
    if (cleaned.length > 0) {
      languages = cleaned;
    }
  }

  return {
    mode,
    theme,
    height,
    padding,
    languages,
    editable: typeof raw.editable === 'boolean' ? raw.editable : DEFAULT_OBSIDIAN_FLOW_SETTINGS.editable,
    showMinimap:
      typeof raw.showMinimap === 'boolean'
        ? raw.showMinimap
        : DEFAULT_OBSIDIAN_FLOW_SETTINGS.showMinimap,
    showFullscreen:
      typeof raw.showFullscreen === 'boolean'
        ? raw.showFullscreen
        : DEFAULT_OBSIDIAN_FLOW_SETTINGS.showFullscreen,
  };
}

export function resolveObsidianTheme(
  setting: ObsidianFlowThemeSetting,
  doc: Document | null | undefined
): FlowTheme {
  if (setting === 'light' || setting === 'dark') {
    return setting;
  }
  if (doc?.body?.classList?.contains('theme-dark')) {
    return 'dark';
  }
  if (doc?.documentElement?.classList?.contains('theme-dark')) {
    return 'dark';
  }
  return 'light';
}

export function renderObsidianFlowCodeBlock(
  source: string,
  el: HTMLElement,
  ctx: ObsidianMarkdownPostProcessorContextLike,
  getSettings: () => ObsidianFlowSettings = () => DEFAULT_OBSIDIAN_FLOW_SETTINGS,
  languageHint?: string
): { mode: FlowBlockRenderMode; theme: FlowTheme; instance?: PallattuFlow; error?: Error } {
  const settings = getSettings();
  const doc = el.ownerDocument;
  const theme = resolveObsidianTheme(settings.theme, doc);
  const formatHint = languageHint?.toLowerCase() === 'pallattu-flow-json' ? 'json' : undefined;

  el.replaceChildren();

  try {
    if (settings.mode === 'interactive') {
      const parsed = parseFlowBlock(source, {
        ...(formatHint ? { format: formatHint } : {}),
      });
      const host = doc.createElement('div');
      host.className = 'pf-obsidian-interactive';
      host.dataset.pfObsidianTheme = theme;
      host.dataset.pfMdKind = parsed.kind;
      host.dataset.pfMdFormat = parsed.format;
      host.style.height = `${settings.height}px`;
      el.appendChild(host);

      const instance = new PallattuFlow(host, {
        nodes: parsed.config.nodes,
        edges: parsed.config.edges,
        groups: parsed.config.groups,
        sequence: parsed.config.sequence,
        gitGraph: parsed.config.gitGraph,
        timeline: parsed.config.timeline,
        journey: parsed.config.journey,
        packet: parsed.config.packet,
        quadrant: parsed.config.quadrant,
        layoutMode: parsed.config.layoutMode,
        direction: parsed.config.direction,
        theme,
        editable: settings.editable,
        showMinimap: settings.showMinimap,
        showFullscreen: settings.showFullscreen,
      });
      instance.fitView();

      ctx.addChild({
        onunload(): void {
          instance.destroy();
        },
      });

      return { mode: 'interactive', theme, instance };
    }

    const wrapper = doc.createElement('div');
    wrapper.className = 'pf-obsidian-diagram';
    wrapper.dataset.pfObsidianTheme = theme;
    wrapper.innerHTML = renderFlowBlockToHtml(source, {
      ...(formatHint ? { format: formatHint } : {}),
      theme,
      padding: settings.padding,
      mode: 'svg',
      onError: 'throw',
    });
    const svgEl = wrapper.querySelector('svg');
    if (svgEl) {
      svgEl.style.maxWidth = '100%';
      svgEl.style.height = 'auto';
      svgEl.style.display = 'block';
    }
    el.appendChild(wrapper);
    return { mode: 'svg', theme };
  } catch (err) {
    const error = err instanceof Error ? err : new Error(String(err));
    const wrapper = doc.createElement('div');
    wrapper.className = 'pf-obsidian-diagram';
    wrapper.dataset.pfObsidianTheme = 'error';
    wrapper.innerHTML = renderFlowBlockErrorHtml(error, source);
    el.appendChild(wrapper);
    return { mode: settings.mode, theme, error };
  }
}
