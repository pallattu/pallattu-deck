import {
  DEFAULT_FLOW_FENCE_LANGUAGES,
  isFlowFenceLanguage,
  renderFlowBlockToSvg,
} from '@pallattu/flow/markdown';

export const FLOW_EXT_RENDERED_ATTR = 'data-pf-browser-rendered';
export const BROWSER_FLOW_LANGUAGES: readonly string[] = [...DEFAULT_FLOW_FENCE_LANGUAGES];

export interface HostFlowBlockMatch {
  language: string;
  source: string;
  hostElement: HTMLElement;
}

export interface BrowserFlowRenderOptions {
  languages?: readonly string[];
  theme?: 'auto' | 'light' | 'dark';
  padding?: number;
}

export interface BrowserFlowInstance {
  render: (host: HostFlowBlockMatch) => void;
  setTheme: (theme: 'light' | 'dark') => void;
  destroy: () => void;
}

export interface BrowserFlowRenderResult {
  renderedCount: number;
  errors: Array<{ source: string; message: string }>;
  setTheme: (theme: 'light' | 'dark') => void;
  destroy: () => void;
}

export function detectHostTheme(doc: Document): 'light' | 'dark' {
  const html = doc.documentElement;
  const body = doc.body;
  const colorMode = html?.getAttribute('data-color-mode')?.toLowerCase();
  if (colorMode === 'dark') return 'dark';
  if (colorMode === 'light') return 'light';

  if (
    html?.classList?.contains('gl-dark') ||
    html?.getAttribute('data-theme') === 'dark' ||
    body?.getAttribute('data-theme') === 'dark' ||
    body?.classList?.contains('dark')
  ) {
    return 'dark';
  }

  const win = doc.defaultView;
  if (win && typeof win.matchMedia === 'function') {
    if (colorMode === 'auto' || !colorMode) {
      if (win.matchMedia('(prefers-color-scheme: dark)').matches) {
        return 'dark';
      }
    }
  }
  return 'light';
}

function readLangFromClassList(el: Element | null): string | null {
  if (!el) return null;
  const rawClass = el.getAttribute('class') ?? '';
  for (const token of rawClass.split(/\s+/)) {
    const trimmed = token.trim();
    if (!trimmed) continue;
    if (trimmed.startsWith('language-')) return trimmed.slice('language-'.length);
    if (trimmed.startsWith('lang-')) return trimmed.slice('lang-'.length);
    if (trimmed.startsWith('highlight-source-')) return trimmed.slice('highlight-source-'.length);
  }
  return null;
}

export function extractHostFlowLanguage(el: Element): string | null {
  const preLang = el.getAttribute('lang') ?? el.getAttribute('data-canonical-lang');
  if (preLang) return preLang.trim().toLowerCase();

  const directClass = readLangFromClassList(el);
  if (directClass) return directClass.toLowerCase();

  const codeEl = el.tagName === 'CODE' ? el : el.querySelector?.('code');
  if (codeEl) {
    const codeLang = readLangFromClassList(codeEl) ?? codeEl.getAttribute('data-lang');
    if (codeLang) return codeLang.trim().toLowerCase();
  }

  const parent = el.parentElement;
  if (parent) {
    const parentLang = readLangFromClassList(parent);
    if (parentLang) return parentLang.toLowerCase();
  }

  return null;
}

function isElementLike(node: unknown): node is HTMLElement {
  if (!node || typeof node !== 'object') return false;
  if (typeof HTMLElement !== 'undefined') return node instanceof HTMLElement;
  return 'tagName' in node && 'getAttribute' in node;
}

function resolveHostContainer(el: HTMLElement): HTMLElement {
  const highlightWrapper = el.closest?.('div.highlight');
  if (isElementLike(highlightWrapper)) {
    return highlightWrapper;
  }
  if (el.tagName === 'CODE' && el.parentElement?.tagName === 'PRE') {
    const pre = el.parentElement;
    const preWrap = pre.closest?.('div.highlight');
    if (isElementLike(preWrap)) return preWrap;
    return pre;
  }
  return el;
}

