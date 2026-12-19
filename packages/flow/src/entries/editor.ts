import { parseFlowDsl } from '../dsl-parser.js';
import { serializeFlowDsl } from '../dsl-serialize.js';
import { FlowEditor as BaseFlowEditor } from '../editor.js';
import type {
  FlowEditorDslAdapter,
  FlowEditorOptions,
} from '../editor-model.js';
import {
  FlowEditorElement as BaseFlowEditorElement,
  registerFlowEditorElement as registerBaseFlowEditorElement,
} from '../editor-web-component.js';
import type { FlowCoreConfig } from '../flow-registry.js';
import { ALL_FLOW_SPECIAL_RENDERERS } from '../flow-renderers.js';

export type {
  FlowCardinalityPreset,
  FlowDslSyncError,
  FlowDslSyncState,
  FlowEditorAttributes,
  FlowEditorDslAdapter,
  FlowEditorDslParseResult,
  FlowEditorMessages,
  FlowEditorOptions,
  FlowPaletteCategory,
  FlowPaletteItem,
  PallattuFlowEditorAttributes,
  PallattuFlowEditorOptions,
} from '../editor-model.js';

export {
  DEFAULT_FLOW_PALETTE_ITEMS,
  FLOW_CARDINALITY_PRESETS,
  FLOW_EDITOR_COLOR_SWATCHES,
  FLOW_EDITOR_EDGE_MARKERS,
  FLOW_EDITOR_NODE_SHAPES,
  createNodeFromPaletteItem,
  defaultFlowEditorMessages,
  detectCardinalityPresetId,
  extractDslError,
  mergeParsedDslWithVisualState,
} from '../editor-model.js';

export { FLOW_EDITOR_STYLE_ID, ensureFlowEditorStyles } from '../editor-styles.js';

export const DEFAULT_FLOW_DSL_ADAPTER: FlowEditorDslAdapter = {
  parse: parseFlowDsl,
  serialize: serializeFlowDsl,
};

/**
 * Standalone visual flow editor pre-wired with the bidirectional text DSL adapter and all diagram renderers.
 */
export class FlowEditor extends BaseFlowEditor {
  constructor(
    container: HTMLElement,
    options: FlowEditorOptions = { nodes: [], edges: [] },
    config?: FlowCoreConfig
  ) {
    super(
      container,
      {
        dslAdapter: DEFAULT_FLOW_DSL_ADAPTER,
        ...options,
      },
      {
        renderers: config?.renderers ?? ALL_FLOW_SPECIAL_RENDERERS,
      }
    );
  }
}

export function createFlowEditor(
  container: HTMLElement,
  options?: FlowEditorOptions,
  config?: FlowCoreConfig
): FlowEditor {
  return new FlowEditor(container, options, config);
}

export class FlowEditorElement extends BaseFlowEditorElement {
  protected override getDefaultEditorConfig(): {
    dslAdapter?: FlowEditorDslAdapter;
    coreConfig?: FlowCoreConfig;
  } {
    return {
      dslAdapter: DEFAULT_FLOW_DSL_ADAPTER,
      coreConfig: { renderers: ALL_FLOW_SPECIAL_RENDERERS },
    };
  }
}

export function registerFlowEditorElement(tagName = 'pallattu-flow-editor'): void {
  registerBaseFlowEditorElement(tagName, FlowEditorElement);
}

/** @deprecated Use `FlowEditor` instead. */
export { FlowEditor as PallattuFlowEditor };
/** @deprecated Use `FlowEditorElement` instead. */
export { FlowEditorElement as PallattuFlowEditorElement };
/** @deprecated Use `registerFlowEditorElement` instead. */
export { registerFlowEditorElement as registerPallattuFlowEditorElement };
