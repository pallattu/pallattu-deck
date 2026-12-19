import type { DeckDensity, DeckThemeTokens } from '@pallattu/deck';
import { DOC_PAGES, type DocPage } from './docs-content.js';
import type { DocSection } from './docs-types.js';
import { mountThemeBuilder } from './theme-builder.js';

export interface SearchEntry {
  id: string;
  title: string;
  subtitle: string;
  kind: 'Doc' | 'API' | 'Demo';
  keywords: string;
  onSelect: () => void;
}

export interface DocsControllerOptions {
  container: HTMLElement;
  onNavigateDoc: (docId: string) => void;
  onApplyCustomTheme?: (tokens: DeckThemeTokens, density: DeckDensity) => void;
}

export class DocsController {
  private container: HTMLElement;
  private onNavigateDoc: (docId: string) => void;
  private onApplyCustomTheme?: (tokens: DeckThemeTokens, density: DeckDensity) => void;
  private activeDocId = DOC_PAGES[0]!.id;
  private cleanupThemeBuilder: (() => void) | null = null;

  constructor(options: DocsControllerOptions) {
    this.container = options.container;
    this.onNavigateDoc = options.onNavigateDoc;
    this.onApplyCustomTheme = options.onApplyCustomTheme;
  }

  getActiveDocId(): string {
    return this.activeDocId;
  }

  renderDoc(docId: string): DocPage {
    const idx = Math.max(
      0,
      DOC_PAGES.findIndex((p) => p.id === docId)
    );
    const page = DOC_PAGES[idx]!;
    this.activeDocId = page.id;

    if (this.cleanupThemeBuilder) {
      this.cleanupThemeBuilder();
      this.cleanupThemeBuilder = null;
    }

    this.container.innerHTML = '';

    const layout = document.createElement('div');
    layout.className = 'docs-layout';

    const article = document.createElement('article');
    article.className = 'docs-article';
    article.dataset.docId = page.id;

    const header = document.createElement('header');
    header.className = 'docs-header';
    const crumbTrail = page.parentTitle
      ? `<span>Docs</span><span>/</span><span>${escapeHtml(page.parentTitle)}</span><span>/</span><strong>${escapeHtml(page.title)}</strong>`
      : `<span>Docs</span><span>/</span><span>${escapeHtml(page.category)}</span><span>/</span><strong>${escapeHtml(page.title)}</strong>`;
    const metaHtml = renderDocHeaderMeta(page);
    header.innerHTML = `
      <div class="docs-breadcrumb">
        ${crumbTrail}
      </div>
      <h2>${escapeHtml(page.title)}</h2>
      <p class="docs-summary">${escapeHtml(page.summary)}</p>
      ${metaHtml}
    `;
    article.appendChild(header);

    const { fragment, pendingThemeBuilderHost } = renderDocSections(page);
    article.appendChild(fragment);

    // Prev / Next footer
    const footer = document.createElement('nav');
    footer.className = 'docs-pager';
    footer.setAttribute('aria-label', 'Documentation pagination');

    const prevPage = idx > 0 ? DOC_PAGES[idx - 1] : null;
    const nextPage = idx < DOC_PAGES.length - 1 ? DOC_PAGES[idx + 1] : null;

    if (prevPage) {
      const prevBtn = document.createElement('button');
      prevBtn.type = 'button';
      prevBtn.className = 'demo-btn';
      prevBtn.textContent = `← ${prevPage.title}`;
      prevBtn.addEventListener('click', () => this.onNavigateDoc(prevPage.id));
      footer.appendChild(prevBtn);
    } else {
      footer.appendChild(document.createElement('span'));
    }

    if (nextPage) {
      const nextBtn = document.createElement('button');
      nextBtn.type = 'button';
      nextBtn.className = 'demo-btn primary';
      nextBtn.textContent = `${nextPage.title} →`;
      nextBtn.addEventListener('click', () => this.onNavigateDoc(nextPage.id));
      footer.appendChild(nextBtn);
    }

    article.appendChild(footer);

    const toc = document.createElement('aside');
    toc.className = 'docs-toc';
    toc.setAttribute('aria-label', 'On this page');
    const tocTitle = document.createElement('div');
    tocTitle.className = 'docs-toc-title';
    tocTitle.textContent = 'On This Page';
    toc.appendChild(tocTitle);
    for (const sec of page.sections) {
      const tocBtn = document.createElement('button');
      tocBtn.type = 'button';
      tocBtn.className = 'docs-toc-link';
      tocBtn.textContent = sec.heading;
      tocBtn.addEventListener('click', () => {
        document.getElementById(`doc-sec-${sec.id}`)?.scrollIntoView({
          behavior: 'smooth',
          block: 'start',
        });
      });
      toc.appendChild(tocBtn);
    }

    layout.append(article, toc);
    this.container.appendChild(layout);
    if (pendingThemeBuilderHost) {
      this.cleanupThemeBuilder = mountThemeBuilder(pendingThemeBuilderHost, {
        onApplyToSite: this.onApplyCustomTheme,
      });
    }
    return page;
  }
}

