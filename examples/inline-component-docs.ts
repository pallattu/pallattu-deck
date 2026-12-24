import { DOC_PAGES } from './docs-content.js';
import {
  DOC_TO_INLINE_TARGET_MAP,
  UI_DOC_TO_EXAMPLE_MAP,
  initInlineComponentDocsCore,
  type ComponentViewMode,
  type InlineComponentDocsController,
  type InlineDocTarget,
} from './inline-docs-core.js';
import type { FrameworkTargetId } from './product-framework-docs.js';

export {
  DOC_TO_INLINE_TARGET_MAP,
  UI_DOC_TO_EXAMPLE_MAP,
  type ComponentViewMode,
  type InlineComponentDocsController,
  type InlineDocTarget,
};

export function initInlineComponentDocs(options: {
  onOpenDoc: (docId: string) => void;
  onOpenExample: (tab: string, targetId: string, label?: string) => void;
  onFrameworkChange?: (framework: FrameworkTargetId, installCmd: string) => void;
}): InlineComponentDocsController {
  return initInlineComponentDocsCore({
    pages: DOC_PAGES,
    ...options,
  });
}
