import type { FlowEditorMessages } from './editor-model.js';
import {
  addClassMember,
  addEntityField,
  addSequenceMessage,
  addSequenceParticipant,
  removeClassMember,
  removeEntityField,
  removeSequenceMessage,
  removeSequenceParticipant,
  reorderClassMember,
  reorderEntityField,
  reorderSequenceMessage,
  reorderSequenceParticipant,
  updateClassMember,
  updateEntityField,
  updateSequenceMessage,
  updateSequenceParticipant,
} from './structured-ops.js';
import type {
  FlowClassMember,
  FlowEntityField,
  FlowNode,
  FlowSequenceArrowStyle,
  FlowSequenceDiagram,
  FlowSequenceParticipantKind,
} from './types.js';
import type { PallattuFlowState } from './ui-types.js';

export interface StructuredInspectorHost {
  doc: Document;
  aside: HTMLElement;
  editable: boolean;
  fieldRefs: Map<string, HTMLElement>;
  textUpdaters: Array<(msgs: FlowEditorMessages, state: PallattuFlowState) => void>;
  getMessages: () => FlowEditorMessages;
  getState: () => PallattuFlowState;
  getActiveSession: () => string | null;
  setActiveSession: (session: string | null) => void;
  setInputValueSafe: (key: string, value: string) => void;
  getActiveElement: () => Element | null;
  bumpStructureVersion: () => void;
  onUpdateNode: (nodeId: string, patch: Partial<Omit<FlowNode, 'id'>>, recordHistory: boolean) => void;
  onUpdateSequence?: (next: FlowSequenceDiagram, recordHistory: boolean) => void;
}

function makeCompactBtn(
  doc: Document,
  label: string,
  ariaLabel: string,
  disabled: boolean,
  onClick: () => void,
  extraAttrs: Record<string, string> = {}
): HTMLButtonElement {
  const btn = doc.createElement('button');
  btn.type = 'button';
  btn.className = 'pfe-btn pfe-btn-compact';
  btn.textContent = label;
  btn.setAttribute('aria-label', ariaLabel);
  btn.disabled = disabled;
  for (const [k, v] of Object.entries(extraAttrs)) {
    btn.setAttribute(k, v);
  }
  btn.addEventListener('click', onClick);
  return btn;
}

function populateParticipantOptions(
  doc: Document,
  select: HTMLSelectElement,
  diagram: FlowSequenceDiagram,
  selectedValue: string
): void {
  const currentOpts = [...select.options].map((o) => `${o.value}\0${o.textContent ?? ''}`).join('|');
  const nextOpts = diagram.participants.map((p) => `${p.id}\0${p.label} (${p.id})`).join('|');
  if (currentOpts !== nextOpts) {
    select.replaceChildren();
    for (const p of diagram.participants) {
      const opt = doc.createElement('option');
      opt.value = p.id;
      opt.textContent = `${p.label} (${p.id})`;
      select.appendChild(opt);
    }
  }
  if (select.value !== selectedValue) {
    select.value = selectedValue;
  }
}

