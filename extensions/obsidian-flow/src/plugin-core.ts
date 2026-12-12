import {
  DEFAULT_OBSIDIAN_FLOW_SETTINGS,
  renderObsidianFlowCodeBlock,
  sanitizeObsidianFlowSettings,
  type ObsidianFlowSettings,
  type ObsidianMarkdownPostProcessorContextLike,
} from './processor.js';

export type ObsidianCodeBlockHandler = (
  source: string,
  el: HTMLElement,
  ctx: ObsidianMarkdownPostProcessorContextLike
) => void;

export interface ObsidianPluginLike {
  app?: unknown;
  manifest?: unknown;
  loadData(): Promise<unknown>;
  saveData(data: unknown): Promise<void>;
  registerMarkdownCodeBlockProcessor(
    language: string,
    handler: ObsidianCodeBlockHandler
  ): unknown;
}

export interface ObsidianPluginBaseConstructor {
  new (app?: unknown, manifest?: unknown): ObsidianPluginLike;
}

export interface ObsidianModuleLike {
  Plugin?: ObsidianPluginBaseConstructor;
}

export class FallbackObsidianPluginBase implements ObsidianPluginLike {
  app?: unknown;
  manifest?: unknown;
  private storedData: unknown = {};
  readonly registeredLanguages: string[] = [];

  constructor(app?: unknown, manifest?: unknown) {
    this.app = app;
    this.manifest = manifest;
  }

  async loadData(): Promise<unknown> {
    return this.storedData;
  }

  async saveData(data: unknown): Promise<void> {
    this.storedData = data;
  }

  registerMarkdownCodeBlockProcessor(
    language: string,
    _handler: ObsidianCodeBlockHandler
  ): unknown {
    this.registeredLanguages.push(language);
    return { language };
  }
}

declare const require: ((id: string) => unknown) | undefined;

export function tryLoadObsidian(): ObsidianModuleLike | undefined {
  if (typeof require !== 'function') return undefined;
  try {
    const mod = require('obsidian');
    return typeof mod === 'object' && mod !== null ? (mod as ObsidianModuleLike) : undefined;
  } catch {
    return undefined;
  }
}

export function createObsidianFlowPluginClass(
  BasePlugin: ObsidianPluginBaseConstructor = FallbackObsidianPluginBase
) {
  return class PallattuFlowObsidianPlugin extends BasePlugin {
    settings: ObsidianFlowSettings = { ...DEFAULT_OBSIDIAN_FLOW_SETTINGS };

    async onload(): Promise<void> {
      const loaded = await this.loadData();
      this.settings = sanitizeObsidianFlowSettings(loaded);

      for (const language of this.settings.languages) {
        this.registerMarkdownCodeBlockProcessor(language, (source, el, ctx) => {
          renderObsidianFlowCodeBlock(
            source,
            el,
            ctx,
            () => this.settings,
            language
          );
        });
      }
    }

    async updateSettings(patch: Partial<ObsidianFlowSettings>): Promise<ObsidianFlowSettings> {
      this.settings = sanitizeObsidianFlowSettings({ ...this.settings, ...patch });
      await this.saveData(this.settings);
      return this.settings;
    }

    onunload(): void {
      // Child renderers registered via ctx.addChild() are cleaned up by Obsidian.
    }
  };
}

export {
  DEFAULT_OBSIDIAN_FLOW_SETTINGS,
  renderObsidianFlowCodeBlock,
  resolveObsidianTheme,
  sanitizeObsidianFlowSettings,
  type ObsidianFlowSettings,
  type ObsidianFlowThemeSetting,
  type ObsidianMarkdownPostProcessorContextLike,
  type ObsidianMarkdownRenderChildLike,
} from './processor.js';
