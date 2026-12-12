import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  BROWSER_FLOW_LANGUAGES,
  FLOW_EXT_RENDERED_ATTR,
  detectHostTheme,
  extractHostFlowLanguage,
  findHostFlowBlocks,
} from '../src/host-adapter.js';

interface FakeNodeOpts {
  tagName: string;
  attrs?: Record<string, string>;
  classes?: string[];
  textContent?: string;
  children?: FakeEl[];
}

class FakeEl {
  readonly tagName: string;
  readonly attrs = new Map<string, string>();
  readonly classList: { contains: (name: string) => boolean };
  parentElement: FakeEl | null = null;
  children: FakeEl[] = [];
  private _text: string;

  constructor(opts: FakeNodeOpts) {
    this.tagName = opts.tagName.toUpperCase();
    for (const [k, v] of Object.entries(opts.attrs ?? {})) {
      this.attrs.set(k, v);
    }
    const cls = new Set(opts.classes ?? []);
    if (cls.size > 0 && !this.attrs.has('class')) {
      this.attrs.set('class', [...cls].join(' '));
    }
    this.classList = {
      contains: (name: string) => cls.has(name),
    };
    this._text = opts.textContent ?? '';
    for (const child of opts.children ?? []) {
      child.parentElement = this;
      this.children.push(child);
    }
  }

  getAttribute(name: string): string | null {
    return this.attrs.get(name) ?? null;
  }

  setAttribute(name: string, value: string): void {
    this.attrs.set(name, value);
  }

  get textContent(): string {
    if (this.children.length === 0) return this._text;
    return this._text + this.children.map((c) => c.textContent).join('');
  }

  querySelector(selector: string): FakeEl | null {
    const tag = selector.toUpperCase();
    for (const child of this.children) {
      if (child.tagName === tag) return child;
      const deep = child.querySelector(selector);
      if (deep) return deep;
    }
    return null;
  }

  querySelectorAll(selector: string): FakeEl[] {
    const results: FakeEl[] = [];
    const wantPre = selector.includes('pre');
    const wantCode = selector.includes('code');
    const wantHighlight = selector.includes('div.highlight');
    const walk = (el: FakeEl): void => {
      if (wantHighlight && el.tagName === 'DIV' && el.classList.contains('highlight')) {
        results.push(el);
      } else if (wantPre && el.tagName === 'PRE') {
        results.push(el);
      } else if (wantCode && el.tagName === 'CODE' && el.parentElement?.tagName === 'PRE') {
        results.push(el);
      }
      for (const ch of el.children) walk(ch);
    };
    for (const ch of this.children) walk(ch);
    return results;
  }

  closest(selector: string): FakeEl | null {
    if (selector === 'div.highlight') {
      let cur: FakeEl | null = this;
      while (cur) {
        if (cur.tagName === 'DIV' && cur.classList.contains('highlight')) return cur;
        cur = cur.parentElement;
      }
    }
    return null;
  }
}

describe('Pallattu Flow Browser Extension', () => {
  it('keeps Manifest V3 configuration permission-free and package runtime dependency-free', () => {
    const manifest = JSON.parse(
      readFileSync(resolve(__dirname, '../manifest.json'), 'utf8')
    ) as {
      manifest_version: number;
      permissions: string[];
      content_scripts: Array<{ matches: string[]; js: string[]; css: string[] }>;
    };
    const pkgJson = JSON.parse(
      readFileSync(resolve(__dirname, '../package.json'), 'utf8')
    ) as { dependencies: Record<string, string> };

    expect(manifest.manifest_version).toBe(3);
    expect(manifest.permissions).toEqual([]);
    expect(manifest.content_scripts[0]?.matches).toContain('https://github.com/*');
    expect(manifest.content_scripts[0]?.matches).toContain('https://gitlab.com/*');
    expect(pkgJson.dependencies).toEqual({});
    expect(BROWSER_FLOW_LANGUAGES).toEqual(['pallattu-flow', 'pflow', 'pallattu-flow-json']);
  });

  it('detects Git host color themes accurately', () => {
    const mkDoc = (htmlAttrs: Record<string, string>, htmlClasses: string[] = [], darkQuery = false) =>
      ({
        documentElement: new FakeEl({ tagName: 'html', attrs: htmlAttrs, classes: htmlClasses }),
        body: new FakeEl({ tagName: 'body' }),
        defaultView: {
          matchMedia: () => ({ matches: darkQuery }),
        },
      }) as unknown as Document;

    expect(detectHostTheme(mkDoc({ 'data-color-mode': 'dark' }))).toBe('dark');
    expect(detectHostTheme(mkDoc({ 'data-color-mode': 'light' }, [], true))).toBe('light');
    expect(detectHostTheme(mkDoc({ 'data-color-mode': 'auto' }, [], true))).toBe('dark');
    expect(detectHostTheme(mkDoc({}, ['gl-dark']))).toBe('dark');
    expect(detectHostTheme(mkDoc({ 'data-theme': 'dark' }))).toBe('dark');
    expect(detectHostTheme(mkDoc({}))).toBe('light');
  });

  it('extracts languages and deduplicates GitHub, GitLab, and generic Markdown code blocks', () => {
    const ghHighlight = new FakeEl({
      tagName: 'div',
      classes: ['highlight', 'highlight-source-pallattu-flow'],
      children: [
        new FakeEl({
          tagName: 'pre',
          children: [new FakeEl({ tagName: 'span', textContent: 'flow LR\na(App) --> b(DB)' })],
        }),
      ],
    });

    const glPre = new FakeEl({
      tagName: 'pre',
      attrs: { 'data-canonical-lang': 'pflow' },
      children: [
        new FakeEl({
          tagName: 'code',
          classes: ['language-pflow'],
          textContent: 'flow TB\nx(One) --> y(Two)',
        }),
      ],
    });

    const alreadyDone = new FakeEl({
      tagName: 'pre',
      attrs: { [FLOW_EXT_RENDERED_ATTR]: 'true' },
      children: [
        new FakeEl({
          tagName: 'code',
          classes: ['language-pallattu-flow'],
          textContent: 'flow LR\nm(1) --> n(2)',
        }),
      ],
    });

    const otherCode = new FakeEl({
      tagName: 'pre',
      children: [
        new FakeEl({
          tagName: 'code',
          classes: ['language-typescript'],
          textContent: 'export const x = 1;',
        }),
      ],
    });

    const container = new FakeEl({
      tagName: 'article',
      children: [ghHighlight, glPre, alreadyDone, otherCode],
    });

    expect(extractHostFlowLanguage(ghHighlight as unknown as Element)).toBe('pallattu-flow');
    const found = findHostFlowBlocks(container as unknown as ParentNode);
    expect(found).toHaveLength(2);
    expect(found[0]?.language).toBe('pallattu-flow');
    expect(found[0]?.hostElement).toBe(ghHighlight as unknown as HTMLElement);
    expect(found[0]?.source).toContain('a(App) --> b(DB)');
    expect(found[1]?.language).toBe('pflow');
    expect(found[1]?.hostElement).toBe(glPre as unknown as HTMLElement);
  });
});
