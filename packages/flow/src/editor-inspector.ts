import {
  FLOW_CARDINALITY_PRESETS,
  FLOW_EDITOR_COLOR_SWATCHES,
  FLOW_EDITOR_EDGE_MARKERS,
  FLOW_EDITOR_NODE_SHAPES,
  detectCardinalityPresetId,
  type FlowEditorMessages,
} from './editor-model.js';
import { VALID_FLOW_NODE_ICONS } from './icons.js';
import type {
  FlowEdge,
  FlowEdgeLineStyle,
  FlowEdgeMarker,
  FlowEdgeRouting,
  FlowLayoutDirection,
  FlowNode,
  FlowNodeIcon,
  FlowNodeShape,
} from './types.js';
import type { PallattuFlowState } from './ui-types.js';

export interface FlowEditorInspectorOptions {
  getState: () => PallattuFlowState;
  getDirection: () => FlowLayoutDirection;
  getSnapToGrid: () => boolean;
  getEditable: () => boolean;
  getMessages: () => FlowEditorMessages;
  onUpdateNode: (nodeId: string, patch: Partial<Omit<FlowNode, 'id'>>, recordHistory: boolean) => void;
  onUpdateEdge: (
    edgeId: string,
    patch: Partial<Omit<FlowEdge, 'id' | 'sourceNodeId' | 'targetNodeId'>>,
    recordHistory: boolean
  ) => void;
  onDeleteSelection: () => void;
  onSetDirection: (direction: FlowLayoutDirection) => void;
  onSetSnapToGrid: (snap: boolean) => void;
  onAutoLayout: () => void;
}

export interface FlowEditorInspectorHandle {
  element: HTMLElement;
  refresh: () => void;
  destroy: () => void;
}

let inspectorUidCounter = 0;