export function renderErFieldsSection(host: StructuredInspectorHost, node: FlowNode): void {
  const { doc, aside, editable, fieldRefs, textUpdaters } = host;
  const msgs = host.getMessages();

  const section = doc.createElement('div');
  section.className = 'pfe-ports-section';
  section.setAttribute('data-pfe-section', 'er-fields');

  const header = doc.createElement('div');
  header.className = 'pfe-section-header';
  const title = doc.createElement('span');
  title.className = 'pfe-field-label';
  title.textContent = msgs.inspectorErFieldsHeading;
  const addBtn = doc.createElement('button');
  addBtn.type = 'button';
  addBtn.className = 'pfe-btn';
  addBtn.disabled = !editable;
  addBtn.setAttribute('data-pfe-er-add', 'true');
  addBtn.textContent = msgs.inspectorAddField;
  textUpdaters.push((m) => {
    title.textContent = m.inspectorErFieldsHeading;
    addBtn.textContent = m.inspectorAddField;
  });

  const errorBanner = doc.createElement('div');
  errorBanner.className = 'pfe-reconnect-error';
  errorBanner.setAttribute('role', 'alert');
  errorBanner.setAttribute('data-pfe-er-error', 'true');
  errorBanner.hidden = true;

  const showErr = (reason: string | null): void => {
    if (reason) {
      errorBanner.textContent = reason;
      errorBanner.hidden = false;
    } else {
      errorBanner.textContent = '';
      errorBanner.hidden = true;
    }
  };

  addBtn.addEventListener('click', () => {
    host.setActiveSession(null);
    const liveFields = host.getState().nodes.find((n) => n.id === node.id)?.fields;
    const res = addEntityField(liveFields);
    if (!res.ok) {
      showErr(res.reason);
      return;
    }
    showErr(null);
    host.bumpStructureVersion();
    host.onUpdateNode(node.id, { fields: res.value }, true);
  });

  header.append(title, addBtn);
  section.append(header, errorBanner);

  const fields = node.fields ?? [];
  for (let idx = 0; idx < fields.length; idx++) {
    const field = fields[idx]!;
    const card = doc.createElement('div');
    card.className = 'pfe-port-card';
    card.setAttribute('data-pfe-er-row', String(idx));

    const head = doc.createElement('div');
    head.className = 'pfe-port-card-head';
    const rowTitle = doc.createElement('span');
    rowTitle.textContent = `#${idx + 1}`;
    const actions = doc.createElement('div');
    actions.className = 'pfe-row-actions';

    actions.append(
      makeCompactBtn(
        doc,
        msgs.inspectorMoveUpAction,
        `Move field ${idx + 1} up`,
        !editable || idx === 0,
        () => {
          host.setActiveSession(null);
          const liveFields = host.getState().nodes.find((n) => n.id === node.id)?.fields;
          const res = reorderEntityField(liveFields, idx, idx - 1);
          if (!res.ok) return;
          showErr(null);
          host.bumpStructureVersion();
          host.onUpdateNode(node.id, { fields: res.value }, true);
        },
        { 'data-pfe-er-up': String(idx) }
      ),
      makeCompactBtn(
        doc,
        msgs.inspectorMoveDownAction,
        `Move field ${idx + 1} down`,
        !editable || idx === fields.length - 1,
        () => {
          host.setActiveSession(null);
          const liveFields = host.getState().nodes.find((n) => n.id === node.id)?.fields;
          const res = reorderEntityField(liveFields, idx, idx + 1);
          if (!res.ok) return;
          showErr(null);
          host.bumpStructureVersion();
          host.onUpdateNode(node.id, { fields: res.value }, true);
        },
        { 'data-pfe-er-down': String(idx) }
      ),
      makeCompactBtn(
        doc,
        msgs.inspectorRemovePort,
        `Remove field ${idx + 1}`,
        !editable,
        () => {
          host.setActiveSession(null);
          const liveFields = host.getState().nodes.find((n) => n.id === node.id)?.fields;
          const res = removeEntityField(liveFields, idx);
          if (!res.ok) return;
          showErr(null);
          host.bumpStructureVersion();
          host.onUpdateNode(node.id, { fields: res.value }, true);
        },
        { 'data-pfe-er-remove': String(idx) }
      )
    );
    head.append(rowTitle, actions);
    card.appendChild(head);

    const grid = doc.createElement('div');
    grid.className = 'pfe-port-grid';

    const nameIn = doc.createElement('input');
    nameIn.type = 'text';
    nameIn.className = 'pfe-input';
    nameIn.value = field.name;
    nameIn.disabled = !editable;
    nameIn.setAttribute('aria-label', `Field ${idx + 1} name`);
    nameIn.setAttribute('data-pfe-prop', `er:${idx}:name`);
    const nSession = `node:${node.id}:er:${idx}:name`;
    nameIn.addEventListener('input', () => {
      const liveFields = host.getState().nodes.find((n) => n.id === node.id)?.fields;
      const res = updateEntityField(liveFields, idx, { name: nameIn.value });
      if (!res.ok) {
        showErr(res.reason);
        return;
      }
      showErr(null);
      const recordHistory = host.getActiveSession() !== nSession;
      host.setActiveSession(nSession);
      host.onUpdateNode(node.id, { fields: res.value }, recordHistory);
    });
    nameIn.addEventListener('blur', () => {
      if (host.getActiveSession() === nSession) host.setActiveSession(null);
    });
    fieldRefs.set(`er:${idx}:name`, nameIn);

    const typeIn = doc.createElement('input');
    typeIn.type = 'text';
    typeIn.className = 'pfe-input';
    typeIn.value = field.type ?? '';
    typeIn.placeholder = 'type (e.g. uuid, string)';
    typeIn.disabled = !editable;
    typeIn.setAttribute('aria-label', `Field ${idx + 1} type`);
    typeIn.setAttribute('data-pfe-prop', `er:${idx}:type`);
    const tSession = `node:${node.id}:er:${idx}:type`;
    typeIn.addEventListener('input', () => {
      const liveFields = host.getState().nodes.find((n) => n.id === node.id)?.fields;
      const res = updateEntityField(liveFields, idx, { type: typeIn.value });
      if (!res.ok) {
        showErr(res.reason);
        return;
      }
      showErr(null);
      const recordHistory = host.getActiveSession() !== tSession;
      host.setActiveSession(tSession);
      host.onUpdateNode(node.id, { fields: res.value }, recordHistory);
    });
    typeIn.addEventListener('blur', () => {
      if (host.getActiveSession() === tSession) host.setActiveSession(null);
    });
    fieldRefs.set(`er:${idx}:type`, typeIn);

    const keySel = doc.createElement('select');
    keySel.className = 'pfe-select';
    keySel.disabled = !editable;
    keySel.setAttribute('aria-label', `Field ${idx + 1} key`);
    keySel.setAttribute('data-pfe-prop', `er:${idx}:key`);
    for (const k of ['', 'PK', 'FK', 'UK'] as const) {
      const opt = doc.createElement('option');
      opt.value = k;
      opt.textContent = k || 'None';
      keySel.appendChild(opt);
    }
    keySel.value = field.key ?? '';
    keySel.addEventListener('change', () => {
      host.setActiveSession(null);
      const liveFields = host.getState().nodes.find((n) => n.id === node.id)?.fields;
      const nextKeyVal = (keySel.value || undefined) as FlowEntityField['key'];
      const res = updateEntityField(liveFields, idx, { key: nextKeyVal });
      if (!res.ok) {
        showErr(res.reason);
        return;
      }
      showErr(null);
      host.onUpdateNode(node.id, { fields: res.value }, true);
    });
    fieldRefs.set(`er:${idx}:key`, keySel);

    const nullLabel = doc.createElement('label');
    nullLabel.className = 'pfe-checkbox-row';
    const nullCheck = doc.createElement('input');
    nullCheck.type = 'checkbox';
    nullCheck.checked = Boolean(field.nullable);
    nullCheck.disabled = !editable;
    nullCheck.setAttribute('aria-label', `Field ${idx + 1} nullable`);
    nullCheck.setAttribute('data-pfe-prop', `er:${idx}:nullable`);
    nullCheck.addEventListener('change', () => {
      host.setActiveSession(null);
      const liveFields = host.getState().nodes.find((n) => n.id === node.id)?.fields;
      const res = updateEntityField(liveFields, idx, { nullable: nullCheck.checked });
      if (!res.ok) return;
      showErr(null);
      host.onUpdateNode(node.id, { fields: res.value }, true);
    });
    fieldRefs.set(`er:${idx}:nullable`, nullCheck);
    const nullTxt = doc.createElement('span');
    nullTxt.textContent = 'Nullable';
    nullLabel.append(nullCheck, nullTxt);

    grid.append(nameIn, typeIn, keySel, nullLabel);
    card.appendChild(grid);
    section.appendChild(card);
  }

  aside.appendChild(section);
}

