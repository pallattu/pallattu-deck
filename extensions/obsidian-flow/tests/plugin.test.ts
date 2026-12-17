import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it, vi } from 'vitest';
import {
  DEFAULT_OBSIDIAN_FLOW_SETTINGS,
  createObsidianFlowPluginClass,
  renderObsidianFlowCodeBlock,
  resolveObsidianTheme,
  sanitizeObsidianFlowSettings,
  type ObsidianCodeBlockHandler,
  type ObsidianPluginBaseConstructor,
} from '../src/plugin-core.js';

function createFakeDom(dark = false) {
  const createdElements: FakeElement[] = [];
  class FakeElement {
    readonly tagName: string;
    className = '';
    dataset: Record<string, string> = {};
    style: Record<string, string> = {};
    children: FakeElement[] = [];
    private _innerHTML = '';
    readonly ownerDocument: FakeDocument;

    constructor(tagName: string, doc: FakeDocument) {
      this.tagName = tagName.toUpperCase();
      this.ownerDocument = doc;
      createdElements.push(this);
    }

    get innerHTML(): string {
      return this._innerHTML;
    }

    set innerHTML(val: string) {
      this._innerHTML = val;
    }

    appendChild(child: FakeElement): FakeElement {
      this.children.push(child);
      return child;
    }

    replaceChildren(...nodes: FakeElement[]): void {
      this.children = [...nodes];
      this._innerHTML = '';
    }

    querySelector(selector: string): FakeElement | null {
      if (selector === 'svg' && this._innerHTML.includes('<svg')) {
        return new FakeElement('svg', this.ownerDocument);
      }
      return null;
    }
  }

  class FakeClassList {
    private readonly classes = new Set<string>(dark ? ['theme-dark'] : ['theme-light']);
    contains(name: string): boolean {
      return this.classes.has(name);
    }
  }

  class FakeDocument {
    body = { classList: new FakeClassList() };
    documentElement = { classList: new FakeClassList() };
    createElement(tag: string): FakeElement {
      return new FakeElement(tag, this);
    }
  }

  const doc = new FakeDocument();
  const root = doc.createElement('div');
  return { doc, root, createdElements };
}