export async function copyTextToClipboard(text: string): Promise<boolean> {
  if (typeof navigator === 'undefined' || !navigator.clipboard?.writeText) {
    return false;
  }
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    return false;
  }
}

export async function copyTextWithFeedback(
  target: HTMLElement | null,
  text: string,
  options?: {
    defaultLabel?: string;
    successLabel?: string;
    failureLabel?: string;
    durationMs?: number;
  }
): Promise<boolean> {
  if (!target) return false;
  const defaultLabel = options?.defaultLabel ?? target.textContent ?? 'Copy';
  const successLabel = options?.successLabel ?? 'Copied!';
  const failureLabel = options?.failureLabel ?? 'Copy failed';
  const durationMs = options?.durationMs ?? 1500;
  const ok = await copyTextToClipboard(text);
  target.textContent = ok ? successLabel : failureLabel;
  target.dataset.copyStatus = ok ? 'ok' : 'error';
  if (!ok) {
    target.setAttribute('title', 'Clipboard write failed. Select the text and copy manually.');
  } else {
    target.removeAttribute('title');
  }
  window.setTimeout(() => {
    target.textContent = defaultLabel;
    delete target.dataset.copyStatus;
  }, durationMs);
  return ok;
}

export function focusAndHighlightTarget(target: HTMLElement | null): void {
  if (!target) return;
  target.scrollIntoView({ behavior: 'smooth', block: 'start' });
  if (!target.hasAttribute('tabindex')) {
    target.setAttribute('tabindex', '-1');
  }
  target.focus({ preventScroll: true });
  target.classList.remove('qs-target-highlight');
  // Force reflow so repeat jumps replay the highlight
  void target.offsetWidth;
  target.classList.add('qs-target-highlight');
  window.setTimeout(() => {
    target.classList.remove('qs-target-highlight');
  }, 1800);
}

