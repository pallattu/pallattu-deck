import type { DeckDensity, DeckThemeTokens } from '@pallattu/deck';
import { DOC_PAGES, type DocPage } from './docs-content.js';
import {
  StandaloneDocsController,
  copyTextToClipboard,
  copyTextWithFeedback,
  escapeHtml,
  focusAndHighlightTarget,
  initQuickSearch,
  renderDocHeaderMeta,
  renderDocSections,
  type SearchEntry,
} from './docs-render.js';
import { mountThemeBuilder } from './theme-builder.js';

export {
  copyTextToClipboard,
  copyTextWithFeedback,
  escapeHtml,
  focusAndHighlightTarget,
  initQuickSearch,
  renderDocHeaderMeta,
  renderDocSections,
  type SearchEntry,
};

export interface DocsControllerOptions {
  container: HTMLElement;
  onNavigateDoc: (docId: string) => void;
  onApplyCustomTheme?: (tokens: DeckThemeTokens, density: DeckDensity) => void;
}

export class DocsController {
  private inner: StandaloneDocsController;

  constructor(options: DocsControllerOptions) {
    this.inner = new StandaloneDocsController({
      container: options.container,
      pages: DOC_PAGES,
      onNavigateDoc: options.onNavigateDoc,
      mountExtraWidget: (host) =>
        mountThemeBuilder(host, {
          onApplyToSite: options.onApplyCustomTheme,
        }),
    });
  }

  getActiveDocId(): string {
    return this.inner.getActiveDocId();
  }

  renderDoc(docId: string): DocPage {
    return this.inner.renderDoc(docId);
  }
}