describe('Obsidian Pallattu Flow plugin', () => {
  it('sanitizes persisted settings and detects Obsidian dark/light theme classes', () => {
    expect(sanitizeObsidianFlowSettings(null)).toEqual(DEFAULT_OBSIDIAN_FLOW_SETTINGS);
    expect(
      sanitizeObsidianFlowSettings({
        mode: 'interactive',
        theme: 'dark',
        height: 40,
        padding: 999,
        languages: ['  ', 'custom-flow'],
        editable: true,
        showMinimap: false,
        showFullscreen: false,
      })
    ).toEqual({
      mode: 'interactive',
      theme: 'dark',
      height: 180,
      padding: 128,
      languages: ['custom-flow'],
      editable: true,
      showMinimap: false,
      showFullscreen: false,
    });

    const light = createFakeDom(false);
    const dark = createFakeDom(true);
    expect(resolveObsidianTheme('auto', light.doc as unknown as Document)).toBe('light');
    expect(resolveObsidianTheme('auto', dark.doc as unknown as Document)).toBe('dark');
    expect(resolveObsidianTheme('light', dark.doc as unknown as Document)).toBe('light');
  });

  it('renders static SVG and JSON blocks cleanly and escapes syntax errors', () => {
    const { root } = createFakeDom(true);
    const ctx = { addChild: vi.fn() };

    const dslRes = renderObsidianFlowCodeBlock(
      'flow LR\ningest([Ingest]) --> store[(Warehouse)]',
      root as unknown as HTMLElement,
      ctx,
      () => DEFAULT_OBSIDIAN_FLOW_SETTINGS,
      'pallattu-flow'
    );
    expect(dslRes.mode).toBe('svg');
    expect(dslRes.theme).toBe('dark');
    expect(dslRes.error).toBeUndefined();
    expect(root.children[0]?.className).toBe('pf-obsidian-diagram');
    expect(root.children[0]?.innerHTML).toContain('<svg');
    expect(root.children[0]?.innerHTML).toContain('Warehouse');

    const jsonRes = renderObsidianFlowCodeBlock(
      JSON.stringify({
        schemaVersion: 1,
        direction: 'LR',
        nodes: [
          { id: 'a', label: 'JsonA', x: 0, y: 0 },
          { id: 'b', label: 'JsonB', x: 0, y: 0 },
        ],
        edges: [{ id: 'e1', sourceNodeId: 'a', targetNodeId: 'b' }],
      }),
      root as unknown as HTMLElement,
      ctx,
      () => DEFAULT_OBSIDIAN_FLOW_SETTINGS,
      'pallattu-flow-json'
    );
    expect(jsonRes.error).toBeUndefined();
    expect(root.children[0]?.innerHTML).toContain('data-pf-md-format="json"');
    expect(root.children[0]?.innerHTML).toContain('JsonB');

    const errRes = renderObsidianFlowCodeBlock(
      '{"schemaVersion": 99, "bad": "<script>alert(1)</script>"}',
      root as unknown as HTMLElement,
      ctx,
      () => DEFAULT_OBSIDIAN_FLOW_SETTINGS
    );
    expect(errRes.error).toBeInstanceOf(Error);
    expect(root.children[0]?.dataset.pfObsidianTheme).toBe('error');
    expect(root.children[0]?.innerHTML).toContain('role="alert"');
    expect(root.children[0]?.innerHTML).toContain('&lt;script&gt;alert(1)&lt;/script&gt;');
    expect(root.children[0]?.innerHTML).not.toContain('<script>alert(1)</script>');
  });

  it('registers markdown code block processors on onload and persists settings updates', async () => {
    const handlers = new Map<string, ObsidianCodeBlockHandler>();
    const saveDataSpy = vi.fn(async () => {});
    class MockObsidianPlugin {
      async loadData(): Promise<unknown> {
        return { theme: 'dark', padding: 40, languages: ['pallattu-flow', 'pflow'] };
      }
      async saveData(data: unknown): Promise<void> {
        await saveDataSpy(data);
      }
      registerMarkdownCodeBlockProcessor(language: string, handler: ObsidianCodeBlockHandler): unknown {
        handlers.set(language, handler);
        return {};
      }
    }

    const PluginCls = createObsidianFlowPluginClass(
      MockObsidianPlugin as unknown as ObsidianPluginBaseConstructor
    );
    const plugin = new PluginCls();
    await plugin.onload();

    expect([...handlers.keys()]).toEqual(['pallattu-flow', 'pflow']);
    const { root } = createFakeDom(false);
    handlers.get('pallattu-flow')?.(
      'sequence\nactor u\nservice api\nu ->> api: Ping',
      root as unknown as HTMLElement,
      { addChild: vi.fn() }
    );
    expect(root.children[0]?.dataset.pfObsidianTheme).toBe('dark');
    expect(root.children[0]?.innerHTML).toContain('Ping');

    await plugin.updateSettings({ theme: 'light', height: 480 });
    expect(saveDataSpy).toHaveBeenCalledWith(
      expect.objectContaining({ theme: 'light', height: 480, padding: 40 })
    );
    plugin.onunload();
  });

  it('ships valid Obsidian manifest, versions, package.json, and stylesheet', () => {
    const extRoot = resolve(__dirname, '..');
    const manifest = JSON.parse(readFileSync(resolve(extRoot, 'manifest.json'), 'utf8')) as {
      id: string;
      version: string;
      minAppVersion: string;
      isDesktopOnly: boolean;
    };
    expect(manifest.id).toBe('pallattu-flow');
    expect(manifest.version).toBe('1.5.0');
    expect(manifest.isDesktopOnly).toBe(false);

    const versions = JSON.parse(readFileSync(resolve(extRoot, 'versions.json'), 'utf8')) as Record<
      string,
      string
    >;
    expect(versions[manifest.version]).toBe(manifest.minAppVersion);

    const pkg = JSON.parse(readFileSync(resolve(extRoot, 'package.json'), 'utf8')) as {
      main: string;
      dependencies: Record<string, string>;
    };
    expect(pkg.main).toBe('./dist/main.js');
    expect(pkg.dependencies).toEqual({});

    const css = readFileSync(resolve(extRoot, 'styles.css'), 'utf8');
    expect(css).toContain('.pf-obsidian-diagram');
    expect(css).toContain('.pf-obsidian-interactive');
  });
});