function extractBlockSource(container: HTMLElement, triggerEl: HTMLElement): string {
  if (triggerEl.tagName === 'CODE') {
    return triggerEl.textContent ?? '';
  }
  const code = container.querySelector?.('code');
  if (code) return code.textContent ?? '';
  const pre = container.tagName === 'PRE' ? container : container.querySelector?.('pre');
  if (pre) return pre.textContent ?? '';
  return container.textContent ?? '';
}

export function findHostFlowBlocks(
  root: ParentNode,
  languages: readonly string[] = BROWSER_FLOW_LANGUAGES
): HostFlowBlockMatch[] {
  const candidates: Element[] = [];
  if (typeof root.querySelectorAll === 'function') {
    for (const el of root.querySelectorAll('pre, pre > code, div.highlight')) {
      candidates.push(el);
    }
  }

  const seenContainers = new Set<HTMLElement>();
  const matches: HostFlowBlockMatch[] = [];

  for (const el of candidates) {
    if (!isElementLike(el)) continue;
    const lang = extractHostFlowLanguage(el);
    if (!lang || !isFlowFenceLanguage(lang, languages)) continue;

    const hostElement = resolveHostContainer(el);
    if (seenContainers.has(hostElement)) continue;
    if (hostElement.getAttribute(FLOW_EXT_RENDERED_ATTR) === 'true') continue;

    const source = extractBlockSource(hostElement, el).replace(/\r\n/g, '\n').trimEnd();
    if (!source.trim()) continue;

    seenContainers.add(hostElement);
    matches.push({ language: lang, source, hostElement });
  }

  return matches;
}

function mountSvgContent(doc: Document, container: HTMLElement, svgMarkup: string): void {
  if (typeof DOMParser !== 'undefined') {
    const parsed = new DOMParser().parseFromString(svgMarkup, 'image/svg+xml');
    const rootEl = parsed.documentElement;
    if (rootEl && rootEl.tagName.toLowerCase() === 'svg') {
      const imported = doc.importNode(rootEl, true);
      container.replaceChildren(imported);
      return;
    }
  }
  container.innerHTML = svgMarkup;
}

let browserFlowSvgIdCounter = 0;

interface TrackedBrowserFlowEntry {
  hostElement: HTMLElement;
  figure: HTMLElement;
  svgHost: HTMLElement;
  language: string;
  source: string;
  idPrefix: string;
  showSource: boolean;
  diagramBtn: HTMLButtonElement;
  sourceBtn: HTMLButtonElement;
}

function extractHostContainerSource(container: HTMLElement): string {
  const code = container.querySelector?.('code');
  if (code) return code.textContent ?? '';
  const pre = container.tagName === 'PRE' ? container : container.querySelector?.('pre');
  if (pre) return pre.textContent ?? '';
  return container.textContent ?? '';
}

function isInsideExtDiagram(node: Node | null): boolean {
  let cur: Node | null = node;
  while (cur) {
    if (isElementLike(cur) && cur.classList?.contains('pf-ext-diagram')) {
      return true;
    }
    cur = cur.parentNode;
  }
  return false;
}