export function initQuickSearch(options: {
  dialog: HTMLDialogElement;
  input: HTMLInputElement;
  list: HTMLElement;
  triggerBtn: HTMLElement | null;
  entries: SearchEntry[];
}): void {
  const { dialog, input, list, triggerBtn, entries } = options;
  const DEFAULT_LIMIT = 12;
  let filtered: SearchEntry[] = entries;
  let activeIndex = 0;
  let displayLimit = DEFAULT_LIMIT;
  let selectedEntry = false;

  function scoreEntry(entry: SearchEntry, q: string): number {
    const title = entry.title.toLowerCase();
    if (title === q) return 4;
    if (title.startsWith(q)) return 3;
    if (title.includes(q)) return 2;
    if (entry.keywords.toLowerCase().includes(q)) return 1;
    return 0;
  }

  function updateActiveDescendant(): void {
    const visibleCount = Math.min(filtered.length, displayLimit);
    if (visibleCount === 0 || activeIndex < 0 || activeIndex >= visibleCount) {
      input.removeAttribute('aria-activedescendant');
      return;
    }
    const activeId = `qs-option-${activeIndex}`;
    input.setAttribute('aria-activedescendant', activeId);
    const activeEl = document.getElementById(activeId);
    if (activeEl && typeof activeEl.scrollIntoView === 'function') {
      activeEl.scrollIntoView({ block: 'nearest' });
    }
  }

  function renderResults(): void {
    list.innerHTML = '';
    if (filtered.length === 0) {
      const empty = document.createElement('div');
      empty.className = 'qs-empty';
      empty.textContent = 'No matching docs, APIs, or demos.';
      list.appendChild(empty);
      input.removeAttribute('aria-activedescendant');
      return;
    }

    const visibleItems = filtered.slice(0, displayLimit);
    const meta = document.createElement('div');
    meta.className = 'qs-meta';
    meta.setAttribute('aria-live', 'polite');
    meta.textContent =
      visibleItems.length < filtered.length
        ? `Showing ${visibleItems.length} of ${filtered.length} matches`
        : `${filtered.length} ${filtered.length === 1 ? 'match' : 'matches'}`;
    list.appendChild(meta);

    visibleItems.forEach((entry, idx) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.id = `qs-option-${idx}`;
      btn.className = `qs-item${idx === activeIndex ? ' active' : ''}`;
      btn.setAttribute('role', 'option');
      btn.setAttribute('aria-selected', String(idx === activeIndex));
      btn.innerHTML = `
        <span class="qs-badge qs-badge-${entry.kind.toLowerCase()}">${entry.kind}</span>
        <span class="qs-text">
          <span class="qs-title">${escapeHtml(entry.title)}</span>
          <span class="qs-sub">${escapeHtml(entry.subtitle)}</span>
        </span>
      `;
      btn.addEventListener('click', () => {
        selectedEntry = true;
        dialog.close();
        entry.onSelect();
      });
      list.appendChild(btn);
    });

    if (filtered.length > visibleItems.length) {
      const moreBtn = document.createElement('button');
      moreBtn.type = 'button';
      moreBtn.className = 'qs-show-all';
      moreBtn.textContent = `Show all ${filtered.length} matches`;
      moreBtn.addEventListener('click', () => {
        displayLimit = filtered.length;
        renderResults();
        input.focus();
      });
      list.appendChild(moreBtn);
    }

    updateActiveDescendant();
  }

  function updateFilter(): void {
    const q = input.value.trim().toLowerCase();
    displayLimit = DEFAULT_LIMIT;
    if (!q) {
      filtered = entries;
    } else {
      filtered = entries
        .filter(
          (e) =>
            e.title.toLowerCase().includes(q) ||
            e.subtitle.toLowerCase().includes(q) ||
            e.keywords.toLowerCase().includes(q)
        )
        .sort((a, b) => scoreEntry(b, q) - scoreEntry(a, q));
    }
    activeIndex = 0;
    renderResults();
  }

  function openSearch(): void {
    selectedEntry = false;
    if (!dialog.open) {
      dialog.showModal();
    }
    input.setAttribute('aria-expanded', 'true');
    input.value = '';
    updateFilter();
    requestAnimationFrame(() => input.focus());
  }

  dialog.addEventListener('close', () => {
    input.setAttribute('aria-expanded', 'false');
    input.removeAttribute('aria-activedescendant');
    if (!selectedEntry) {
      triggerBtn?.focus();
    }
    selectedEntry = false;
  });

  triggerBtn?.addEventListener('click', openSearch);

  document.addEventListener('keydown', (ev) => {
    if ((ev.metaKey || ev.ctrlKey) && ev.key.toLowerCase() === 'k') {
      ev.preventDefault();
      if (dialog.open) {
        dialog.close();
      } else {
        openSearch();
      }
    }
  });

  input.addEventListener('input', updateFilter);

  input.addEventListener('keydown', (ev) => {
    if (ev.key === 'Escape') {
      ev.preventDefault();
      dialog.close();
      return;
    }
    const visibleCount = Math.min(filtered.length, displayLimit);
    if (visibleCount === 0) return;
    if (ev.key === 'ArrowDown') {
      ev.preventDefault();
      activeIndex = (activeIndex + 1) % visibleCount;
      renderResults();
    } else if (ev.key === 'ArrowUp') {
      ev.preventDefault();
      activeIndex = (activeIndex - 1 + visibleCount) % visibleCount;
      renderResults();
    } else if (ev.key === 'Enter') {
      ev.preventDefault();
      const chosen = filtered[activeIndex];
      if (chosen) {
        selectedEntry = true;
        dialog.close();
        chosen.onSelect();
      }
    }
  });

  dialog.addEventListener('click', (ev) => {
    if (ev.target === dialog) {
      dialog.close();
    }
  });
}