export function createFlowEditorInspector(
  doc: Document,
  opts: FlowEditorInspectorOptions
): FlowEditorInspectorHandle {
  const uid = ++inspectorUidCounter;
  const aside = doc.createElement('aside');
  aside.className = 'pfe-inspector';
  aside.setAttribute('role', 'region');
  aside.setAttribute('data-pfe-inspector', 'true');

  let renderedKey = '';
  let activeTextSession: string | null = null;
  const fieldRefs = new Map<string, HTMLElement>();

  const getActiveElement = (): Element | null => {
    const rootNode = typeof aside.getRootNode === 'function' ? aside.getRootNode() : doc;
    if (rootNode && 'activeElement' in rootNode) {
      return (rootNode as Document | ShadowRoot).activeElement;
    }
    return doc.activeElement;
  };

  const makeField = (labelText: string, inputEl: HTMLElement, fieldId: string): HTMLElement => {
    const wrap = doc.createElement('div');
    wrap.className = 'pfe-field';
    const label = doc.createElement('label');
    label.className = 'pfe-field-label';
    label.setAttribute('for', fieldId);
    label.textContent = labelText;
    inputEl.id = fieldId;
    wrap.append(label, inputEl);
    return wrap;
  };

  const setInputValueSafe = (key: string, nextValue: string): void => {
    const el = fieldRefs.get(key) as HTMLInputElement | HTMLSelectElement | undefined;
    if (!el) return;
    if (getActiveElement() === el) return;
    if (el.value !== nextValue) {
      el.value = nextValue;
    }
  };

  const updateSwatchesSafe = (activeColor: string): void => {
    const normalized = activeColor.trim().toLowerCase();
    for (const swatch of FLOW_EDITOR_COLOR_SWATCHES) {
      const btn = fieldRefs.get(`swatch:${swatch.value}`) as HTMLButtonElement | undefined;
      if (!btn) continue;
      const isActive = swatch.value.toLowerCase() === normalized;
      btn.setAttribute('aria-pressed', isActive ? 'true' : 'false');
    }
  };

  const renderNone = (editable: boolean): void => {
    const msgs = opts.getMessages();
    const hint = doc.createElement('p');
    hint.className = 'pfe-hint';
    hint.textContent = msgs.noSelectionHint;
    aside.appendChild(hint);

    const dirSelect = doc.createElement('select');
    dirSelect.className = 'pfe-select';
    dirSelect.setAttribute('data-pfe-prop', 'direction');
    dirSelect.disabled = !editable;
    for (const dir of ['LR', 'RL', 'TB', 'BT'] as const) {
      const opt = doc.createElement('option');
      opt.value = dir;
      opt.textContent = dir;
      dirSelect.appendChild(opt);
    }
    dirSelect.value = opts.getDirection();
    dirSelect.addEventListener('change', () => {
      opts.onSetDirection(dirSelect.value as FlowLayoutDirection);
    });
    fieldRefs.set('direction', dirSelect);
    aside.appendChild(makeField('Direction', dirSelect, `pfe-dir-${uid}`));

    const snapLabel = doc.createElement('label');
    snapLabel.className = 'pfe-checkbox-row';
    const snapCheck = doc.createElement('input');
    snapCheck.type = 'checkbox';
    snapCheck.checked = opts.getSnapToGrid();
    snapCheck.disabled = !editable;
    snapCheck.setAttribute('data-pfe-prop', 'snapToGrid');
    snapCheck.addEventListener('change', () => {
      opts.onSetSnapToGrid(snapCheck.checked);
    });
    fieldRefs.set('snapToGrid', snapCheck);
    const snapText = doc.createElement('span');
    snapText.textContent = 'Snap nodes to grid';
    snapLabel.append(snapCheck, snapText);
    aside.appendChild(snapLabel);

    const layoutBtn = doc.createElement('button');
    layoutBtn.type = 'button';
    layoutBtn.className = 'pfe-btn';
    layoutBtn.textContent = msgs.autoLayout;
    layoutBtn.disabled = !editable;
    layoutBtn.addEventListener('click', () => opts.onAutoLayout());
    aside.appendChild(layoutBtn);
  };

  const renderNodeInspector = (node: FlowNode, editable: boolean): void => {
    const msgs = opts.getMessages();

    const bindTextInput = (
      prop: 'label' | 'subtitle' | 'stereotype' | 'color',
      labelText: string,
      initialVal: string,
      placeholder = ''
    ): HTMLInputElement => {
      const input = doc.createElement('input');
      input.type = 'text';
      input.className = 'pfe-input';
      input.value = initialVal;
      input.placeholder = placeholder;
      input.disabled = !editable;
      input.setAttribute('data-pfe-prop', prop);

      const sessionKey = `node:${node.id}:${prop}`;
      input.addEventListener('input', () => {
        const recordHistory = activeTextSession !== sessionKey;
        activeTextSession = sessionKey;
        opts.onUpdateNode(node.id, { [prop]: input.value }, recordHistory);
      });
      input.addEventListener('blur', () => {
        if (activeTextSession === sessionKey) activeTextSession = null;
      });
      input.addEventListener('change', () => {
        activeTextSession = null;
      });

      fieldRefs.set(`node:${prop}`, input);
      aside.appendChild(makeField(labelText, input, `pfe-node-${prop}-${uid}`));
      return input;
    };

    bindTextInput('label', 'Label', node.label);
    bindTextInput('subtitle', 'Subtitle', node.subtitle ?? '', 'Optional subtitle');

    const shapeSelect = doc.createElement('select');
    shapeSelect.className = 'pfe-select';
    shapeSelect.disabled = !editable;
    shapeSelect.setAttribute('data-pfe-prop', 'shape');
    for (const s of FLOW_EDITOR_NODE_SHAPES) {
      const opt = doc.createElement('option');
      opt.value = s.value;
      opt.textContent = s.label;
      shapeSelect.appendChild(opt);
    }
    shapeSelect.value = node.shape ?? 'rounded';
    shapeSelect.addEventListener('change', () => {
      activeTextSession = null;
      opts.onUpdateNode(node.id, { shape: shapeSelect.value as FlowNodeShape }, true);
    });
    fieldRefs.set('node:shape', shapeSelect);
    aside.appendChild(makeField('Shape', shapeSelect, `pfe-node-shape-${uid}`));

    const iconSelect = doc.createElement('select');
    iconSelect.className = 'pfe-select';
    iconSelect.disabled = !editable;
    iconSelect.setAttribute('data-pfe-prop', 'icon');
    const noneIconOpt = doc.createElement('option');
    noneIconOpt.value = '';
    noneIconOpt.textContent = 'None';
    iconSelect.appendChild(noneIconOpt);
    for (const ic of VALID_FLOW_NODE_ICONS) {
      const opt = doc.createElement('option');
      opt.value = ic;
      opt.textContent = ic;
      iconSelect.appendChild(opt);
    }
    iconSelect.value = node.icon ?? '';
    iconSelect.addEventListener('change', () => {
      activeTextSession = null;
      const val = iconSelect.value as FlowNodeIcon | '';
      opts.onUpdateNode(node.id, { icon: val || undefined }, true);
    });
    fieldRefs.set('node:icon', iconSelect);
    aside.appendChild(makeField('Icon', iconSelect, `pfe-node-icon-${uid}`));

    const colorWrap = doc.createElement('div');
    colorWrap.className = 'pfe-field';
    const colorLabel = doc.createElement('span');
    colorLabel.className = 'pfe-field-label';
    colorLabel.textContent = 'Accent color';
    const swatchGrid = doc.createElement('div');
    swatchGrid.className = 'pfe-swatch-grid';
    swatchGrid.setAttribute('role', 'group');
    swatchGrid.setAttribute('aria-label', 'Node accent color');
    for (const swatch of FLOW_EDITOR_COLOR_SWATCHES) {
      const btn = doc.createElement('button');
      btn.type = 'button';
      btn.className = 'pfe-swatch';
      btn.disabled = !editable;
      btn.setAttribute('data-pfe-color', swatch.value);
      btn.setAttribute('aria-label', `Color ${swatch.label}`);
      btn.setAttribute(
        'aria-pressed',
        (node.color ?? '').toLowerCase() === swatch.value.toLowerCase() ? 'true' : 'false'
      );
      if (swatch.value) {
        btn.style.backgroundColor = swatch.value;
      } else {
        btn.textContent = 'x';
      }
      btn.addEventListener('click', () => {
        activeTextSession = null;
        opts.onUpdateNode(node.id, { color: swatch.value || undefined }, true);
      });
      fieldRefs.set(`swatch:${swatch.value}`, btn);
      swatchGrid.appendChild(btn);
    }
    colorWrap.append(colorLabel, swatchGrid);
    aside.appendChild(colorWrap);

    bindTextInput('color', 'Custom hex / CSS color', node.color ?? '', '#2563eb');
    bindTextInput('stereotype', 'Stereotype', node.stereotype ?? '', 'e.g. service, interface');

    const delBtn = doc.createElement('button');
    delBtn.type = 'button';
    delBtn.className = 'pfe-btn pfe-btn-danger';
    delBtn.textContent = msgs.deleteSelection;
    delBtn.disabled = !editable || Boolean(node.locked);
    delBtn.setAttribute('data-pfe-inspector-delete', 'true');
    delBtn.addEventListener('click', () => opts.onDeleteSelection());
    aside.appendChild(delBtn);
  };

  const renderEdgeInspector = (edge: FlowEdge, editable: boolean): void => {
    const msgs = opts.getMessages();

    const bindEdgeText = (
      prop: 'label' | 'sourceLabel' | 'targetLabel',
      labelText: string,
      initialVal: string,
      placeholder = ''
    ): void => {
      const input = doc.createElement('input');
      input.type = 'text';
      input.className = 'pfe-input';
      input.value = initialVal;
      input.placeholder = placeholder;
      input.disabled = !editable;
      input.setAttribute('data-pfe-prop', prop);

      const sessionKey = `edge:${edge.id}:${prop}`;
      input.addEventListener('input', () => {
        const recordHistory = activeTextSession !== sessionKey;
        activeTextSession = sessionKey;
        opts.onUpdateEdge(edge.id, { [prop]: input.value }, recordHistory);
      });
      input.addEventListener('blur', () => {
        if (activeTextSession === sessionKey) activeTextSession = null;
      });
      input.addEventListener('change', () => {
        activeTextSession = null;
      });

      fieldRefs.set(`edge:${prop}`, input);
      aside.appendChild(makeField(labelText, input, `pfe-edge-${prop}-${uid}`));
    };

    bindEdgeText('label', 'Connection label', edge.label ?? '', 'Optional label');

    const cardSelect = doc.createElement('select');
    cardSelect.className = 'pfe-select';
    cardSelect.disabled = !editable;
    cardSelect.setAttribute('data-pfe-prop', 'cardinality');
    for (const preset of FLOW_CARDINALITY_PRESETS) {
      const opt = doc.createElement('option');
      opt.value = preset.id;
      opt.textContent = preset.label;
      cardSelect.appendChild(opt);
    }
    const customOpt = doc.createElement('option');
    customOpt.value = 'custom';
    customOpt.textContent = 'Custom markers';
    cardSelect.appendChild(customOpt);
    cardSelect.value = detectCardinalityPresetId(edge);
    cardSelect.addEventListener('change', () => {
      activeTextSession = null;
      const chosen = FLOW_CARDINALITY_PRESETS.find((p) => p.id === cardSelect.value);
      if (!chosen) return;
      opts.onUpdateEdge(
        edge.id,
        {
          markerStart: chosen.markerStart,
          markerEnd: chosen.markerEnd,
          lineStyle: chosen.lineStyle,
          sourceLabel: chosen.sourceLabel,
          targetLabel: chosen.targetLabel,
        },
        true
      );
    });
    fieldRefs.set('edge:cardinality', cardSelect);
    aside.appendChild(makeField('Relationship / Cardinality', cardSelect, `pfe-edge-card-${uid}`));

    const makeMarkerSelect = (prop: 'markerStart' | 'markerEnd', labelText: string, initial: FlowEdgeMarker): void => {
      const sel = doc.createElement('select');
      sel.className = 'pfe-select';
      sel.disabled = !editable;
      sel.setAttribute('data-pfe-prop', prop);
      for (const m of FLOW_EDITOR_EDGE_MARKERS) {
        const opt = doc.createElement('option');
        opt.value = m.value;
        opt.textContent = m.label;
        sel.appendChild(opt);
      }
      sel.value = initial;
      sel.addEventListener('change', () => {
        activeTextSession = null;
        opts.onUpdateEdge(edge.id, { [prop]: sel.value as FlowEdgeMarker }, true);
      });
      fieldRefs.set(`edge:${prop}`, sel);
      aside.appendChild(makeField(labelText, sel, `pfe-edge-${prop}-${uid}`));
    };

    makeMarkerSelect('markerStart', 'Source marker', edge.markerStart ?? 'none');
    makeMarkerSelect('markerEnd', 'Target marker', edge.markerEnd ?? 'arrow');

    bindEdgeText('sourceLabel', 'Source multiplicity', edge.sourceLabel ?? '', 'e.g. 1, 0..1');
    bindEdgeText('targetLabel', 'Target multiplicity', edge.targetLabel ?? '', 'e.g. 0..*, 1..*');

    const lineStyleSelect = doc.createElement('select');
    lineStyleSelect.className = 'pfe-select';
    lineStyleSelect.disabled = !editable;
    lineStyleSelect.setAttribute('data-pfe-prop', 'lineStyle');
    for (const style of ['solid', 'dashed', 'dotted'] as const) {
      const opt = doc.createElement('option');
      opt.value = style;
      opt.textContent = style;
      lineStyleSelect.appendChild(opt);
    }
    lineStyleSelect.value = edge.lineStyle ?? 'solid';
    lineStyleSelect.addEventListener('change', () => {
      activeTextSession = null;
      opts.onUpdateEdge(edge.id, { lineStyle: lineStyleSelect.value as FlowEdgeLineStyle }, true);
    });
    fieldRefs.set('edge:lineStyle', lineStyleSelect);
    aside.appendChild(makeField('Line style', lineStyleSelect, `pfe-edge-linestyle-${uid}`));

    const routingSelect = doc.createElement('select');
    routingSelect.className = 'pfe-select';
    routingSelect.disabled = !editable;
    routingSelect.setAttribute('data-pfe-prop', 'routing');
    for (const routing of ['bezier', 'orthogonal', 'straight'] as const) {
      const opt = doc.createElement('option');
      opt.value = routing;
      opt.textContent = routing;
      routingSelect.appendChild(opt);
    }
    routingSelect.value = edge.routing ?? 'bezier';
    routingSelect.addEventListener('change', () => {
      activeTextSession = null;
      opts.onUpdateEdge(edge.id, { routing: routingSelect.value as FlowEdgeRouting }, true);
    });
    fieldRefs.set('edge:routing', routingSelect);
    aside.appendChild(makeField('Routing', routingSelect, `pfe-edge-routing-${uid}`));

    const delBtn = doc.createElement('button');
    delBtn.type = 'button';
    delBtn.className = 'pfe-btn pfe-btn-danger';
    delBtn.textContent = msgs.deleteSelection;
    delBtn.disabled = !editable;
    delBtn.setAttribute('data-pfe-inspector-delete', 'true');
    delBtn.addEventListener('click', () => opts.onDeleteSelection());
    aside.appendChild(delBtn);
  };

  const renderMulti = (nodeCount: number, edgeCount: number, editable: boolean): void => {
    const msgs = opts.getMessages();
    const summary = doc.createElement('p');
    summary.className = 'pfe-hint';
    summary.textContent = msgs.multiSelectionSummary
      .replace('{nodes}', String(nodeCount))
      .replace('{edges}', String(edgeCount));
    aside.appendChild(summary);

    const delBtn = doc.createElement('button');
    delBtn.type = 'button';
    delBtn.className = 'pfe-btn pfe-btn-danger';
    delBtn.textContent = msgs.deleteSelection;
    delBtn.disabled = !editable;
    delBtn.setAttribute('data-pfe-inspector-delete', 'true');
    delBtn.addEventListener('click', () => opts.onDeleteSelection());
    aside.appendChild(delBtn);
  };

  const refresh = (): void => {
    const state = opts.getState();
    const msgs = opts.getMessages();
    const editable = opts.getEditable();
    aside.setAttribute('aria-label', msgs.inspectorLabel);

    const selNodes = state.selectedNodeIds;
    const selEdges = state.selectedEdgeIds;

    let nextKey = 'none';
    let targetNode: FlowNode | undefined;
    let targetEdge: FlowEdge | undefined;

    if (selNodes.length === 1 && selEdges.length === 0) {
      targetNode = state.nodes.find((n) => n.id === selNodes[0]);
      if (targetNode) nextKey = `node:${targetNode.id}:${editable ? 'rw' : 'ro'}`;
    } else if (selEdges.length === 1 && selNodes.length === 0) {
      targetEdge = state.edges.find((e) => e.id === selEdges[0]);
      if (targetEdge) nextKey = `edge:${targetEdge.id}:${editable ? 'rw' : 'ro'}`;
    } else if (selNodes.length + selEdges.length > 0) {
      nextKey = `multi:${selNodes.length}:${selEdges.length}:${editable ? 'rw' : 'ro'}`;
    } else {
      nextKey = `none:${editable ? 'rw' : 'ro'}`;
    }

    if (nextKey !== renderedKey) {
      renderedKey = nextKey;
      activeTextSession = null;
      fieldRefs.clear();
      aside.replaceChildren();

      const heading = doc.createElement('h2');
      heading.className = 'pfe-panel-title';
      heading.textContent = msgs.inspectorLabel;
      aside.appendChild(heading);

      if (targetNode) {
        renderNodeInspector(targetNode, editable);
      } else if (targetEdge) {
        renderEdgeInspector(targetEdge, editable);
      } else if (selNodes.length + selEdges.length > 0) {
        renderMulti(selNodes.length, selEdges.length, editable);
      } else {
        renderNone(editable);
      }
      return;
    }

    if (targetNode) {
      setInputValueSafe('node:label', targetNode.label);
      setInputValueSafe('node:subtitle', targetNode.subtitle ?? '');
      setInputValueSafe('node:shape', targetNode.shape ?? 'rounded');
      setInputValueSafe('node:icon', targetNode.icon ?? '');
      setInputValueSafe('node:color', targetNode.color ?? '');
      setInputValueSafe('node:stereotype', targetNode.stereotype ?? '');
      updateSwatchesSafe(targetNode.color ?? '');
    } else if (targetEdge) {
      setInputValueSafe('edge:label', targetEdge.label ?? '');
      setInputValueSafe('edge:cardinality', detectCardinalityPresetId(targetEdge));
      setInputValueSafe('edge:markerStart', targetEdge.markerStart ?? 'none');
      setInputValueSafe('edge:markerEnd', targetEdge.markerEnd ?? 'arrow');
      setInputValueSafe('edge:sourceLabel', targetEdge.sourceLabel ?? '');
      setInputValueSafe('edge:targetLabel', targetEdge.targetLabel ?? '');
      setInputValueSafe('edge:lineStyle', targetEdge.lineStyle ?? 'solid');
      setInputValueSafe('edge:routing', targetEdge.routing ?? 'bezier');
    } else {
      setInputValueSafe('direction', opts.getDirection());
      const snapCheck = fieldRefs.get('snapToGrid') as HTMLInputElement | undefined;
      if (snapCheck) snapCheck.checked = opts.getSnapToGrid();
    }
  };

  refresh();

  return {
    element: aside,
    refresh,
    destroy: () => {
      fieldRefs.clear();
      aside.replaceChildren();
    },
  };
}