export function renderHostMarkdownFlows(
  root: ParentNode,
  options: BrowserFlowRenderOptions = {}
): BrowserFlowRenderResult {
  const languages = options.languages ?? BROWSER_FLOW_LANGUAGES;
  const padding = options.padding ?? 28;
  const doc =
    'ownerDocument' in root && root.ownerDocument
      ? root.ownerDocument
      : (root as Document);

  let activeTheme: 'light' | 'dark' =
    options.theme === 'light' || options.theme === 'dark'
      ? options.theme
      : detectHostTheme(doc);

  const matches = findHostFlowBlocks(root, languages);
  const errors: Array<{ source: string; message: string }> = [];
  const entries: TrackedBrowserFlowEntry[] = [];

  const renderEntry = (entry: TrackedBrowserFlowEntry): void => {
    entry.figure.dataset.pfExtTheme = activeTheme;
    if (entry.showSource) {
      entry.svgHost.hidden = true;
      entry.hostElement.hidden = false;
      entry.hostElement.classList.remove('pf-ext-source-hidden');
      entry.diagramBtn.setAttribute('aria-pressed', 'false');
      entry.sourceBtn.setAttribute('aria-pressed', 'true');
      return;
    }

    entry.hostElement.hidden = true;
    entry.hostElement.classList.add('pf-ext-source-hidden');
    entry.svgHost.hidden = false;
    entry.diagramBtn.setAttribute('aria-pressed', 'true');
    entry.sourceBtn.setAttribute('aria-pressed', 'false');

    try {
      const svg = renderFlowBlockToSvg(entry.source, {
        theme: activeTheme,
        padding,
        idPrefix: entry.idPrefix,
        format: entry.language === 'pallattu-flow-json' ? 'json' : 'auto',
      });
      mountSvgContent(doc, entry.svgHost, svg);
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      errors.push({ source: entry.source, message: msg });
      const errBox = doc.createElement('div');
      errBox.className = 'pf-ext-error';
      errBox.setAttribute('role', 'alert');
      errBox.textContent = `Pallattu Flow render error: ${msg}`;
      entry.svgHost.replaceChildren(errBox);
    }
  };

  const mountMatch = (match: HostFlowBlockMatch): void => {
    const figure = doc.createElement('figure');
    figure.className = 'pf-ext-diagram';
    figure.dataset.pfExtTheme = activeTheme;

    const bar = doc.createElement('div');
    bar.className = 'pf-ext-bar';

    const title = doc.createElement('span');
    title.className = 'pf-ext-title';
    title.textContent = `Pallattu Flow (${match.language})`;
    bar.appendChild(title);

    const actions = doc.createElement('div');
    actions.className = 'pf-ext-actions';

    const diagramBtn = doc.createElement('button');
    diagramBtn.type = 'button';
    diagramBtn.className = 'pf-ext-btn';
    diagramBtn.textContent = 'Diagram';
    diagramBtn.setAttribute('aria-pressed', 'true');

    const sourceBtn = doc.createElement('button');
    sourceBtn.type = 'button';
    sourceBtn.className = 'pf-ext-btn';
    sourceBtn.textContent = 'Source';
    sourceBtn.setAttribute('aria-pressed', 'false');

    actions.appendChild(diagramBtn);
    actions.appendChild(sourceBtn);
    bar.appendChild(actions);

    const svgHost = doc.createElement('div');
    svgHost.className = 'pf-ext-svg';

    figure.appendChild(bar);
    figure.appendChild(svgHost);

    const entry: TrackedBrowserFlowEntry = {
      hostElement: match.hostElement,
      figure,
      svgHost,
      language: match.language,
      source: match.source,
      idPrefix: `pf-ext-${++browserFlowSvgIdCounter}-`,
      showSource: false,
      diagramBtn,
      sourceBtn,
    };

    diagramBtn.addEventListener('click', () => {
      entry.showSource = false;
      renderEntry(entry);
    });
    sourceBtn.addEventListener('click', () => {
      entry.showSource = true;
      renderEntry(entry);
    });

    match.hostElement.setAttribute(FLOW_EXT_RENDERED_ATTR, 'true');
    match.hostElement.parentElement?.insertBefore(figure, match.hostElement.nextSibling);
    renderEntry(entry);
    entries.push(entry);
  };

  for (const match of matches) {
    mountMatch(match);
  }

  return {
    renderedCount: entries.length,
    errors,
    setTheme(theme: 'light' | 'dark'): void {
      if (options.theme === 'light' || options.theme === 'dark') {
        activeTheme = options.theme;
      } else {
        activeTheme = theme;
      }
      for (const entry of entries) {
        renderEntry(entry);
      }
    },
    destroy(): void {
      for (const entry of entries) {
        entry.hostElement.hidden = false;
        entry.hostElement.classList.remove('pf-ext-source-hidden');
        entry.hostElement.removeAttribute(FLOW_EXT_RENDERED_ATTR);
        entry.figure.remove();
      }
      entries.length = 0;
    },
  };
}