export function renderDocHeaderMeta(page: DocPage): string {
  const highlightsHtml =
    page.highlights && page.highlights.length > 0
      ? `<div class="docs-highlights">${page.highlights
          .map((item) => `<span class="docs-pill">${escapeHtml(item)}</span>`)
          .join('')}</div>`
      : '';
  const takeawaysHtml =
    page.takeaways && page.takeaways.length > 0
      ? `<ul class="docs-takeaways" aria-label="Key takeaways">${page.takeaways
          .map((note) => `<li>${escapeHtml(note)}</li>`)
          .join('')}</ul>`
      : '';
  return `${highlightsHtml}${takeawaysHtml}`;
}

export function renderDocSections(
  page: DocPage,
  options?: {
    headingTag?: 'h3' | 'h4';
    idPrefix?: string;
    sectionFilter?: (section: DocSection) => boolean;
  }
): { fragment: DocumentFragment; pendingThemeBuilderHost: HTMLElement | null } {
  const headingTag = options?.headingTag ?? 'h3';
  const idPrefix = options?.idPrefix ?? 'doc-sec-';
  const fragment = document.createDocumentFragment();
  let pendingThemeBuilderHost: HTMLElement | null = null;

  for (const sec of page.sections) {
    if (options?.sectionFilter && !options.sectionFilter(sec)) continue;
    const sectionEl = document.createElement('section');
    sectionEl.className = 'docs-section';
    sectionEl.id = `${idPrefix}${sec.id}`;

    const headingEl = document.createElement(headingTag);
    headingEl.textContent = sec.heading;
    sectionEl.appendChild(headingEl);

    for (const pText of sec.paragraphs ?? []) {
      const p = document.createElement('p');
      p.textContent = pText;
      sectionEl.appendChild(p);
    }

    if (sec.mountThemeBuilder) {
      const builderHost = document.createElement('div');
      builderHost.id = 'docs-theme-builder-host';
      sectionEl.appendChild(builderHost);
      pendingThemeBuilderHost = builderHost;
    }

    if (sec.codeTabs && sec.codeTabs.length > 0) {
      const tabs = sec.codeTabs;
      let activeTabIndex = 0;

      const codeWrap = document.createElement('div');
      codeWrap.className = 'docs-code-block';

      const bar = document.createElement('div');
      bar.className = 'docs-code-bar';

      const tabStrip = document.createElement('div');
      tabStrip.className = 'docs-code-tabs';
      tabStrip.setAttribute('role', 'tablist');

      const pre = document.createElement('pre');
      const code = document.createElement('code');
      code.textContent = tabs[0]!.content;
      pre.appendChild(code);

      const tabButtons: HTMLButtonElement[] = [];
      tabs.forEach((tab, tabIdx) => {
        const tabBtn = document.createElement('button');
        tabBtn.type = 'button';
        tabBtn.className = `docs-code-tab${tabIdx === 0 ? ' active' : ''}`;
        tabBtn.setAttribute('role', 'tab');
        tabBtn.setAttribute('aria-selected', String(tabIdx === 0));
        tabBtn.textContent = tab.label;
        tabBtn.addEventListener('click', () => {
          activeTabIndex = tabIdx;
          code.textContent = tab.content;
          tabButtons.forEach((b, bi) => {
            b.classList.toggle('active', bi === tabIdx);
            b.setAttribute('aria-selected', String(bi === tabIdx));
          });
        });
        tabButtons.push(tabBtn);
        tabStrip.appendChild(tabBtn);
      });

      const copyBtn = document.createElement('button');
      copyBtn.type = 'button';
      copyBtn.className = 'demo-btn';
      copyBtn.textContent = 'Copy';
      copyBtn.addEventListener('click', async () => {
        const snippet = tabs[activeTabIndex]?.content ?? '';
        await copyTextWithFeedback(copyBtn, snippet, { defaultLabel: 'Copy', durationMs: 1400 });
      });

      bar.append(tabStrip, copyBtn);
      codeWrap.append(bar, pre);
      sectionEl.appendChild(codeWrap);
    } else if (sec.code) {
      const codeWrap = document.createElement('div');
      codeWrap.className = 'docs-code-block';

      const bar = document.createElement('div');
      bar.className = 'docs-code-bar';
      const label = document.createElement('span');
      label.textContent = sec.code.label;
      const copyBtn = document.createElement('button');
      copyBtn.type = 'button';
      copyBtn.className = 'demo-btn';
      copyBtn.textContent = 'Copy';
      const snippet = sec.code.content;
      copyBtn.addEventListener('click', async () => {
        await copyTextWithFeedback(copyBtn, snippet, { defaultLabel: 'Copy', durationMs: 1400 });
      });
      bar.append(label, copyBtn);

      const pre = document.createElement('pre');
      const code = document.createElement('code');
      code.textContent = sec.code.content;
      pre.appendChild(code);

      codeWrap.append(bar, pre);
      sectionEl.appendChild(codeWrap);
    }

    if (sec.apiRows && sec.apiRows.length > 0) {
      const tableWrap = document.createElement('div');
      tableWrap.className = 'docs-table-wrap';
      const table = document.createElement('table');
      table.className = 'docs-table';
      table.innerHTML = `
        <thead>
          <tr>
            <th>Property / Method</th>
            <th>Type</th>
            <th>Description</th>
          </tr>
        </thead>
        <tbody>
          ${sec.apiRows
            .map((r) => {
              const typeLabel =
                r.type ?? (r as unknown as { signature?: string }).signature ?? '';
              return `<tr>
            <td><code>${escapeHtml(r.name)}</code></td>
            <td><code class="docs-type">${escapeHtml(typeLabel)}</code></td>
            <td>${escapeHtml(r.description)}</td>
          </tr>`;
            })
            .join('')}
        </tbody>
      `;
      tableWrap.appendChild(table);
      sectionEl.appendChild(tableWrap);
    }

    if (sec.table) {
      const tableWrap = document.createElement('div');
      tableWrap.className = 'docs-table-wrap';
      const table = document.createElement('table');
      table.className = 'docs-table';
      table.innerHTML = `
        <thead>
          <tr>${sec.table.headers.map((h) => `<th>${escapeHtml(h)}</th>`).join('')}</tr>
        </thead>
        <tbody>
          ${sec.table.rows
            .map(
              (row) =>
                `<tr>${row.map((cell, ci) => `<td>${ci === 0 ? `<code>${escapeHtml(cell)}</code>` : renderCellWithLinks(cell)}</td>`).join('')}</tr>`
            )
            .join('')}
        </tbody>
      `;
      tableWrap.appendChild(table);
      sectionEl.appendChild(tableWrap);
    }

    fragment.appendChild(sectionEl);
  }

  return { fragment, pendingThemeBuilderHost };
}

function escapeHtml(text: string | undefined | null): string {
  return String(text ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function renderCellWithLinks(text: string): string {
  const escaped = escapeHtml(text);
  return escaped.replace(
    /\[([^\]]+)\]\((#(?:docs|example)\/[a-zA-Z0-9_-]+)\)/g,
    '<a href="$2" style="color:var(--accent);text-decoration:underline;">$1</a>'
  );
}
