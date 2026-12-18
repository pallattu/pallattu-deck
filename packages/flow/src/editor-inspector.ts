import {
  renderClassMembersSections,
  renderErFieldsSection,
  renderSequenceInspector,
  syncClassMembersValues,
  syncErFieldsValues,
  syncSequenceInspectorValues,
  type StructuredInspectorHost,
} from './editor-inspector-structured.js';
import type {
  FlowAlignCommand,
  FlowDistributeAxis,
  FlowMatchSizeMode,
} from './align.js';
import {
  FLOW_CARDINALITY_PRESETS,
  FLOW_EDITOR_COLOR_SWATCHES,
  FLOW_EDITOR_EDGE_MARKERS,
  FLOW_EDITOR_NODE_SHAPES,
  detectCardinalityPresetId,
  type FlowEditorMessages,
} from './editor-model.js';
import { VALID_FLOW_NODE_ICONS } from './icons.js';
import { resolveNodeSize, DEFAULT_FLOW_NODE_HEIGHT, DEFAULT_FLOW_NODE_WIDTH } from './shapes.js';
import type {
  FlowEdge,
  FlowEdgeLineStyle,
  FlowEdgeMarker,
  FlowEdgeRouting,
  FlowGroup,
  FlowLayoutDirection,
  FlowNode,
  FlowNodeIcon,
  FlowNodeShape,
  FlowPort,
  FlowPortDirection,
  FlowPortSide,
  FlowSequenceDiagram,
} from './types.js';
import type { FlowReconnectEdgeResult, PallattuFlowState } from './ui-types.js';