export function syncErFieldsValues(host: StructuredInspectorHost, node: FlowNode): void {
  const fields = node.fields ?? [];
  for (let idx = 0; idx < fields.length; idx++) {
    const f = fields[idx]!;
    host.setInputValueSafe(`er:${idx}:name`, f.name);
    host.setInputValueSafe(`er:${idx}:type`, f.type ?? '');
    host.setInputValueSafe(`er:${idx}:key`, f.key ?? '');
    const nullCheck = host.fieldRefs.get(`er:${idx}:nullable`) as HTMLInputElement | undefined;
    if (nullCheck) nullCheck.checked = Boolean(f.nullable);
  }
}

export function renderClassMembersSections(host: StructuredInspectorHost, node: FlowNode): void {
  const { doc, aside, editable, fieldRefs, textUpdaters } = host;
  const msgs = host.getMessages();

  const sharedErr = doc.createElement('div');
  sharedErr.className = 'pfe-reconnect-error';
  sharedErr.setAttribute('role', 'alert');
  sharedErr.setAttribute('data-pfe-class-error', 'true');
  sharedErr.hidden = true;
  aside.appendChild(sharedErr);

  const showErr = (reason: string | null): void => {
    if (reason) {
      sharedErr.textContent = reason;
      sharedErr.hidden = false;
    } else {
      sharedErr.textContent = '';
      sharedErr.hidden = true;
    }
  };

  const buildGroup = (kind: 'attribute' | 'method', list: readonly FlowClassMember[] | undefined): void => {
    const isMethod = kind === 'method';
    const propKey = isMethod ? 'methods' : 'attributes';
    const section = doc.createElement('div');
    section.className = 'pfe-ports-section';
    section.setAttribute('data-pfe-section', isMethod ? 'class-methods' : 'class-attributes');

    const header = doc.createElement('div');
    header.className = 'pfe-section-header';
    const title = doc.createElement('span');
    title.className = 'pfe-field-label';
    title.textContent = isMethod ? msgs.inspectorClassMethodsHeading : msgs.inspectorClassAttributesHeading;
    const addBtn = doc.createElement('button');
    addBtn.type = 'button';
    addBtn.className = 'pfe-btn';
    addBtn.disabled = !editable;
    addBtn.setAttribute(isMethod ? 'data-pfe-class-add-method' : 'data-pfe-class-add-attr', 'true');
    addBtn.textContent = isMethod ? msgs.inspectorAddMethod : msgs.inspectorAddAttribute;
    textUpdaters.push((m) => {
      title.textContent = isMethod ? m.inspectorClassMethodsHeading : m.inspectorClassAttributesHeading;
      addBtn.textContent = isMethod ? m.inspectorAddMethod : m.inspectorAddAttribute;
    });
    addBtn.addEventListener('click', () => {
      host.setActiveSession(null);
      const liveNode = host.getState().nodes.find((n) => n.id === node.id);
      const liveList = isMethod ? liveNode?.methods : liveNode?.attributes;
      const res = addClassMember(liveList, kind);
      if (!res.ok) {
        showErr(res.reason);
        return;
      }
      showErr(null);
      host.bumpStructureVersion();
      host.onUpdateNode(node.id, { [propKey]: res.value }, true);
    });
    header.append(title, addBtn);
    section.appendChild(header);

    const rows = list ?? [];
    for (let idx = 0; idx < rows.length; idx++) {
      const m = rows[idx]!;
      const card = doc.createElement('div');
      card.className = 'pfe-port-card';
      card.setAttribute(isMethod ? 'data-pfe-class-method-row' : 'data-pfe-class-attr-row', String(idx));

      const head = doc.createElement('div');
      head.className = 'pfe-port-card-head';
      const labelSpan = doc.createElement('span');
      labelSpan.textContent = `${isMethod ? 'method' : 'attr'} #${idx + 1}`;
      const actions = doc.createElement('div');
      actions.className = 'pfe-row-actions';
      actions.append(
        makeCompactBtn(
          doc,
          msgs.inspectorMoveUpAction,
          `Move ${kind} ${idx + 1} up`,
          !editable || idx === 0,
          () => {
            host.setActiveSession(null);
            const liveNode = host.getState().nodes.find((n) => n.id === node.id);
            const liveList = isMethod ? liveNode?.methods : liveNode?.attributes;
            const res = reorderClassMember(liveList, idx, idx - 1);
            if (!res.ok) return;
            showErr(null);
            host.bumpStructureVersion();
            host.onUpdateNode(node.id, { [propKey]: res.value }, true);
          },
          { [`data-pfe-class-${kind}-up`]: String(idx) }
        ),
        makeCompactBtn(
          doc,
          msgs.inspectorMoveDownAction,
          `Move ${kind} ${idx + 1} down`,
          !editable || idx === rows.length - 1,
          () => {
            host.setActiveSession(null);
            const liveNode = host.getState().nodes.find((n) => n.id === node.id);
            const liveList = isMethod ? liveNode?.methods : liveNode?.attributes;
            const res = reorderClassMember(liveList, idx, idx + 1);
            if (!res.ok) return;
            showErr(null);
            host.bumpStructureVersion();
            host.onUpdateNode(node.id, { [propKey]: res.value }, true);
          },
          { [`data-pfe-class-${kind}-down`]: String(idx) }
        ),
        makeCompactBtn(
          doc,
          msgs.inspectorRemovePort,
          `Remove ${kind} ${idx + 1}`,
          !editable,
          () => {
            host.setActiveSession(null);
            const liveNode = host.getState().nodes.find((n) => n.id === node.id);
            const liveList = isMethod ? liveNode?.methods : liveNode?.attributes;
            const res = removeClassMember(liveList, idx);
            if (!res.ok) return;
            showErr(null);
            host.bumpStructureVersion();
            host.onUpdateNode(node.id, { [propKey]: res.value }, true);
          },
          { [`data-pfe-class-${kind}-remove`]: String(idx) }
        )
      );
      head.append(labelSpan, actions);
      card.appendChild(head);

      const grid = doc.createElement('div');
      grid.className = 'pfe-port-grid';

      const visSel = doc.createElement('select');
      visSel.className = 'pfe-select';
      visSel.disabled = !editable;
      visSel.setAttribute('aria-label', `${kind} ${idx + 1} visibility`);
      visSel.setAttribute('data-pfe-prop', `class:${kind}:${idx}:vis`);
      for (const vis of ['+', '-', '#', '~'] as const) {
        const opt = doc.createElement('option');
        opt.value = vis;
        opt.textContent = vis;
        visSel.appendChild(opt);
      }
      visSel.value = m.visibility ?? '+';
      visSel.addEventListener('change', () => {
        host.setActiveSession(null);
        const liveNode = host.getState().nodes.find((n) => n.id === node.id);
        const liveList = isMethod ? liveNode?.methods : liveNode?.attributes;
        const res = updateClassMember(liveList, kind, idx, {
          visibility: visSel.value as FlowClassMember['visibility'],
        });
        if (!res.ok) {
          showErr(res.reason);
          return;
        }
        showErr(null);
        host.onUpdateNode(node.id, { [propKey]: res.value }, true);
      });
      fieldRefs.set(`class:${kind}:${idx}:vis`, visSel);

      const nameIn = doc.createElement('input');
      nameIn.type = 'text';
      nameIn.className = 'pfe-input';
      nameIn.value = m.name;
      nameIn.disabled = !editable;
      nameIn.setAttribute('aria-label', `${kind} ${idx + 1} name`);
      nameIn.setAttribute('data-pfe-prop', `class:${kind}:${idx}:name`);
      const nameSession = `node:${node.id}:class:${kind}:${idx}:name`;
      nameIn.addEventListener('input', () => {
        const liveNode = host.getState().nodes.find((n) => n.id === node.id);
        const liveList = isMethod ? liveNode?.methods : liveNode?.attributes;
        const res = updateClassMember(liveList, kind, idx, { name: nameIn.value });
        if (!res.ok) {
          showErr(res.reason);
          return;
        }
        showErr(null);
        const recordHistory = host.getActiveSession() !== nameSession;
        host.setActiveSession(nameSession);
        host.onUpdateNode(node.id, { [propKey]: res.value }, recordHistory);
      });
      nameIn.addEventListener('blur', () => {
        if (host.getActiveSession() === nameSession) host.setActiveSession(null);
      });
      fieldRefs.set(`class:${kind}:${idx}:name`, nameIn);

      const typeIn = doc.createElement('input');
      typeIn.type = 'text';
      typeIn.className = 'pfe-input';
      typeIn.value = m.type ?? '';
      typeIn.placeholder = 'type';
      typeIn.disabled = !editable;
      typeIn.setAttribute('aria-label', `${kind} ${idx + 1} return or data type`);
      typeIn.setAttribute('data-pfe-prop', `class:${kind}:${idx}:type`);
      const typeSession = `node:${node.id}:class:${kind}:${idx}:type`;
      typeIn.addEventListener('input', () => {
        const liveNode = host.getState().nodes.find((n) => n.id === node.id);
        const liveList = isMethod ? liveNode?.methods : liveNode?.attributes;
        const res = updateClassMember(liveList, kind, idx, { type: typeIn.value });
        if (!res.ok) return;
        showErr(null);
        const recordHistory = host.getActiveSession() !== typeSession;
        host.setActiveSession(typeSession);
        host.onUpdateNode(node.id, { [propKey]: res.value }, recordHistory);
      });
      typeIn.addEventListener('blur', () => {
        if (host.getActiveSession() === typeSession) host.setActiveSession(null);
      });
      fieldRefs.set(`class:${kind}:${idx}:type`, typeIn);

      grid.append(visSel, nameIn, typeIn);

      if (isMethod) {
        const paramsIn = doc.createElement('input');
        paramsIn.type = 'text';
        paramsIn.className = 'pfe-input';
        paramsIn.value = m.params ?? '';
        paramsIn.placeholder = 'params';
        paramsIn.disabled = !editable;
        paramsIn.setAttribute('aria-label', `method ${idx + 1} parameters`);
        paramsIn.setAttribute('data-pfe-prop', `class:method:${idx}:params`);
        const pSession = `node:${node.id}:class:method:${idx}:params`;
        paramsIn.addEventListener('input', () => {
          const liveList = host.getState().nodes.find((n) => n.id === node.id)?.methods;
          const res = updateClassMember(liveList, 'method', idx, { params: paramsIn.value });
          if (!res.ok) {
            showErr(res.reason);
            return;
          }
          showErr(null);
          const recordHistory = host.getActiveSession() !== pSession;
          host.setActiveSession(pSession);
          host.onUpdateNode(node.id, { methods: res.value }, recordHistory);
        });
        paramsIn.addEventListener('blur', () => {
          if (host.getActiveSession() === pSession) host.setActiveSession(null);
        });
        fieldRefs.set(`class:method:${idx}:params`, paramsIn);
        grid.appendChild(paramsIn);
      }

      const staticLabel = doc.createElement('label');
      staticLabel.className = 'pfe-checkbox-row';
      const staticCheck = doc.createElement('input');
      staticCheck.type = 'checkbox';
      staticCheck.checked = Boolean(m.static);
      staticCheck.disabled = !editable;
      staticCheck.setAttribute('aria-label', `${kind} ${idx + 1} static`);
      staticCheck.setAttribute('data-pfe-prop', `class:${kind}:${idx}:static`);
      staticCheck.addEventListener('change', () => {
        host.setActiveSession(null);
        const liveNode = host.getState().nodes.find((n) => n.id === node.id);
        const liveList = isMethod ? liveNode?.methods : liveNode?.attributes;
        const res = updateClassMember(liveList, kind, idx, { static: staticCheck.checked });
        if (!res.ok) return;
        showErr(null);
        host.onUpdateNode(node.id, { [propKey]: res.value }, true);
      });
      fieldRefs.set(`class:${kind}:${idx}:static`, staticCheck);
      const staticTxt = doc.createElement('span');
      staticTxt.textContent = 'Static';
      staticLabel.append(staticCheck, staticTxt);
      grid.appendChild(staticLabel);

      card.appendChild(grid);
      section.appendChild(card);
    }

    aside.appendChild(section);
  };

  buildGroup('attribute', node.attributes);
  buildGroup('method', node.methods);
}