export function observeHostMarkdownFlows(
  doc: Document,
  options: BrowserFlowRenderOptions = {}
): { disconnect: () => void; refresh: () => void } {
  const languages = options.languages ?? BROWSER_FLOW_LANGUAGES;
  const padding = options.padding ?? 28;
  const root: ParentNode = doc.body ?? doc;
  let activeTheme: 'light' | 'dark' =
    options.theme === 'light' || options.theme === 'dark'
      ? options.theme
      : detectHostTheme(doc);
  const entries: TrackedBrowserFlowEntry[] = [];
  let timer: ReturnType<typeof setTimeout> | null = null;
  let disconnected = false;

  const renderEntry = (entry: TrackedBrowserFlowEntry): void => {
    entry.figure.dataset.pfExtTheme = activeTheme;
    if (entry.showSource) {
      entry.svgHost.hidden = true;
      entry.hostElement.hidden = false;
      entry.hostElement.classList.remove('pf-ext-source-hidden');
      entry.diagramBtn.setAttribute('aria-pressed', 'false');
      entry.sourceBtn.setAttribute('aria-pressed', 'true');
      return;
    }

    entry.hostElement.hidden = true;
    entry.hostElement.classList.add('pf-ext-source-hidden');
    entry.svgHost.hidden = false;
    entry.diagramBtn.setAttribute('aria-pressed', 'true');
    entry.sourceBtn.setAttribute('aria-pressed', 'false');

    try {
      const svg = renderFlowBlockToSvg(entry.source, {
        theme: activeTheme,
        padding,
        idPrefix: entry.idPrefix,
        format: entry.language === 'pallattu-flow-json' ? 'json' : 'auto',
      });
      mountSvgContent(doc, entry.svgHost, svg);
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      const errBox = doc.createElement('div');
      errBox.className = 'pf-ext-error';
      errBox.setAttribute('role', 'alert');
      errBox.textContent = `Pallattu Flow render error: ${msg}`;
      entry.svgHost.replaceChildren(errBox);
    }
  };

  const disposeEntry = (entry: TrackedBrowserFlowEntry): void => {
    entry.hostElement.hidden = false;
    entry.hostElement.classList.remove('pf-ext-source-hidden');
    entry.hostElement.removeAttribute(FLOW_EXT_RENDERED_ATTR);
    entry.figure.remove();
  };

  const refresh = (): void => {
    if (disconnected) return;

    // 1. Dispose detached or emptied entries and refresh entries whose source text changed.
    for (let i = entries.length - 1; i >= 0; i--) {
      const entry = entries[i]!;
      if (!entry.hostElement.isConnected) {
        disposeEntry(entry);
        entries.splice(i, 1);
        continue;
      }
      const nextSource = extractHostContainerSource(entry.hostElement).replace(/\r\n/g, '\n').trimEnd();
      if (!nextSource.trim()) {
        disposeEntry(entry);
        entries.splice(i, 1);
        continue;
      }
      if (nextSource !== entry.source) {
        entry.source = nextSource;
        renderEntry(entry);
      }
    }

    // 2. Mount newly discovered unrendered blocks.
    const existingHosts = new Set(entries.map((e) => e.hostElement));
    const matches = findHostFlowBlocks(root, languages);
    for (const match of matches) {
      if (existingHosts.has(match.hostElement)) continue;

      const figure = doc.createElement('figure');
      figure.className = 'pf-ext-diagram';
      figure.dataset.pfExtTheme = activeTheme;

      const bar = doc.createElement('div');
      bar.className = 'pf-ext-bar';

      const title = doc.createElement('span');
      title.className = 'pf-ext-title';
      title.textContent = `Pallattu Flow (${match.language})`;
      bar.appendChild(title);

      const actions = doc.createElement('div');
      actions.className = 'pf-ext-actions';

      const diagramBtn = doc.createElement('button');
      diagramBtn.type = 'button';
      diagramBtn.className = 'pf-ext-btn';
      diagramBtn.textContent = 'Diagram';
      diagramBtn.setAttribute('aria-pressed', 'true');

      const sourceBtn = doc.createElement('button');
      sourceBtn.type = 'button';
      sourceBtn.className = 'pf-ext-btn';
      sourceBtn.textContent = 'Source';
      sourceBtn.setAttribute('aria-pressed', 'false');

      actions.appendChild(diagramBtn);
      actions.appendChild(sourceBtn);
      bar.appendChild(actions);

      const svgHost = doc.createElement('div');
      svgHost.className = 'pf-ext-svg';

      figure.appendChild(bar);
      figure.appendChild(svgHost);

      const entry: TrackedBrowserFlowEntry = {
        hostElement: match.hostElement,
        figure,
        svgHost,
        language: match.language,
        source: match.source,
        idPrefix: `pf-ext-${++browserFlowSvgIdCounter}-`,
        showSource: false,
        diagramBtn,
        sourceBtn,
      };

      diagramBtn.addEventListener('click', () => {
        entry.showSource = false;
        renderEntry(entry);
      });
      sourceBtn.addEventListener('click', () => {
        entry.showSource = true;
        renderEntry(entry);
      });

      match.hostElement.setAttribute(FLOW_EXT_RENDERED_ATTR, 'true');
      match.hostElement.parentElement?.insertBefore(figure, match.hostElement.nextSibling);
      renderEntry(entry);
      entries.push(entry);
      existingHosts.add(match.hostElement);
    }
  };

  refresh();

  let bodyObserver: MutationObserver | null = null;
  let themeObserver: MutationObserver | null = null;

  const syncTheme = (): void => {
    if (disconnected) return;
    if (options.theme === 'light' || options.theme === 'dark') {
      return;
    }
    const nextTheme = detectHostTheme(doc);
    if (nextTheme === activeTheme) return;
    activeTheme = nextTheme;
    for (const entry of entries) {
      renderEntry(entry);
    }
  };

  if (typeof MutationObserver !== 'undefined' && doc.body) {
    bodyObserver = new MutationObserver((mutations) => {
      if (disconnected) return;
      const relevant = mutations.some((m) => {
        if (m.type === 'characterData') {
          return !isInsideExtDiagram(m.target);
        }
        if (m.addedNodes.length > 0 || m.removedNodes.length > 0) {
          return !isInsideExtDiagram(m.target);
        }
        return false;
      });
      if (!relevant) return;
      if (timer !== null) clearTimeout(timer);
      timer = setTimeout(() => {
        timer = null;
        refresh();
      }, 40);
    });
    bodyObserver.observe(doc.body, { childList: true, subtree: true, characterData: true });

    themeObserver = new MutationObserver(() => {
      syncTheme();
    });
    const themeFilter = ['data-color-mode', 'data-dark-theme', 'data-theme', 'class'];
    if (doc.documentElement) {
      themeObserver.observe(doc.documentElement, {
        attributes: true,
        attributeFilter: themeFilter,
      });
    }
    themeObserver.observe(doc.body, {
      attributes: true,
      attributeFilter: themeFilter,
    });
  }

  const mql = doc.defaultView?.matchMedia?.('(prefers-color-scheme: dark)');
  const onSchemeChange = (): void => syncTheme();
  mql?.addEventListener?.('change', onSchemeChange);

  return {
    refresh,
    disconnect(): void {
      if (disconnected) return;
      disconnected = true;
      if (timer !== null) {
        clearTimeout(timer);
        timer = null;
      }
      bodyObserver?.disconnect();
      themeObserver?.disconnect();
      mql?.removeEventListener?.('change', onSchemeChange);
      for (const entry of entries) {
        disposeEntry(entry);
      }
      entries.length = 0;
    },
  };
}