export interface FlowEditorInspectorOptions {
  getState: () => PallattuFlowState;
  getDirection: () => FlowLayoutDirection;
  getSnapToGrid: () => boolean;
  getGridSize?: () => number;
  getEditable: () => boolean;
  getMessages: () => FlowEditorMessages;
  onUpdateNode: (nodeId: string, patch: Partial<Omit<FlowNode, 'id'>>, recordHistory: boolean) => void;
  onUpdateSequence?: (next: FlowSequenceDiagram, recordHistory: boolean) => void;
  onResizeNode?: (nodeId: string, size: { width?: number; height?: number }, recordHistory: boolean) => void;
  onUpdateEdge: (
    edgeId: string,
    patch: Partial<Omit<FlowEdge, 'id' | 'sourceNodeId' | 'targetNodeId'>>,
    recordHistory: boolean
  ) => void;
  onAddPort?: (nodeId: string, port: Omit<FlowPort, 'id'> & { id?: string }) => void;
  onUpdatePort?: (
    nodeId: string,
    portId: string,
    patch: Partial<Omit<FlowPort, 'id'>>,
    recordHistory: boolean
  ) => void;
  onRemovePort?: (nodeId: string, portId: string) => void;
  onReconnectEdge?: (
    edgeId: string,
    endpoints: { sourceNodeId?: string; sourcePortId?: string; targetNodeId?: string; targetPortId?: string }
  ) => FlowReconnectEdgeResult;
  onAddEdgeWaypoint?: (edgeId: string) => void;
  onResetEdgeWaypoints?: (edgeId: string) => void;
  onDuplicateSelection?: () => void;
  onCreateGroupFromSelection?: () => void;
  onRenameGroup?: (groupId: string, label: string, recordHistory: boolean) => void;
  onNestGroup?: (
    groupId: string,
    parentGroupId: string | undefined
  ) => { ok: true; group: FlowGroup } | { ok: false; reason: string };
  onSetGroupCollapsed?: (groupId: string, collapsed: boolean) => void;
  onUngroup?: (groupId: string) => void;
  onMoveNodeToGroup?: (nodeId: string, groupId: string | undefined) => void;
  onMoveSelectionBetweenGroups?: (delta: -1 | 1) => void;
  onAlignSelection?: (command: FlowAlignCommand) => void;
  onDistributeSelection?: (axis: FlowDistributeAxis) => void;
  onMatchSelectionSize?: (mode: FlowMatchSizeMode) => void;
  onPreviewTransform?: (
    kind: { kind: 'align'; command: FlowAlignCommand } | { kind: 'distribute'; axis: FlowDistributeAxis } | { kind: 'match'; mode: FlowMatchSizeMode } | null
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
  let structureVersion = 0;
  let activeTextSession: string | null = null;
  const fieldRefs = new Map<string, HTMLElement>();
  const textUpdaters: Array<(msgs: FlowEditorMessages, state: PallattuFlowState) => void> = [];

  const getActiveElement = (): Element | null => {
    const rootNode = typeof aside.getRootNode === 'function' ? aside.getRootNode() : doc;
    if (rootNode && 'activeElement' in rootNode) {
      return (rootNode as Document | ShadowRoot).activeElement;
    }
    return doc.activeElement;
  };

  const makeField = (
    labelText: string,
    inputEl: HTMLElement,
    fieldId: string,
    getLabel?: (m: FlowEditorMessages) => string
  ): HTMLElement => {
    const wrap = doc.createElement('div');
    wrap.className = 'pfe-field';
    const label = doc.createElement('label');
    label.className = 'pfe-field-label';
    label.setAttribute('for', fieldId);
    label.textContent = labelText;
    if (getLabel) {
      textUpdaters.push((m) => {
        label.textContent = getLabel(m);
      });
    }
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

  const makeStructuredHost = (editableFlag: boolean): StructuredInspectorHost => ({
    doc,
    aside,
    editable: editableFlag,
    fieldRefs,
    textUpdaters,
    getMessages: () => opts.getMessages(),
    getState: () => opts.getState(),
    getActiveSession: () => activeTextSession,
    setActiveSession: (s) => {
      activeTextSession = s;
    },
    setInputValueSafe,
    getActiveElement,
    bumpStructureVersion: () => {
      structureVersion += 1;
    },
    onUpdateNode: opts.onUpdateNode,
    onUpdateSequence: opts.onUpdateSequence,
  });

  const renderNone = (editable: boolean): void => {
    const msgs = opts.getMessages();
    const hint = doc.createElement('p');
    hint.className = 'pfe-hint';
    hint.textContent = msgs.noSelectionHint;
    textUpdaters.push((m) => {
      hint.textContent = m.noSelectionHint;
    });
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
    aside.appendChild(makeField(msgs.inspectorDirection, dirSelect, `pfe-dir-${uid}`, (m) => m.inspectorDirection));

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
    snapText.textContent = msgs.inspectorSnapToGrid;
    textUpdaters.push((m) => {
      snapText.textContent = m.inspectorSnapToGrid;
    });
    snapLabel.append(snapCheck, snapText);
    aside.appendChild(snapLabel);

    const layoutBtn = doc.createElement('button');
    layoutBtn.type = 'button';
    layoutBtn.className = 'pfe-btn';
    layoutBtn.textContent = msgs.autoLayout;
    textUpdaters.push((m) => {
      layoutBtn.textContent = m.autoLayout;
    });
    layoutBtn.disabled = !editable;
    layoutBtn.addEventListener('click', () => opts.onAutoLayout());
    aside.appendChild(layoutBtn);

    const groups = opts.getState().groups;
    if (groups.length > 0) {
      const groupsSec = doc.createElement('div');
      groupsSec.className = 'pfe-ports-section';
      groupsSec.setAttribute('data-pfe-groups-section', 'true');

      const groupsTitle = doc.createElement('span');
      groupsTitle.className = 'pfe-field-label';
      groupsTitle.textContent = msgs.inspectorGroupsHeading;
      textUpdaters.push((m) => {
        groupsTitle.textContent = m.inspectorGroupsHeading;
      });
      groupsSec.appendChild(groupsTitle);

      const groupErr = doc.createElement('div');
      groupErr.className = 'pfe-reconnect-error';
      groupErr.setAttribute('role', 'alert');
      groupErr.setAttribute('data-pfe-group-error', 'true');
      groupErr.hidden = true;
      groupsSec.appendChild(groupErr);

      for (const grp of groups) {
        const card = doc.createElement('div');
        card.className = 'pfe-port-card';
        card.setAttribute('data-pfe-group-id', grp.id);

        const nameIn = doc.createElement('input');
        nameIn.type = 'text';
        nameIn.className = 'pfe-input';
        nameIn.value = grp.label;
        nameIn.disabled = !editable;
        nameIn.setAttribute('data-pfe-prop', `group:${grp.id}:label`);
        const gSession = `group:${grp.id}:label`;
        nameIn.addEventListener('input', () => {
          const recordHistory = activeTextSession !== gSession;
          activeTextSession = gSession;
          opts.onRenameGroup?.(grp.id, nameIn.value, recordHistory);
        });
        nameIn.addEventListener('blur', () => {
          if (activeTextSession === gSession) activeTextSession = null;
        });
        nameIn.addEventListener('change', () => {
          activeTextSession = null;
        });
        fieldRefs.set(`group:${grp.id}:label`, nameIn);
        card.appendChild(
          makeField(msgs.inspectorGroupLabel, nameIn, `pfe-grp-label-${grp.id}-${uid}`, (m) => m.inspectorGroupLabel)
        );

        const parentSel = doc.createElement('select');
        parentSel.className = 'pfe-select';
        parentSel.disabled = !editable;
        parentSel.setAttribute('data-pfe-prop', `group:${grp.id}:parentGroupId`);
        parentSel.setAttribute('data-pfe-group-parent', grp.id);
        const topOpt = doc.createElement('option');
        topOpt.value = '';
        topOpt.textContent = msgs.inspectorParentNone;
        textUpdaters.push((m) => {
          topOpt.textContent = m.inspectorParentNone;
        });
        parentSel.appendChild(topOpt);
        for (const cand of groups) {
          if (cand.id === grp.id) continue;
          const o = doc.createElement('option');
          o.value = cand.id;
          o.textContent = cand.label || cand.id;
          parentSel.appendChild(o);
        }
        parentSel.value = grp.parentGroupId ?? '';
        parentSel.addEventListener('change', () => {
          activeTextSession = null;
          if (!opts.onNestGroup) return;
          const res = opts.onNestGroup(grp.id, parentSel.value || undefined);
          if (!res.ok) {
            groupErr.textContent = res.reason;
            groupErr.hidden = false;
            const cur = opts.getState().groups.find((x) => x.id === grp.id);
            parentSel.value = cur?.parentGroupId ?? '';
          } else {
            groupErr.textContent = '';
            groupErr.hidden = true;
          }
        });
        fieldRefs.set(`group:${grp.id}:parentGroupId`, parentSel);
        card.appendChild(
          makeField(msgs.inspectorParentGroup, parentSel, `pfe-grp-parent-${grp.id}-${uid}`, (m) => m.inspectorParentGroup)
        );

        const btnRow = doc.createElement('div');
        btnRow.className = 'pfe-port-grid';

        const collapseBtn = doc.createElement('button');
        collapseBtn.type = 'button';
        collapseBtn.className = 'pfe-btn';
        collapseBtn.setAttribute('data-pfe-group-collapse', grp.id);
        const syncCollapseText = (m: FlowEditorMessages, s: PallattuFlowState): void => {
          const cur = s.groups.find((g) => g.id === grp.id) ?? grp;
          collapseBtn.textContent = cur.collapsed ? m.inspectorExpandGroup : m.inspectorCollapseGroup;
          collapseBtn.setAttribute('aria-pressed', cur.collapsed ? 'true' : 'false');
        };
        syncCollapseText(msgs, opts.getState());
        textUpdaters.push(syncCollapseText);
        collapseBtn.addEventListener('click', () => {
          const cur = opts.getState().groups.find((g) => g.id === grp.id) ?? grp;
          opts.onSetGroupCollapsed?.(grp.id, !cur.collapsed);
        });

        const ungroupBtn = doc.createElement('button');
        ungroupBtn.type = 'button';
        ungroupBtn.className = 'pfe-btn pfe-btn-danger';
        ungroupBtn.disabled = !editable;
        ungroupBtn.setAttribute('data-pfe-group-ungroup', grp.id);
        ungroupBtn.textContent = msgs.inspectorUngroup;
        textUpdaters.push((m) => {
          ungroupBtn.textContent = m.inspectorUngroup;
        });
        ungroupBtn.addEventListener('click', () => {
          opts.onUngroup?.(grp.id);
        });

        btnRow.append(collapseBtn, ungroupBtn);
        card.appendChild(btnRow);
        groupsSec.appendChild(card);
      }

      aside.appendChild(groupsSec);
    }
  };

  const renderNodeInspector = (node: FlowNode, editable: boolean): void => {
    const msgs = opts.getMessages();
    const isLocked = Boolean(node.locked);
    const propEditable = editable && !isLocked;

    const lockLabel = doc.createElement('label');
    lockLabel.className = 'pfe-checkbox-row';
    const lockCheck = doc.createElement('input');
    lockCheck.type = 'checkbox';
    lockCheck.checked = isLocked;
    lockCheck.disabled = !editable;
    lockCheck.setAttribute('data-pfe-prop', 'locked');
    lockCheck.addEventListener('change', () => {
      activeTextSession = null;
      opts.onUpdateNode(node.id, { locked: lockCheck.checked }, true);
    });
    fieldRefs.set('node:locked', lockCheck);
    const lockText = doc.createElement('span');
    lockText.textContent = msgs.inspectorLockNode;
    textUpdaters.push((m) => {
      lockText.textContent = m.inspectorLockNode;
    });
    lockLabel.append(lockCheck, lockText);
    aside.appendChild(lockLabel);

    if (isLocked) {
      const lockHint = doc.createElement('p');
      lockHint.className = 'pfe-hint';
      lockHint.setAttribute('data-pfe-locked-hint', 'true');
      lockHint.textContent = msgs.lockedNodeHint;
      textUpdaters.push((m) => {
        lockHint.textContent = m.lockedNodeHint;
      });
      aside.appendChild(lockHint);
    }

    const bindTextInput = (
      prop: 'label' | 'subtitle' | 'stereotype' | 'color',
      getLabel: (m: FlowEditorMessages) => string,
      initialVal: string,
      getPlaceholder?: (m: FlowEditorMessages) => string,
      fixedPlaceholder = ''
    ): HTMLInputElement => {
      const input = doc.createElement('input');
      input.type = 'text';
      input.className = 'pfe-input';
      input.value = initialVal;
      input.placeholder = getPlaceholder ? getPlaceholder(msgs) : fixedPlaceholder;
      input.disabled = !propEditable;
      input.setAttribute('data-pfe-prop', prop);
      if (getPlaceholder) {
        textUpdaters.push((m) => {
          input.placeholder = getPlaceholder(m);
        });
      }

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
      aside.appendChild(makeField(getLabel(msgs), input, `pfe-node-${prop}-${uid}`, getLabel));
      return input;
    };

    bindTextInput('label', (m) => m.inspectorLabelField, node.label);
    bindTextInput(
      'subtitle',
      (m) => m.inspectorSubtitleField,
      node.subtitle ?? '',
      (m) => m.inspectorSubtitlePlaceholder
    );

    const coordGrid = doc.createElement('div');
    coordGrid.className = 'pfe-coord-grid';
    const makeCoordInput = (prop: 'x' | 'y', getLabel: (m: FlowEditorMessages) => string, val: number): void => {
      const input = doc.createElement('input');
      input.type = 'number';
      input.className = 'pfe-input';
      input.step = String(Math.max(4, opts.getGridSize?.() ?? 16));
      input.value = String(Math.round(val));
      input.disabled = !propEditable;
      input.setAttribute('data-pfe-prop', prop);
      input.addEventListener('change', () => {
        activeTextSession = null;
        const parsed = Number(input.value);
        if (Number.isFinite(parsed)) {
          opts.onUpdateNode(node.id, { [prop]: parsed }, true);
        }
      });
      fieldRefs.set(`node:${prop}`, input);
      coordGrid.appendChild(makeField(getLabel(msgs), input, `pfe-node-${prop}-${uid}`, getLabel));
    };
    makeCoordInput('x', (m) => m.inspectorX, node.x);
    makeCoordInput('y', (m) => m.inspectorY, node.y);
    aside.appendChild(coordGrid);

    const sizeGrid = doc.createElement('div');
    sizeGrid.className = 'pfe-coord-grid';
    const resolvedSize = resolveNodeSize(node, DEFAULT_FLOW_NODE_WIDTH, DEFAULT_FLOW_NODE_HEIGHT);
    const makeSizeInput = (prop: 'width' | 'height', getLabel: (m: FlowEditorMessages) => string, val: number): void => {
      const input = doc.createElement('input');
      input.type = 'number';
      input.min = prop === 'width' ? '64' : '40';
      input.className = 'pfe-input';
      input.step = String(Math.max(4, opts.getGridSize?.() ?? 16));
      input.value = String(Math.round(val));
      input.disabled = !propEditable;
      input.setAttribute('data-pfe-prop', prop);
      input.addEventListener('change', () => {
        activeTextSession = null;
        const parsed = Number(input.value);
        if (Number.isFinite(parsed)) {
          opts.onResizeNode?.(node.id, { [prop]: parsed }, true);
        }
      });
      fieldRefs.set(`node:${prop}`, input);
      sizeGrid.appendChild(makeField(getLabel(msgs), input, `pfe-node-${prop}-${uid}`, getLabel));
    };
    makeSizeInput('width', (m) => m.inspectorWidth, resolvedSize.width);
    makeSizeInput('height', (m) => m.inspectorHeight, resolvedSize.height);
    aside.appendChild(sizeGrid);

    const availGroups = opts.getState().groups;
    if (availGroups.length > 0) {
      const groupSel = doc.createElement('select');
      groupSel.className = 'pfe-select';
      groupSel.disabled = !propEditable;
      groupSel.setAttribute('data-pfe-prop', 'groupId');
      const noneGrp = doc.createElement('option');
      noneGrp.value = '';
      noneGrp.textContent = msgs.inspectorGroupNone;
      textUpdaters.push((m) => {
        noneGrp.textContent = m.inspectorGroupNone;
      });
      groupSel.appendChild(noneGrp);
      for (const g of availGroups) {
        const o = doc.createElement('option');
        o.value = g.id;
        o.textContent = g.label || g.id;
        groupSel.appendChild(o);
      }
      groupSel.value = node.groupId ?? '';
      groupSel.addEventListener('change', () => {
        activeTextSession = null;
        opts.onMoveNodeToGroup?.(node.id, groupSel.value || undefined);
      });
      fieldRefs.set('node:groupId', groupSel);
      aside.appendChild(makeField(msgs.inspectorGroup, groupSel, `pfe-node-group-${uid}`, (m) => m.inspectorGroup));

      const laneBtnGrid = doc.createElement('div');
      laneBtnGrid.className = 'pfe-port-grid';
      const prevLaneBtn = doc.createElement('button');
      prevLaneBtn.type = 'button';
      prevLaneBtn.className = 'pfe-btn';
      prevLaneBtn.disabled = !propEditable;
      prevLaneBtn.setAttribute('data-pfe-lane-move', '-1');
      prevLaneBtn.textContent = msgs.inspectorPrevLane;
      const nextLaneBtn = doc.createElement('button');
      nextLaneBtn.type = 'button';
      nextLaneBtn.className = 'pfe-btn';
      nextLaneBtn.disabled = !propEditable;
      nextLaneBtn.setAttribute('data-pfe-lane-move', '1');
      nextLaneBtn.textContent = msgs.inspectorNextLane;
      textUpdaters.push((m) => {
        prevLaneBtn.textContent = m.inspectorPrevLane;
        nextLaneBtn.textContent = m.inspectorNextLane;
      });
      prevLaneBtn.addEventListener('click', () => opts.onMoveSelectionBetweenGroups?.(-1));
      nextLaneBtn.addEventListener('click', () => opts.onMoveSelectionBetweenGroups?.(1));
      laneBtnGrid.append(prevLaneBtn, nextLaneBtn);
      aside.appendChild(laneBtnGrid);
    }

    const moveWrap = doc.createElement('div');
    moveWrap.className = 'pfe-field';
    const moveLabel = doc.createElement('span');
    moveLabel.className = 'pfe-field-label';
    moveLabel.textContent = msgs.inspectorMoveNode;
    const moveGrid = doc.createElement('div');
    moveGrid.className = 'pfe-move-grid';
    moveGrid.setAttribute('role', 'group');
    moveGrid.setAttribute('aria-label', msgs.inspectorMoveNode);
    textUpdaters.push((m) => {
      moveLabel.textContent = m.inspectorMoveNode;
      moveGrid.setAttribute('aria-label', m.inspectorMoveNode);
    });
    const moveDirs: Array<{
      dir: 'left' | 'up' | 'down' | 'right';
      getText: (m: FlowEditorMessages) => string;
    }> = [
      { dir: 'left', getText: (m) => m.inspectorMoveLeft },
      { dir: 'up', getText: (m) => m.inspectorMoveUp },
      { dir: 'down', getText: (m) => m.inspectorMoveDown },
      { dir: 'right', getText: (m) => m.inspectorMoveRight },
    ];
    for (const item of moveDirs) {
      const btn = doc.createElement('button');
      btn.type = 'button';
      btn.className = 'pfe-btn';
      btn.disabled = !propEditable;
      const updateMoveBtnLabel = (m: FlowEditorMessages): void => {
        const text = item.getText(m);
        btn.textContent = text;
        btn.setAttribute('aria-label', `${m.inspectorMoveNode}: ${text}`);
      };
      updateMoveBtnLabel(msgs);
      btn.setAttribute('data-pfe-move', item.dir);
      textUpdaters.push(updateMoveBtnLabel);
      btn.addEventListener('click', () => {
        activeTextSession = null;
        const current = opts.getState().nodes.find((n) => n.id === node.id) ?? node;
        if (current.locked) return;
        const step = Math.max(8, opts.getGridSize?.() ?? 16);
        const dx = item.dir === 'left' ? -step : item.dir === 'right' ? step : 0;
        const dy = item.dir === 'up' ? -step : item.dir === 'down' ? step : 0;
        opts.onUpdateNode(node.id, { x: current.x + dx, y: current.y + dy }, true);
      });
      moveGrid.appendChild(btn);
    }
    moveWrap.append(moveLabel, moveGrid);
    aside.appendChild(moveWrap);

    const shapeSelect = doc.createElement('select');
    shapeSelect.className = 'pfe-select';
    shapeSelect.disabled = !propEditable;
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
    aside.appendChild(makeField(msgs.inspectorShape, shapeSelect, `pfe-node-shape-${uid}`, (m) => m.inspectorShape));

    const iconSelect = doc.createElement('select');
    iconSelect.className = 'pfe-select';
    iconSelect.disabled = !propEditable;
    iconSelect.setAttribute('data-pfe-prop', 'icon');
    const noneIconOpt = doc.createElement('option');
    noneIconOpt.value = '';
    noneIconOpt.textContent = msgs.inspectorIconNone;
    textUpdaters.push((m) => {
      noneIconOpt.textContent = m.inspectorIconNone;
    });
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
    aside.appendChild(makeField(msgs.inspectorIcon, iconSelect, `pfe-node-icon-${uid}`, (m) => m.inspectorIcon));

    const colorWrap = doc.createElement('div');
    colorWrap.className = 'pfe-field';
    const colorLabel = doc.createElement('span');
    colorLabel.className = 'pfe-field-label';
    colorLabel.textContent = msgs.inspectorAccentColor;
    const swatchGrid = doc.createElement('div');
    swatchGrid.className = 'pfe-swatch-grid';
    swatchGrid.setAttribute('role', 'group');
    swatchGrid.setAttribute('aria-label', msgs.inspectorAccentColor);
    textUpdaters.push((m) => {
      colorLabel.textContent = m.inspectorAccentColor;
      swatchGrid.setAttribute('aria-label', m.inspectorAccentColor);
    });
    for (const swatch of FLOW_EDITOR_COLOR_SWATCHES) {
      const btn = doc.createElement('button');
      btn.type = 'button';
      btn.className = 'pfe-swatch';
      btn.disabled = !propEditable;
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

    bindTextInput('color', (m) => m.inspectorCustomColor, node.color ?? '', undefined, '#2563eb');
    bindTextInput(
      'stereotype',
      (m) => m.inspectorStereotype,
      node.stereotype ?? '',
      (m) => m.inspectorStereotypePlaceholder
    );

    const portsSection = doc.createElement('div');
    portsSection.className = 'pfe-ports-section';
    portsSection.setAttribute('data-pfe-ports-section', 'true');

    const portsHeader = doc.createElement('div');
    portsHeader.className = 'pfe-section-header';
    const portsHeading = doc.createElement('span');
    portsHeading.className = 'pfe-field-label';
    portsHeading.textContent = msgs.inspectorPortsHeading;
    const addPortBtn = doc.createElement('button');
    addPortBtn.type = 'button';
    addPortBtn.className = 'pfe-btn';
    addPortBtn.disabled = !propEditable;
    addPortBtn.setAttribute('data-pfe-add-port', 'true');
    addPortBtn.textContent = msgs.inspectorAddPort;
    addPortBtn.addEventListener('click', () => {
      activeTextSession = null;
      const existingPorts = opts.getState().nodes.find((n) => n.id === node.id)?.ports ?? [];
      const hasIn = existingPorts.some((p) => p.direction === 'in');
      const dir: FlowPortDirection = hasIn ? 'out' : 'in';
      opts.onAddPort?.(node.id, {
        direction: dir,
        label: dir === 'in' ? 'In' : 'Out',
      });
    });
    textUpdaters.push((m) => {
      portsHeading.textContent = m.inspectorPortsHeading;
      addPortBtn.textContent = m.inspectorAddPort;
    });
    portsHeader.append(portsHeading, addPortBtn);
    portsSection.appendChild(portsHeader);

    for (const port of node.ports ?? []) {
      const card = doc.createElement('div');
      card.className = 'pfe-port-card';
      card.setAttribute('data-pfe-port-id', port.id);

      const head = doc.createElement('div');
      head.className = 'pfe-port-card-head';
      const portIdSpan = doc.createElement('span');
      portIdSpan.textContent = `#${port.id}`;
      const removePortBtn = doc.createElement('button');
      removePortBtn.type = 'button';
      removePortBtn.className = 'pfe-btn';
      removePortBtn.disabled = !propEditable;
      removePortBtn.setAttribute('data-pfe-remove-port', port.id);
      removePortBtn.textContent = msgs.inspectorRemovePort;
      removePortBtn.addEventListener('click', () => {
        activeTextSession = null;
        opts.onRemovePort?.(node.id, port.id);
      });
      textUpdaters.push((m) => {
        removePortBtn.textContent = m.inspectorRemovePort;
      });
      head.append(portIdSpan, removePortBtn);
      card.appendChild(head);

      const labelIn = doc.createElement('input');
      labelIn.type = 'text';
      labelIn.className = 'pfe-input';
      labelIn.value = port.label ?? '';
      labelIn.disabled = !propEditable;
      labelIn.setAttribute('data-pfe-prop', `port:${port.id}:label`);
      const pSession = `node:${node.id}:port:${port.id}:label`;
      labelIn.addEventListener('input', () => {
        const recordHistory = activeTextSession !== pSession;
        activeTextSession = pSession;
        opts.onUpdatePort?.(node.id, port.id, { label: labelIn.value }, recordHistory);
      });
      labelIn.addEventListener('blur', () => {
        if (activeTextSession === pSession) activeTextSession = null;
      });
      labelIn.addEventListener('change', () => {
        activeTextSession = null;
      });
      fieldRefs.set(`port:${port.id}:label`, labelIn);
      card.appendChild(
        makeField(msgs.inspectorPortLabel, labelIn, `pfe-port-label-${port.id}-${uid}`, (m) => m.inspectorPortLabel)
      );

      const portGrid = doc.createElement('div');
      portGrid.className = 'pfe-port-grid';

      const dirSel = doc.createElement('select');
      dirSel.className = 'pfe-select';
      dirSel.disabled = !propEditable;
      dirSel.setAttribute('data-pfe-prop', `port:${port.id}:direction`);
      for (const dirOpt of ['in', 'out'] as const) {
        const o = doc.createElement('option');
        o.value = dirOpt;
        o.textContent = dirOpt;
        dirSel.appendChild(o);
      }
      dirSel.value = port.direction;
      dirSel.addEventListener('change', () => {
        activeTextSession = null;
        opts.onUpdatePort?.(node.id, port.id, { direction: dirSel.value as FlowPortDirection }, true);
      });
      fieldRefs.set(`port:${port.id}:direction`, dirSel);
      portGrid.appendChild(
        makeField(msgs.inspectorPortDirection, dirSel, `pfe-port-dir-${port.id}-${uid}`, (m) => m.inspectorPortDirection)
      );

      const sideSel = doc.createElement('select');
      sideSel.className = 'pfe-select';
      sideSel.disabled = !propEditable;
      sideSel.setAttribute('data-pfe-prop', `port:${port.id}:side`);
      const autoSideOpt = doc.createElement('option');
      autoSideOpt.value = '';
      autoSideOpt.textContent = msgs.inspectorPortSideAuto;
      textUpdaters.push((m) => {
        autoSideOpt.textContent = m.inspectorPortSideAuto;
      });
      sideSel.appendChild(autoSideOpt);
      for (const sideOpt of ['left', 'right', 'top', 'bottom'] as const) {
        const o = doc.createElement('option');
        o.value = sideOpt;
        o.textContent = sideOpt;
        sideSel.appendChild(o);
      }
      sideSel.value = port.side ?? '';
      sideSel.addEventListener('change', () => {
        activeTextSession = null;
        opts.onUpdatePort?.(
          node.id,
          port.id,
          { side: (sideSel.value || undefined) as FlowPortSide | undefined },
          true
        );
      });
      fieldRefs.set(`port:${port.id}:side`, sideSel);
      portGrid.appendChild(
        makeField(msgs.inspectorPortSide, sideSel, `pfe-port-side-${port.id}-${uid}`, (m) => m.inspectorPortSide)
      );

      const typeIn = doc.createElement('input');
      typeIn.type = 'text';
      typeIn.className = 'pfe-input';
      typeIn.value = port.dataType ?? '';
      typeIn.disabled = !propEditable;
      typeIn.setAttribute('data-pfe-prop', `port:${port.id}:dataType`);
      const tSession = `node:${node.id}:port:${port.id}:dataType`;
      typeIn.addEventListener('input', () => {
        const recordHistory = activeTextSession !== tSession;
        activeTextSession = tSession;
        opts.onUpdatePort?.(node.id, port.id, { dataType: typeIn.value }, recordHistory);
      });
      typeIn.addEventListener('blur', () => {
        if (activeTextSession === tSession) activeTextSession = null;
      });
      typeIn.addEventListener('change', () => {
        activeTextSession = null;
      });
      fieldRefs.set(`port:${port.id}:dataType`, typeIn);
      portGrid.appendChild(
        makeField(msgs.inspectorPortType, typeIn, `pfe-port-type-${port.id}-${uid}`, (m) => m.inspectorPortType)
      );

      const capIn = doc.createElement('input');
      capIn.type = 'number';
      capIn.min = '1';
      capIn.className = 'pfe-input';
      capIn.value = port.maxConnections !== undefined ? String(port.maxConnections) : '';
      capIn.disabled = !propEditable;
      capIn.setAttribute('data-pfe-prop', `port:${port.id}:maxConnections`);
      capIn.addEventListener('change', () => {
        activeTextSession = null;
        const raw = capIn.value.trim();
        const num = raw ? Number(raw) : undefined;
        opts.onUpdatePort?.(
          node.id,
          port.id,
          { maxConnections: num !== undefined && Number.isFinite(num) && num >= 1 ? Math.floor(num) : undefined },
          true
        );
      });
      fieldRefs.set(`port:${port.id}:maxConnections`, capIn);
      portGrid.appendChild(
        makeField(msgs.inspectorPortCapacity, capIn, `pfe-port-cap-${port.id}-${uid}`, (m) => m.inspectorPortCapacity)
      );

      card.appendChild(portGrid);
      portsSection.appendChild(card);
    }

    aside.appendChild(portsSection);

    if (node.shape === 'entity' || (node.fields?.length ?? 0) > 0) {
      renderErFieldsSection(makeStructuredHost(propEditable), node);
    }
    if (
      node.shape === 'class' ||
      (node.attributes?.length ?? 0) > 0 ||
      (node.methods?.length ?? 0) > 0
    ) {
      renderClassMembersSections(makeStructuredHost(propEditable), node);
    }

    const delBtn = doc.createElement('button');
    delBtn.type = 'button';
    delBtn.className = 'pfe-btn pfe-btn-danger';
    delBtn.textContent = msgs.deleteSelection;
    textUpdaters.push((m) => {
      delBtn.textContent = m.deleteSelection;
    });
    delBtn.disabled = !propEditable;
    delBtn.setAttribute('data-pfe-inspector-delete', 'true');
    delBtn.addEventListener('click', () => opts.onDeleteSelection());
    aside.appendChild(delBtn);
  };

  const renderEdgeInspector = (edge: FlowEdge, editable: boolean): void => {
    const msgs = opts.getMessages();

    const bindEdgeText = (
      prop: 'label' | 'sourceLabel' | 'targetLabel',
      getLabel: (m: FlowEditorMessages) => string,
      initialVal: string,
      getPlaceholder?: (m: FlowEditorMessages) => string,
      fixedPlaceholder = ''
    ): void => {
      const input = doc.createElement('input');
      input.type = 'text';
      input.className = 'pfe-input';
      input.value = initialVal;
      input.placeholder = getPlaceholder ? getPlaceholder(msgs) : fixedPlaceholder;
      input.disabled = !editable;
      input.setAttribute('data-pfe-prop', prop);
      if (getPlaceholder) {
        textUpdaters.push((m) => {
          input.placeholder = getPlaceholder(m);
        });
      }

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
      aside.appendChild(makeField(getLabel(msgs), input, `pfe-edge-${prop}-${uid}`, getLabel));
    };

    bindEdgeText(
      'label',
      (m) => m.inspectorConnectionLabel,
      edge.label ?? '',
      (m) => m.inspectorConnectionPlaceholder
    );

    const endpointsSection = doc.createElement('div');
    endpointsSection.className = 'pfe-endpoints-section';
    endpointsSection.setAttribute('data-pfe-endpoints-section', 'true');
    const endpointsHeading = doc.createElement('span');
    endpointsHeading.className = 'pfe-field-label';
    endpointsHeading.textContent = msgs.inspectorEndpointsHeading;
    textUpdaters.push((m) => {
      endpointsHeading.textContent = m.inspectorEndpointsHeading;
    });
    endpointsSection.appendChild(endpointsHeading);

    const reconnectErr = doc.createElement('div');
    reconnectErr.className = 'pfe-reconnect-error';
    reconnectErr.setAttribute('role', 'alert');
    reconnectErr.setAttribute('data-pfe-reconnect-error', 'true');
    reconnectErr.hidden = true;

    const repopulatePortOptions = (
      sel: HTMLSelectElement,
      nodeId: string,
      selectedPortId: string | undefined,
      m: FlowEditorMessages
    ): void => {
      const targetN = opts.getState().nodes.find((n) => n.id === nodeId);
      sel.replaceChildren();
      const noneOpt = doc.createElement('option');
      noneOpt.value = '';
      noneOpt.textContent = m.inspectorPortNone;
      sel.appendChild(noneOpt);
      for (const p of targetN?.ports ?? []) {
        const o = doc.createElement('option');
        o.value = p.id;
        o.textContent = p.dataType
          ? `${p.label || p.id} (${p.direction}: ${p.dataType})`
          : `${p.label || p.id} (${p.direction})`;
        sel.appendChild(o);
      }
      sel.value = selectedPortId ?? '';
    };

    const srcNodeSel = doc.createElement('select');
    srcNodeSel.className = 'pfe-select';
    srcNodeSel.disabled = !editable;
    srcNodeSel.setAttribute('data-pfe-prop', 'sourceNodeId');

    const srcPortSel = doc.createElement('select');
    srcPortSel.className = 'pfe-select';
    srcPortSel.disabled = !editable;
    srcPortSel.setAttribute('data-pfe-prop', 'sourcePortId');

    const tgtNodeSel = doc.createElement('select');
    tgtNodeSel.className = 'pfe-select';
    tgtNodeSel.disabled = !editable;
    tgtNodeSel.setAttribute('data-pfe-prop', 'targetNodeId');

    const tgtPortSel = doc.createElement('select');
    tgtPortSel.className = 'pfe-select';
    tgtPortSel.disabled = !editable;
    tgtPortSel.setAttribute('data-pfe-prop', 'targetPortId');

    const populateNodeSelect = (sel: HTMLSelectElement, currentId: string): void => {
      sel.replaceChildren();
      for (const n of opts.getState().nodes) {
        const o = doc.createElement('option');
        o.value = n.id;
        o.textContent = `${n.label || n.id} (${n.id})`;
        sel.appendChild(o);
      }
      sel.value = currentId;
    };

    populateNodeSelect(srcNodeSel, edge.sourceNodeId);
    populateNodeSelect(tgtNodeSel, edge.targetNodeId);
    repopulatePortOptions(srcPortSel, edge.sourceNodeId, edge.sourcePortId, msgs);
    repopulatePortOptions(tgtPortSel, edge.targetNodeId, edge.targetPortId, msgs);

    const syncEndpointControls = (currentEdge: FlowEdge, m: FlowEditorMessages): void => {
      populateNodeSelect(srcNodeSel, currentEdge.sourceNodeId);
      populateNodeSelect(tgtNodeSel, currentEdge.targetNodeId);
      repopulatePortOptions(srcPortSel, currentEdge.sourceNodeId, currentEdge.sourcePortId, m);
      repopulatePortOptions(tgtPortSel, currentEdge.targetNodeId, currentEdge.targetPortId, m);
    };

    const runReconnect = (endpoints: {
      sourceNodeId?: string;
      sourcePortId?: string;
      targetNodeId?: string;
      targetPortId?: string;
    }): void => {
      if (!opts.onReconnectEdge) return;
      const res = opts.onReconnectEdge(edge.id, endpoints);
      const latest = opts.getState().edges.find((e) => e.id === edge.id) ?? edge;
      if (!res.ok) {
        reconnectErr.textContent = res.reason ?? 'Connection rejected.';
        reconnectErr.hidden = false;
        syncEndpointControls(latest, opts.getMessages());
      } else {
        reconnectErr.textContent = '';
        reconnectErr.hidden = true;
        syncEndpointControls(res.edge ?? latest, opts.getMessages());
      }
    };

    srcNodeSel.addEventListener('change', () => {
      const nextNode = opts.getState().nodes.find((n) => n.id === srcNodeSel.value);
      const defaultPort =
        nextNode?.ports?.find((p) => p.direction === 'out')?.id ??
        nextNode?.ports?.[0]?.id ??
        undefined;
      runReconnect({ sourceNodeId: srcNodeSel.value, sourcePortId: defaultPort });
    });
    srcPortSel.addEventListener('change', () => {
      runReconnect({ sourcePortId: srcPortSel.value || undefined });
    });
    tgtNodeSel.addEventListener('change', () => {
      const nextNode = opts.getState().nodes.find((n) => n.id === tgtNodeSel.value);
      const defaultPort =
        nextNode?.ports?.find((p) => p.direction === 'in')?.id ??
        nextNode?.ports?.[0]?.id ??
        undefined;
      runReconnect({ targetNodeId: tgtNodeSel.value, targetPortId: defaultPort });
    });
    tgtPortSel.addEventListener('change', () => {
      runReconnect({ targetPortId: tgtPortSel.value || undefined });
    });

    textUpdaters.push((m, state) => {
      const curEdge = state.edges.find((e) => e.id === edge.id);
      if (curEdge) {
        syncEndpointControls(curEdge, m);
      }
    });

    fieldRefs.set('edge:sourceNodeId', srcNodeSel);
    fieldRefs.set('edge:sourcePortId', srcPortSel);
    fieldRefs.set('edge:targetNodeId', tgtNodeSel);
    fieldRefs.set('edge:targetPortId', tgtPortSel);

    endpointsSection.append(
      makeField(msgs.inspectorSourceNode, srcNodeSel, `pfe-edge-src-node-${uid}`, (m) => m.inspectorSourceNode),
      makeField(msgs.inspectorSourcePort, srcPortSel, `pfe-edge-src-port-${uid}`, (m) => m.inspectorSourcePort),
      makeField(msgs.inspectorTargetNode, tgtNodeSel, `pfe-edge-tgt-node-${uid}`, (m) => m.inspectorTargetNode),
      makeField(msgs.inspectorTargetPort, tgtPortSel, `pfe-edge-tgt-port-${uid}`, (m) => m.inspectorTargetPort),
      reconnectErr
    );
    aside.appendChild(endpointsSection);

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
    customOpt.textContent = msgs.inspectorCustomMarkers;
    textUpdaters.push((m) => {
      customOpt.textContent = m.inspectorCustomMarkers;
    });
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
    aside.appendChild(makeField(msgs.inspectorCardinality, cardSelect, `pfe-edge-card-${uid}`, (m) => m.inspectorCardinality));

    const makeMarkerSelect = (
      prop: 'markerStart' | 'markerEnd',
      getLabel: (m: FlowEditorMessages) => string,
      initial: FlowEdgeMarker
    ): void => {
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
      aside.appendChild(makeField(getLabel(msgs), sel, `pfe-edge-${prop}-${uid}`, getLabel));
    };

    makeMarkerSelect('markerStart', (m) => m.inspectorSourceMarker, edge.markerStart ?? 'none');
    makeMarkerSelect('markerEnd', (m) => m.inspectorTargetMarker, edge.markerEnd ?? 'arrow');

    bindEdgeText('sourceLabel', (m) => m.inspectorSourceMultiplicity, edge.sourceLabel ?? '', undefined, 'e.g. 1, 0..1');
    bindEdgeText('targetLabel', (m) => m.inspectorTargetMultiplicity, edge.targetLabel ?? '', undefined, 'e.g. 0..*, 1..*');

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
    aside.appendChild(makeField(msgs.inspectorLineStyle, lineStyleSelect, `pfe-edge-linestyle-${uid}`, (m) => m.inspectorLineStyle));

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
    aside.appendChild(makeField(msgs.inspectorRouting, routingSelect, `pfe-edge-routing-${uid}`, (m) => m.inspectorRouting));

    const bendSection = doc.createElement('div');
    bendSection.className = 'pfe-ports-section';
    bendSection.setAttribute('data-pfe-section', 'edge-bends');
    const bendTitle = doc.createElement('span');
    bendTitle.className = 'pfe-field-label';
    bendTitle.textContent = msgs.inspectorBendsHeading;
    textUpdaters.push((m) => {
      bendTitle.textContent = m.inspectorBendsHeading;
    });
    const wpCount = edge.waypoints?.length ?? 0;
    const bendHint = doc.createElement('p');
    bendHint.className = 'pfe-hint';
    bendHint.setAttribute('data-pfe-edge-bends-count', 'true');
    bendHint.textContent = msgs.inspectorBendsCount.replace('{count}', String(wpCount));
    textUpdaters.push((m, s) => {
      const liveEdge = s.edges.find((ed) => ed.id === edge.id);
      bendHint.textContent = m.inspectorBendsCount.replace(
        '{count}',
        String(liveEdge?.waypoints?.length ?? 0)
      );
    });
    const bendRow = doc.createElement('div');
    bendRow.className = 'pfe-port-grid';
    const addBendBtn = doc.createElement('button');
    addBendBtn.type = 'button';
    addBendBtn.className = 'pfe-btn';
    addBendBtn.disabled = !editable;
    addBendBtn.textContent = msgs.inspectorAddBend;
    addBendBtn.setAttribute('data-pfe-edge-action', 'add-waypoint');
    textUpdaters.push((m) => {
      addBendBtn.textContent = m.inspectorAddBend;
    });
    addBendBtn.addEventListener('click', () => opts.onAddEdgeWaypoint?.(edge.id));
    const resetBendBtn = doc.createElement('button');
    resetBendBtn.type = 'button';
    resetBendBtn.className = 'pfe-btn';
    resetBendBtn.disabled = !editable || wpCount === 0;
    resetBendBtn.textContent = msgs.inspectorResetBends;
    resetBendBtn.setAttribute('data-pfe-edge-action', 'reset-waypoints');
    textUpdaters.push((m, s) => {
      const liveEdge = s.edges.find((ed) => ed.id === edge.id);
      resetBendBtn.disabled = !editable || (liveEdge?.waypoints?.length ?? 0) === 0;
      resetBendBtn.textContent = m.inspectorResetBends;
    });
    resetBendBtn.addEventListener('click', () => opts.onResetEdgeWaypoints?.(edge.id));
    bendRow.append(addBendBtn, resetBendBtn);
    bendSection.append(bendTitle, bendHint, bendRow);
    aside.appendChild(bendSection);

    const delBtn = doc.createElement('button');
    delBtn.type = 'button';
    delBtn.className = 'pfe-btn pfe-btn-danger';
    delBtn.textContent = msgs.deleteSelection;
    textUpdaters.push((m) => {
      delBtn.textContent = m.deleteSelection;
    });
    delBtn.disabled = !editable;
    delBtn.setAttribute('data-pfe-inspector-delete', 'true');
    delBtn.addEventListener('click', () => opts.onDeleteSelection());
    aside.appendChild(delBtn);
  };

  const renderMulti = (state: PallattuFlowState, editable: boolean): void => {
    const msgs = opts.getMessages();
    const nodeCount = state.selectedNodeIds.length;
    const edgeCount = state.selectedEdgeIds.length;
    const summary = doc.createElement('p');
    summary.className = 'pfe-hint';
    summary.textContent = msgs.multiSelectionSummary
      .replace('{nodes}', String(nodeCount))
      .replace('{edges}', String(edgeCount));
    textUpdaters.push((m, s) => {
      summary.textContent = m.multiSelectionSummary
        .replace('{nodes}', String(s.selectedNodeIds.length))
        .replace('{edges}', String(s.selectedEdgeIds.length));
    });
    aside.appendChild(summary);

    const allLocked =
      edgeCount === 0 &&
      nodeCount > 0 &&
      state.selectedNodeIds.every((id) => state.nodes.find((n) => n.id === id)?.locked);
    const unlockedSelectedNodes = state.selectedNodeIds.filter(
      (id) => !state.nodes.find((n) => n.id === id)?.locked
    );

    if (nodeCount > 0) {
      const actionGrid = doc.createElement('div');
      actionGrid.className = 'pfe-port-grid';

      const dupBtn = doc.createElement('button');
      dupBtn.type = 'button';
      dupBtn.className = 'pfe-btn';
      dupBtn.disabled = !editable;
      dupBtn.setAttribute('data-pfe-action', 'duplicate');
      dupBtn.textContent = msgs.inspectorDuplicateSelection;
      dupBtn.addEventListener('click', () => opts.onDuplicateSelection?.());

      const grpBtn = doc.createElement('button');
      grpBtn.type = 'button';
      grpBtn.className = 'pfe-btn';
      grpBtn.disabled = !editable;
      grpBtn.setAttribute('data-pfe-action', 'group-selection');
      grpBtn.textContent = msgs.inspectorGroupSelection;
      grpBtn.addEventListener('click', () => opts.onCreateGroupFromSelection?.());

      textUpdaters.push((m) => {
        dupBtn.textContent = m.inspectorDuplicateSelection;
        grpBtn.textContent = m.inspectorGroupSelection;
      });
      actionGrid.append(dupBtn, grpBtn);
      aside.appendChild(actionGrid);
    }

    if (unlockedSelectedNodes.length >= 2) {
      const alignSec = doc.createElement('div');
      alignSec.className = 'pfe-ports-section';
      alignSec.setAttribute('data-pfe-align-section', 'true');

      const alignHead = doc.createElement('span');
      alignHead.className = 'pfe-field-label';
      alignHead.textContent = msgs.inspectorAlignHeading;
      textUpdaters.push((m) => {
        alignHead.textContent = m.inspectorAlignHeading;
      });
      alignSec.appendChild(alignHead);

      const alignGrid = doc.createElement('div');
      alignGrid.className = 'pfe-port-grid';
      const alignCmds: Array<{ cmd: FlowAlignCommand; label: string }> = [
        { cmd: 'left', label: 'Left' },
        { cmd: 'centerX', label: 'Center X' },
        { cmd: 'right', label: 'Right' },
        { cmd: 'top', label: 'Top' },
        { cmd: 'centerY', label: 'Center Y' },
        { cmd: 'bottom', label: 'Bottom' },
      ];
      for (const item of alignCmds) {
        const b = doc.createElement('button');
        b.type = 'button';
        b.className = 'pfe-btn';
        b.disabled = !editable;
        b.setAttribute('data-pfe-align', item.cmd);
        b.textContent = item.label;
        b.addEventListener('mouseenter', () => opts.onPreviewTransform?.({ kind: 'align', command: item.cmd }));
        b.addEventListener('focus', () => opts.onPreviewTransform?.({ kind: 'align', command: item.cmd }));
        b.addEventListener('mouseleave', () => opts.onPreviewTransform?.(null));
        b.addEventListener('blur', () => opts.onPreviewTransform?.(null));
        b.addEventListener('click', () => opts.onAlignSelection?.(item.cmd));
        alignGrid.appendChild(b);
      }
      alignSec.appendChild(alignGrid);

      if (unlockedSelectedNodes.length >= 3) {
        const distHead = doc.createElement('span');
        distHead.className = 'pfe-field-label';
        distHead.textContent = msgs.inspectorDistributeHeading;
        textUpdaters.push((m) => {
          distHead.textContent = m.inspectorDistributeHeading;
        });
        alignSec.appendChild(distHead);

        const distGrid = doc.createElement('div');
        distGrid.className = 'pfe-port-grid';
        for (const item of [
          { axis: 'horizontal' as const, label: 'Horizontal' },
          { axis: 'vertical' as const, label: 'Vertical' },
        ]) {
          const b = doc.createElement('button');
          b.type = 'button';
          b.className = 'pfe-btn';
          b.disabled = !editable;
          b.setAttribute('data-pfe-distribute', item.axis);
          b.textContent = item.label;
          b.addEventListener('mouseenter', () => opts.onPreviewTransform?.({ kind: 'distribute', axis: item.axis }));
          b.addEventListener('focus', () => opts.onPreviewTransform?.({ kind: 'distribute', axis: item.axis }));
          b.addEventListener('mouseleave', () => opts.onPreviewTransform?.(null));
          b.addEventListener('blur', () => opts.onPreviewTransform?.(null));
          b.addEventListener('click', () => opts.onDistributeSelection?.(item.axis));
          distGrid.appendChild(b);
        }
        alignSec.appendChild(distGrid);
      }

      const sizeHead = doc.createElement('span');
      sizeHead.className = 'pfe-field-label';
      sizeHead.textContent = msgs.inspectorMatchSizeHeading;
      textUpdaters.push((m) => {
        sizeHead.textContent = m.inspectorMatchSizeHeading;
      });
      alignSec.appendChild(sizeHead);

      const matchGrid = doc.createElement('div');
      matchGrid.className = 'pfe-port-grid';
      for (const item of [
        { mode: 'width' as const, label: 'Width' },
        { mode: 'height' as const, label: 'Height' },
        { mode: 'both' as const, label: 'Both' },
      ]) {
        const b = doc.createElement('button');
        b.type = 'button';
        b.className = 'pfe-btn';
        b.disabled = !editable;
        b.setAttribute('data-pfe-match-size', item.mode);
        b.textContent = item.label;
        b.addEventListener('mouseenter', () => opts.onPreviewTransform?.({ kind: 'match', mode: item.mode }));
        b.addEventListener('focus', () => opts.onPreviewTransform?.({ kind: 'match', mode: item.mode }));
        b.addEventListener('mouseleave', () => opts.onPreviewTransform?.(null));
        b.addEventListener('blur', () => opts.onPreviewTransform?.(null));
        b.addEventListener('click', () => opts.onMatchSelectionSize?.(item.mode));
        matchGrid.appendChild(b);
      }
      alignSec.appendChild(matchGrid);
      aside.appendChild(alignSec);
    }

    const delBtn = doc.createElement('button');
    delBtn.type = 'button';
    delBtn.className = 'pfe-btn pfe-btn-danger';
    delBtn.textContent = msgs.deleteSelection;
    textUpdaters.push((m) => {
      delBtn.textContent = m.deleteSelection;
    });
    delBtn.disabled = !editable || allLocked;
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
    let targetSequence: FlowSequenceDiagram | undefined;

    if (selNodes.length === 1 && selEdges.length === 0) {
      targetNode = state.nodes.find((n) => n.id === selNodes[0]);
      if (targetNode) {
        const portKey = (targetNode.ports ?? []).map((p) => p.id).join(',');
        const groupKey = state.groups.map((g) => g.id).join(',');
        const fCount = targetNode.fields?.length ?? 0;
        const aCount = targetNode.attributes?.length ?? 0;
        const mCount = targetNode.methods?.length ?? 0;
        nextKey = `node:${targetNode.id}:${targetNode.shape ?? 'rounded'}:${editable ? 'rw' : 'ro'}:${targetNode.locked ? 'locked' : 'unlocked'}:${portKey}:${groupKey}:${fCount}:${aCount}:${mCount}:${structureVersion}`;
      }
    } else if (selEdges.length === 1 && selNodes.length === 0) {
      targetEdge = state.edges.find((e) => e.id === selEdges[0]);
      if (targetEdge) nextKey = `edge:${targetEdge.id}:${targetEdge.waypoints?.length ?? 0}:${editable ? 'rw' : 'ro'}`;
    } else if (selNodes.length + selEdges.length > 0) {
      const allLocked =
        selEdges.length === 0 &&
        selNodes.length > 0 &&
        selNodes.every((id) => state.nodes.find((n) => n.id === id)?.locked);
      const unlockedCount = selNodes.filter((id) => !state.nodes.find((n) => n.id === id)?.locked).length;
      nextKey = `multi:${selNodes.length}:${selEdges.length}:${unlockedCount}:${editable ? 'rw' : 'ro'}:${allLocked ? 'locked' : 'unlocked'}`;
    } else if (state.sequence) {
      targetSequence = state.sequence;
      nextKey = `sequence:${editable ? 'rw' : 'ro'}:${targetSequence.participants.length}:${targetSequence.messages.length}:${structureVersion}`;
    } else {
      const groupKey = state.groups.map((g) => g.id).join(',');
      nextKey = `none:${editable ? 'rw' : 'ro'}:${groupKey}`;
    }

    if (nextKey !== renderedKey) {
      const active = getActiveElement();
      const focusedProp =
        active && aside.contains(active) ? active.getAttribute('data-pfe-prop') : null;
      renderedKey = nextKey;
      activeTextSession = null;
      fieldRefs.clear();
      textUpdaters.length = 0;
      aside.replaceChildren();

      const heading = doc.createElement('h2');
      heading.className = 'pfe-panel-title';
      heading.textContent = msgs.inspectorLabel;
      textUpdaters.push((m) => {
        heading.textContent = m.inspectorLabel;
      });
      aside.appendChild(heading);

      if (targetNode) {
        renderNodeInspector(targetNode, editable);
      } else if (targetEdge) {
        renderEdgeInspector(targetEdge, editable);
      } else if (selNodes.length + selEdges.length > 0) {
        renderMulti(state, editable);
      } else if (targetSequence) {
        renderSequenceInspector(makeStructuredHost(editable), targetSequence);
      } else {
        renderNone(editable);
      }

      if (focusedProp) {
        const nextFocus = fieldRefs.get(`node:${focusedProp}`) ?? fieldRefs.get(focusedProp);
        if (nextFocus && 'focus' in nextFocus && typeof nextFocus.focus === 'function') {
          nextFocus.focus({ preventScroll: true });
        }
      }
      return;
    }

    for (const updateText of textUpdaters) {
      updateText(msgs, state);
    }

    if (targetNode) {
      const resolvedSize = resolveNodeSize(targetNode, DEFAULT_FLOW_NODE_WIDTH, DEFAULT_FLOW_NODE_HEIGHT);
      setInputValueSafe('node:label', targetNode.label);
      setInputValueSafe('node:subtitle', targetNode.subtitle ?? '');
      setInputValueSafe('node:x', String(Math.round(targetNode.x)));
      setInputValueSafe('node:y', String(Math.round(targetNode.y)));
      setInputValueSafe('node:width', String(Math.round(resolvedSize.width)));
      setInputValueSafe('node:height', String(Math.round(resolvedSize.height)));
      setInputValueSafe('node:groupId', targetNode.groupId ?? '');
      setInputValueSafe('node:shape', targetNode.shape ?? 'rounded');
      setInputValueSafe('node:icon', targetNode.icon ?? '');
      setInputValueSafe('node:color', targetNode.color ?? '');
      setInputValueSafe('node:stereotype', targetNode.stereotype ?? '');
      for (const p of targetNode.ports ?? []) {
        setInputValueSafe(`port:${p.id}:label`, p.label ?? '');
        setInputValueSafe(`port:${p.id}:direction`, p.direction);
        setInputValueSafe(`port:${p.id}:side`, p.side ?? '');
        setInputValueSafe(`port:${p.id}:dataType`, p.dataType ?? '');
        setInputValueSafe(`port:${p.id}:maxConnections`, p.maxConnections !== undefined ? String(p.maxConnections) : '');
      }
      updateSwatchesSafe(targetNode.color ?? '');
      const lockEl = fieldRefs.get('node:locked') as HTMLInputElement | undefined;
      if (lockEl) lockEl.checked = Boolean(targetNode.locked);
      if (targetNode.shape === 'entity' || (targetNode.fields?.length ?? 0) > 0) {
        syncErFieldsValues(makeStructuredHost(!targetNode.locked && editable), targetNode);
      }
      if (
        targetNode.shape === 'class' ||
        (targetNode.attributes?.length ?? 0) > 0 ||
        (targetNode.methods?.length ?? 0) > 0
      ) {
        syncClassMembersValues(makeStructuredHost(!targetNode.locked && editable), targetNode);
      }
    } else if (targetEdge) {
      setInputValueSafe('edge:label', targetEdge.label ?? '');
      setInputValueSafe('edge:cardinality', detectCardinalityPresetId(targetEdge));
      setInputValueSafe('edge:markerStart', targetEdge.markerStart ?? 'none');
      setInputValueSafe('edge:markerEnd', targetEdge.markerEnd ?? 'arrow');
      setInputValueSafe('edge:sourceLabel', targetEdge.sourceLabel ?? '');
      setInputValueSafe('edge:targetLabel', targetEdge.targetLabel ?? '');
      setInputValueSafe('edge:lineStyle', targetEdge.lineStyle ?? 'solid');
      setInputValueSafe('edge:routing', targetEdge.routing ?? 'bezier');
    } else if (targetSequence) {
      syncSequenceInspectorValues(makeStructuredHost(editable), targetSequence);
    } else {
      setInputValueSafe('direction', opts.getDirection());
      const snapCheck = fieldRefs.get('snapToGrid') as HTMLInputElement | undefined;
      if (snapCheck) snapCheck.checked = opts.getSnapToGrid();
      for (const g of state.groups) {
        setInputValueSafe(`group:${g.id}:label`, g.label);
        setInputValueSafe(`group:${g.id}:parentGroupId`, g.parentGroupId ?? '');
      }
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