export function syncClassMembersValues(host: StructuredInspectorHost, node: FlowNode): void {
  const syncKind = (kind: 'attribute' | 'method', rows: readonly FlowClassMember[] | undefined): void => {
    const list = rows ?? [];
    for (let idx = 0; idx < list.length; idx++) {
      const m = list[idx]!;
      host.setInputValueSafe(`class:${kind}:${idx}:vis`, m.visibility ?? '+');
      host.setInputValueSafe(`class:${kind}:${idx}:name`, m.name);
      host.setInputValueSafe(`class:${kind}:${idx}:type`, m.type ?? '');
      if (kind === 'method') {
        host.setInputValueSafe(`class:method:${idx}:params`, m.params ?? '');
      }
      const statEl = host.fieldRefs.get(`class:${kind}:${idx}:static`) as HTMLInputElement | undefined;
      if (statEl) statEl.checked = Boolean(m.static);
    }
  };
  syncKind('attribute', node.attributes);
  syncKind('method', node.methods);
}

export function renderSequenceInspector(
  host: StructuredInspectorHost,
  diagram: FlowSequenceDiagram
): void {
  const { doc, aside, editable, fieldRefs, textUpdaters } = host;
  const msgs = host.getMessages();

  const pSection = doc.createElement('div');
  pSection.className = 'pfe-ports-section';
  pSection.setAttribute('data-pfe-section', 'sequence-participants');

  const pHeader = doc.createElement('div');
  pHeader.className = 'pfe-section-header';
  const pTitle = doc.createElement('span');
  pTitle.className = 'pfe-field-label';
  pTitle.textContent = msgs.inspectorSeqParticipantsHeading;
  const addPBtn = doc.createElement('button');
  addPBtn.type = 'button';
  addPBtn.className = 'pfe-btn';
  addPBtn.disabled = !editable;
  addPBtn.setAttribute('data-pfe-seq-add-participant', 'true');
  addPBtn.textContent = msgs.inspectorAddParticipant;
  textUpdaters.push((m) => {
    pTitle.textContent = m.inspectorSeqParticipantsHeading;
    addPBtn.textContent = m.inspectorAddParticipant;
  });

  const pErr = doc.createElement('div');
  pErr.className = 'pfe-reconnect-error';
  pErr.setAttribute('role', 'alert');
  pErr.setAttribute('data-pfe-seq-participant-error', 'true');
  pErr.hidden = true;
  const showPErr = (reason: string | null): void => {
    if (reason) {
      pErr.textContent = reason;
      pErr.hidden = false;
    } else {
      pErr.textContent = '';
      pErr.hidden = true;
    }
  };

  addPBtn.addEventListener('click', () => {
    host.setActiveSession(null);
    const liveSeq = host.getState().sequence;
    if (!liveSeq) return;
    const res = addSequenceParticipant(liveSeq);
    if (!res.ok) {
      showPErr(res.reason);
      return;
    }
    showPErr(null);
    host.bumpStructureVersion();
    host.onUpdateSequence?.(res.value, true);
  });

  pHeader.append(pTitle, addPBtn);
  pSection.append(pHeader, pErr);

  for (let idx = 0; idx < diagram.participants.length; idx++) {
    const part = diagram.participants[idx]!;
    const card = doc.createElement('div');
    card.className = 'pfe-port-card';
    card.setAttribute('data-pfe-seq-participant-row', String(idx));

    const head = doc.createElement('div');
    head.className = 'pfe-port-card-head';
    const titleSpan = doc.createElement('span');
    titleSpan.textContent = `#${idx + 1}`;
    const actions = doc.createElement('div');
    actions.className = 'pfe-row-actions';
    actions.append(
      makeCompactBtn(
        doc,
        msgs.inspectorMoveUpAction,
        `Move participant ${idx + 1} up`,
        !editable || idx === 0,
        () => {
          host.setActiveSession(null);
          const liveSeq = host.getState().sequence;
          if (!liveSeq) return;
          const res = reorderSequenceParticipant(liveSeq, idx, idx - 1);
          if (!res.ok) return;
          showPErr(null);
          host.bumpStructureVersion();
          host.onUpdateSequence?.(res.value, true);
        },
        { 'data-pfe-seq-p-up': String(idx) }
      ),
      makeCompactBtn(
        doc,
        msgs.inspectorMoveDownAction,
        `Move participant ${idx + 1} down`,
        !editable || idx === diagram.participants.length - 1,
        () => {
          host.setActiveSession(null);
          const liveSeq = host.getState().sequence;
          if (!liveSeq) return;
          const res = reorderSequenceParticipant(liveSeq, idx, idx + 1);
          if (!res.ok) return;
          showPErr(null);
          host.bumpStructureVersion();
          host.onUpdateSequence?.(res.value, true);
        },
        { 'data-pfe-seq-p-down': String(idx) }
      ),
      makeCompactBtn(
        doc,
        msgs.inspectorRemovePort,
        `Remove participant ${idx + 1}`,
        !editable,
        () => {
          host.setActiveSession(null);
          const liveSeq = host.getState().sequence;
          if (!liveSeq) return;
          const res = removeSequenceParticipant(liveSeq, idx);
          if (!res.ok) {
            showPErr(res.reason);
            return;
          }
          showPErr(null);
          host.bumpStructureVersion();
          host.onUpdateSequence?.(res.value, true);
        },
        { 'data-pfe-seq-p-remove': String(idx) }
      )
    );
    head.append(titleSpan, actions);
    card.appendChild(head);

    const grid = doc.createElement('div');
    grid.className = 'pfe-port-grid';

    const idIn = doc.createElement('input');
    idIn.type = 'text';
    idIn.className = 'pfe-input';
    idIn.value = part.id;
    idIn.disabled = !editable;
    idIn.setAttribute('aria-label', `Participant ${idx + 1} ID`);
    idIn.setAttribute('data-pfe-prop', `seq:p:${idx}:id`);
    const idSession = `seq:p:${idx}:id`;
    idIn.addEventListener('input', () => {
      const liveSeq = host.getState().sequence;
      if (!liveSeq) return;
      const res = updateSequenceParticipant(liveSeq, idx, { id: idIn.value });
      if (!res.ok) {
        showPErr(res.reason);
        return;
      }
      showPErr(null);
      const recordHistory = host.getActiveSession() !== idSession;
      host.setActiveSession(idSession);
      host.onUpdateSequence?.(res.value, recordHistory);
    });
    idIn.addEventListener('blur', () => {
      if (host.getActiveSession() === idSession) host.setActiveSession(null);
    });
    fieldRefs.set(`seq:p:${idx}:id`, idIn);

    const labelIn = doc.createElement('input');
    labelIn.type = 'text';
    labelIn.className = 'pfe-input';
    labelIn.value = part.label;
    labelIn.disabled = !editable;
    labelIn.setAttribute('aria-label', `Participant ${idx + 1} label`);
    labelIn.setAttribute('data-pfe-prop', `seq:p:${idx}:label`);
    const lblSession = `seq:p:${idx}:label`;
    labelIn.addEventListener('input', () => {
      const liveSeq = host.getState().sequence;
      if (!liveSeq) return;
      const res = updateSequenceParticipant(liveSeq, idx, { label: labelIn.value });
      if (!res.ok) {
        showPErr(res.reason);
        return;
      }
      showPErr(null);
      const recordHistory = host.getActiveSession() !== lblSession;
      host.setActiveSession(lblSession);
      host.onUpdateSequence?.(res.value, recordHistory);
    });
    labelIn.addEventListener('blur', () => {
      if (host.getActiveSession() === lblSession) host.setActiveSession(null);
    });
    fieldRefs.set(`seq:p:${idx}:label`, labelIn);

    const kindSel = doc.createElement('select');
    kindSel.className = 'pfe-select';
    kindSel.disabled = !editable;
    kindSel.setAttribute('aria-label', `Participant ${idx + 1} kind`);
    kindSel.setAttribute('data-pfe-prop', `seq:p:${idx}:kind`);
    for (const k of ['participant', 'actor', 'database', 'queue', 'service'] as const) {
      const opt = doc.createElement('option');
      opt.value = k;
      opt.textContent = k;
      kindSel.appendChild(opt);
    }
    kindSel.value = part.kind ?? 'participant';
    kindSel.addEventListener('change', () => {
      host.setActiveSession(null);
      const liveSeq = host.getState().sequence;
      if (!liveSeq) return;
      const res = updateSequenceParticipant(liveSeq, idx, {
        kind: kindSel.value as FlowSequenceParticipantKind,
      });
      if (!res.ok) return;
      showPErr(null);
      host.onUpdateSequence?.(res.value, true);
    });
    fieldRefs.set(`seq:p:${idx}:kind`, kindSel);

    grid.append(idIn, labelIn, kindSel);
    card.appendChild(grid);
    pSection.appendChild(card);
  }
  aside.appendChild(pSection);

  const mSection = doc.createElement('div');
  mSection.className = 'pfe-ports-section';
  mSection.setAttribute('data-pfe-section', 'sequence-messages');

  const mHeader = doc.createElement('div');
  mHeader.className = 'pfe-section-header';
  const mTitle = doc.createElement('span');
  mTitle.className = 'pfe-field-label';
  mTitle.textContent = msgs.inspectorSeqMessagesHeading;
  const addMBtn = doc.createElement('button');
  addMBtn.type = 'button';
  addMBtn.className = 'pfe-btn';
  addMBtn.disabled = !editable || diagram.participants.length === 0;
  addMBtn.setAttribute('data-pfe-seq-add-message', 'true');
  addMBtn.textContent = msgs.inspectorAddMessage;
  textUpdaters.push((m) => {
    mTitle.textContent = m.inspectorSeqMessagesHeading;
    addMBtn.textContent = m.inspectorAddMessage;
  });

  const mErr = doc.createElement('div');
  mErr.className = 'pfe-reconnect-error';
  mErr.setAttribute('role', 'alert');
  mErr.setAttribute('data-pfe-seq-message-error', 'true');
  mErr.hidden = true;
  const showMErr = (reason: string | null): void => {
    if (reason) {
      mErr.textContent = reason;
      mErr.hidden = false;
    } else {
      mErr.textContent = '';
      mErr.hidden = true;
    }
  };

  addMBtn.addEventListener('click', () => {
    host.setActiveSession(null);
    const liveSeq = host.getState().sequence;
    if (!liveSeq) return;
    const res = addSequenceMessage(liveSeq);
    if (!res.ok) {
      showMErr(res.reason);
      return;
    }
    showMErr(null);
    host.bumpStructureVersion();
    host.onUpdateSequence?.(res.value, true);
  });

  mHeader.append(mTitle, addMBtn);
  mSection.append(mHeader, mErr);

  for (let idx = 0; idx < diagram.messages.length; idx++) {
    const msg = diagram.messages[idx]!;
    const card = doc.createElement('div');
    card.className = 'pfe-port-card';
    card.setAttribute('data-pfe-seq-message-row', String(idx));

    const head = doc.createElement('div');
    head.className = 'pfe-port-card-head';
    const titleSpan = doc.createElement('span');
    titleSpan.textContent = `#${idx + 1}`;
    const actions = doc.createElement('div');
    actions.className = 'pfe-row-actions';
    actions.append(
      makeCompactBtn(
        doc,
        msgs.inspectorMoveUpAction,
        `Move message ${idx + 1} up`,
        !editable || idx === 0,
        () => {
          host.setActiveSession(null);
          const liveSeq = host.getState().sequence;
          if (!liveSeq) return;
          const res = reorderSequenceMessage(liveSeq, idx, idx - 1);
          if (!res.ok) return;
          showMErr(null);
          host.bumpStructureVersion();
          host.onUpdateSequence?.(res.value, true);
        },
        { 'data-pfe-seq-m-up': String(idx) }
      ),
      makeCompactBtn(
        doc,
        msgs.inspectorMoveDownAction,
        `Move message ${idx + 1} down`,
        !editable || idx === diagram.messages.length - 1,
        () => {
          host.setActiveSession(null);
          const liveSeq = host.getState().sequence;
          if (!liveSeq) return;
          const res = reorderSequenceMessage(liveSeq, idx, idx + 1);
          if (!res.ok) return;
          showMErr(null);
          host.bumpStructureVersion();
          host.onUpdateSequence?.(res.value, true);
        },
        { 'data-pfe-seq-m-down': String(idx) }
      ),
      makeCompactBtn(
        doc,
        msgs.inspectorRemovePort,
        `Remove message ${idx + 1}`,
        !editable,
        () => {
          host.setActiveSession(null);
          const liveSeq = host.getState().sequence;
          if (!liveSeq) return;
          const res = removeSequenceMessage(liveSeq, idx);
          if (!res.ok) {
            showMErr(res.reason);
            return;
          }
          showMErr(null);
          host.bumpStructureVersion();
          host.onUpdateSequence?.(res.value, true);
        },
        { 'data-pfe-seq-m-remove': String(idx) }
      )
    );
    head.append(titleSpan, actions);
    card.appendChild(head);

    const grid = doc.createElement('div');
    grid.className = 'pfe-port-grid';

    const fromSel = doc.createElement('select');
    fromSel.className = 'pfe-select';
    fromSel.disabled = !editable;
    fromSel.setAttribute('aria-label', `Message ${idx + 1} from participant`);
    fromSel.setAttribute('data-pfe-prop', `seq:m:${idx}:from`);
    populateParticipantOptions(doc, fromSel, diagram, msg.from);
    fromSel.addEventListener('change', () => {
      host.setActiveSession(null);
      const liveSeq = host.getState().sequence;
      if (!liveSeq) return;
      const res = updateSequenceMessage(liveSeq, idx, { from: fromSel.value });
      if (!res.ok) {
        showMErr(res.reason);
        return;
      }
      showMErr(null);
      host.onUpdateSequence?.(res.value, true);
    });
    fieldRefs.set(`seq:m:${idx}:from`, fromSel);

    const toSel = doc.createElement('select');
    toSel.className = 'pfe-select';
    toSel.disabled = !editable;
    toSel.setAttribute('aria-label', `Message ${idx + 1} to participant`);
    toSel.setAttribute('data-pfe-prop', `seq:m:${idx}:to`);
    populateParticipantOptions(doc, toSel, diagram, msg.to);
    toSel.addEventListener('change', () => {
      host.setActiveSession(null);
      const liveSeq = host.getState().sequence;
      if (!liveSeq) return;
      const res = updateSequenceMessage(liveSeq, idx, { to: toSel.value });
      if (!res.ok) {
        showMErr(res.reason);
        return;
      }
      showMErr(null);
      host.onUpdateSequence?.(res.value, true);
    });
    fieldRefs.set(`seq:m:${idx}:to`, toSel);

    const styleSel = doc.createElement('select');
    styleSel.className = 'pfe-select';
    styleSel.disabled = !editable;
    styleSel.setAttribute('aria-label', `Message ${idx + 1} arrow style`);
    styleSel.setAttribute('data-pfe-prop', `seq:m:${idx}:style`);
    for (const st of ['sync', 'async', 'reply', 'replyAsync'] as const) {
      const opt = doc.createElement('option');
      opt.value = st;
      opt.textContent = st;
      styleSel.appendChild(opt);
    }
    styleSel.value = msg.style ?? 'sync';
    styleSel.addEventListener('change', () => {
      host.setActiveSession(null);
      const liveSeq = host.getState().sequence;
      if (!liveSeq) return;
      const res = updateSequenceMessage(liveSeq, idx, {
        style: styleSel.value as FlowSequenceArrowStyle,
      });
      if (!res.ok) return;
      showMErr(null);
      host.onUpdateSequence?.(res.value, true);
    });
    fieldRefs.set(`seq:m:${idx}:style`, styleSel);

    const labelIn = doc.createElement('input');
    labelIn.type = 'text';
    labelIn.className = 'pfe-input';
    labelIn.value = msg.label;
    labelIn.disabled = !editable;
    labelIn.setAttribute('aria-label', `Message ${idx + 1} label`);
    labelIn.setAttribute('data-pfe-prop', `seq:m:${idx}:label`);
    const mSession = `seq:m:${idx}:label`;
    labelIn.addEventListener('input', () => {
      const liveSeq = host.getState().sequence;
      if (!liveSeq) return;
      const res = updateSequenceMessage(liveSeq, idx, { label: labelIn.value });
      if (!res.ok) {
        showMErr(res.reason);
        return;
      }
      showMErr(null);
      const recordHistory = host.getActiveSession() !== mSession;
      host.setActiveSession(mSession);
      host.onUpdateSequence?.(res.value, recordHistory);
    });
    labelIn.addEventListener('blur', () => {
      if (host.getActiveSession() === mSession) host.setActiveSession(null);
    });
    fieldRefs.set(`seq:m:${idx}:label`, labelIn);

    grid.append(fromSel, toSel, styleSel, labelIn);
    card.appendChild(grid);
    mSection.appendChild(card);
  }
  aside.appendChild(mSection);
}

export function syncSequenceInspectorValues(
  host: StructuredInspectorHost,
  diagram: FlowSequenceDiagram
): void {
  for (let idx = 0; idx < diagram.participants.length; idx++) {
    const p = diagram.participants[idx]!;
    host.setInputValueSafe(`seq:p:${idx}:id`, p.id);
    host.setInputValueSafe(`seq:p:${idx}:label`, p.label);
    host.setInputValueSafe(`seq:p:${idx}:kind`, p.kind ?? 'participant');
  }
  for (let idx = 0; idx < diagram.messages.length; idx++) {
    const m = diagram.messages[idx]!;
    const fromSel = host.fieldRefs.get(`seq:m:${idx}:from`) as HTMLSelectElement | undefined;
    if (fromSel) populateParticipantOptions(host.doc, fromSel, diagram, m.from);
    const toSel = host.fieldRefs.get(`seq:m:${idx}:to`) as HTMLSelectElement | undefined;
    if (toSel) populateParticipantOptions(host.doc, toSel, diagram, m.to);
    host.setInputValueSafe(`seq:m:${idx}:style`, m.style ?? 'sync');
    host.setInputValueSafe(`seq:m:${idx}:label`, m.label);
  }
}
