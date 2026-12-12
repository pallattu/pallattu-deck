import { observeHostMarkdownFlows } from './host-adapter.js';

export {
  BROWSER_FLOW_LANGUAGES,
  FLOW_EXT_RENDERED_ATTR,
  detectHostTheme,
  extractHostFlowLanguage,
  findHostFlowBlocks,
  observeHostMarkdownFlows,
  renderHostMarkdownFlows,
} from './host-adapter.js';

declare global {
  interface Window {
    __PALLATTU_FLOW_EXT__?: {
      disconnect: () => void;
      refresh: () => void;
    };
  }
}

if (typeof window !== 'undefined' && typeof document !== 'undefined') {
  if (!window.__PALLATTU_FLOW_EXT__) {
    window.__PALLATTU_FLOW_EXT__ = observeHostMarkdownFlows(document);
  }
}
