import type {
  FlowClassMember,
  FlowEntityField,
  FlowSequenceDiagram,
  FlowSequenceMessage,
  FlowSequenceParticipant,
} from './types.js';

export type StructuredOpResult<T> =
  | { ok: true; value: T }
  | { ok: false; reason: string };

const SEQ_IDENT_RE = /^[A-Za-z_][A-Za-z0-9_.-]*$/;

function clampIndexSwap<T>(items: readonly T[], fromIndex: number, toIndex: number): T[] | null {
  if (
    fromIndex < 0 ||
    fromIndex >= items.length ||
    toIndex < 0 ||
    toIndex >= items.length ||
    fromIndex === toIndex
  ) {
    return null;
  }
  const next = items.map((it) => ({ ...(it as object) }) as T);
  const [moved] = next.splice(fromIndex, 1);
  if (moved === undefined) return null;
  next.splice(toIndex, 0, moved);
  return next;
}

export function validateEntityFields(
  fields: readonly FlowEntityField[]
): StructuredOpResult<FlowEntityField[]> {
  const seen = new Set<string>();
  const out: FlowEntityField[] = [];
  for (let i = 0; i < fields.length; i++) {
    const f = fields[i]!;
    const name = f.name.trim();
    if (!name) {
      return { ok: false, reason: `Field #${i + 1} requires a non-empty name.` };
    }
    if (seen.has(name)) {
      return { ok: false, reason: `Duplicate field name "${name}".` };
    }
    seen.add(name);
    out.push({
      name,
      ...(f.type?.trim() ? { type: f.type.trim() } : {}),
      ...(f.key ? { key: f.key } : {}),
      ...(f.nullable ? { nullable: true } : {}),
    });
  }
  return { ok: true, value: out };
}

export function addEntityField(
  fields: readonly FlowEntityField[] | undefined,
  draft: Partial<FlowEntityField> = {}
): StructuredOpResult<FlowEntityField[]> {
  const base = fields ?? [];
  const existing = new Set(base.map((f) => f.name.trim()));
  let name = draft.name?.trim() ?? '';
  if (!name) {
    let idx = base.length + 1;
    name = `field_${idx}`;
    while (existing.has(name)) {
      idx += 1;
      name = `field_${idx}`;
    }
  }
  const next: FlowEntityField[] = [
    ...base.map((f) => ({ ...f })),
    {
      name,
      type: draft.type ?? 'string',
      ...(draft.key ? { key: draft.key } : {}),
      ...(draft.nullable ? { nullable: true } : {}),
    },
  ];
  return validateEntityFields(next);
}

export function updateEntityField(
  fields: readonly FlowEntityField[] | undefined,
  index: number,
  patch: Partial<FlowEntityField>
): StructuredOpResult<FlowEntityField[]> {
  const base = fields ?? [];
  if (index < 0 || index >= base.length) {
    return { ok: false, reason: `Field index ${index} is out of range.` };
  }
  const next = base.map((f, i) => (i === index ? { ...f, ...patch } : { ...f }));
  return validateEntityFields(next);
}

export function removeEntityField(
  fields: readonly FlowEntityField[] | undefined,
  index: number
): StructuredOpResult<FlowEntityField[]> {
  const base = fields ?? [];
  if (index < 0 || index >= base.length) {
    return { ok: false, reason: `Field index ${index} is out of range.` };
  }
  return { ok: true, value: base.filter((_, i) => i !== index).map((f) => ({ ...f })) };
}

export function reorderEntityField(
  fields: readonly FlowEntityField[] | undefined,
  fromIndex: number,
  toIndex: number
): StructuredOpResult<FlowEntityField[]> {
  const base = fields ?? [];
  const next = clampIndexSwap(base, fromIndex, toIndex);
  if (!next) {
    return { ok: false, reason: 'Cannot reorder entity field outside valid range.' };
  }
  return { ok: true, value: next };
}

export function validateClassMembers(
  members: readonly FlowClassMember[],
  kind: 'attribute' | 'method'
): StructuredOpResult<FlowClassMember[]> {
  const seen = new Set<string>();
  const out: FlowClassMember[] = [];
  for (let i = 0; i < members.length; i++) {
    const m = members[i]!;
    const name = m.name.trim();
    if (!name) {
      return {
        ok: false,
        reason: `${kind === 'attribute' ? 'Attribute' : 'Method'} #${i + 1} requires a non-empty name.`,
      };
    }
    const sig = kind === 'method' ? `${name}(${(m.params ?? '').trim()})` : name;
    if (seen.has(sig)) {
      return {
        ok: false,
        reason:
          kind === 'method'
            ? `Duplicate method signature "${sig}".`
            : `Duplicate attribute "${name}".`,
      };
    }
    seen.add(sig);
    out.push({
      name,
      visibility: m.visibility ?? '+',
      ...(m.type !== undefined && m.type.trim() ? { type: m.type.trim() } : {}),
      ...(kind === 'method'
        ? { params: (m.params ?? '').trim() }
        : m.params !== undefined
          ? { params: m.params }
          : {}),
      ...(m.static ? { static: true } : {}),
    });
  }
  return { ok: true, value: out };
}

export function addClassMember(
  members: readonly FlowClassMember[] | undefined,
  kind: 'attribute' | 'method',
  draft: Partial<FlowClassMember> = {}
): StructuredOpResult<FlowClassMember[]> {
  const base = members ?? [];
  const existing = new Set(base.map((m) => m.name.trim()));
  let name = draft.name?.trim() ?? '';
  if (!name) {
    let idx = base.length + 1;
    const prefix = kind === 'attribute' ? 'attr' : 'method';
    name = `${prefix}${idx}`;
    while (existing.has(name)) {
      idx += 1;
      name = `${prefix}${idx}`;
    }
  }
  const created: FlowClassMember = {
    name,
    visibility: draft.visibility ?? '+',
    type: draft.type ?? (kind === 'attribute' ? 'string' : 'void'),
    ...(kind === 'method' ? { params: draft.params ?? '' } : {}),
    ...(draft.static ? { static: true } : {}),
  };
  return validateClassMembers([...base.map((m) => ({ ...m })), created], kind);
}

export function updateClassMember(
  members: readonly FlowClassMember[] | undefined,
  kind: 'attribute' | 'method',
  index: number,
  patch: Partial<FlowClassMember>
): StructuredOpResult<FlowClassMember[]> {
  const base = members ?? [];
  if (index < 0 || index >= base.length) {
    return { ok: false, reason: 'Class member index is out of range.' };
  }
  const next = base.map((m, i) => (i === index ? { ...m, ...patch } : { ...m }));
  return validateClassMembers(next, kind);
}

export function removeClassMember(
  members: readonly FlowClassMember[] | undefined,
  index: number
): StructuredOpResult<FlowClassMember[]> {
  const base = members ?? [];
  if (index < 0 || index >= base.length) {
    return { ok: false, reason: 'Class member index is out of range.' };
  }
  return { ok: true, value: base.filter((_, i) => i !== index).map((m) => ({ ...m })) };
}

export function reorderClassMember(
  members: readonly FlowClassMember[] | undefined,
  fromIndex: number,
  toIndex: number
): StructuredOpResult<FlowClassMember[]> {
  const base = members ?? [];
  const next = clampIndexSwap(base, fromIndex, toIndex);
  if (!next) {
    return { ok: false, reason: 'Cannot reorder class member outside valid range.' };
  }
  return { ok: true, value: next };
}

function cloneSequenceDiagram(diagram: FlowSequenceDiagram): FlowSequenceDiagram {
  return {
    participants: diagram.participants.map((p) => ({ ...p })),
    messages: diagram.messages.map((m) => ({ ...m })),
    ...(diagram.frames
      ? {
          frames: diagram.frames.map((f) => ({
            ...f,
            ...(f.dividers ? { dividers: f.dividers.map((d) => ({ ...d })) } : {}),
          })),
        }
      : {}),
    ...(diagram.notes
      ? {
          notes: diagram.notes.map((n) => ({
            ...n,
            participants: [...n.participants],
          })),
        }
      : {}),
  };
}

export function addSequenceParticipant(
  diagram: FlowSequenceDiagram,
  draft: Partial<FlowSequenceParticipant> = {}
): StructuredOpResult<FlowSequenceDiagram> {
  const next = cloneSequenceDiagram(diagram);
  const existing = new Set(next.participants.map((p) => p.id));
  let id = draft.id?.trim() ?? '';
  if (!id) {
    let idx = next.participants.length + 1;
    id = `p${idx}`;
    while (existing.has(id)) {
      idx += 1;
      id = `p${idx}`;
    }
  } else if (!SEQ_IDENT_RE.test(id)) {
    return {
      ok: false,
      reason: `Participant ID "${id}" must start with a letter or underscore and contain only letters, digits, "_", "-", or ".".`,
    };
  } else if (existing.has(id)) {
    return { ok: false, reason: `Duplicate participant ID "${id}".` };
  }

  const label = (draft.label ?? '').trim() || `Participant ${next.participants.length + 1}`;
  next.participants.push({
    id,
    label,
    kind: draft.kind ?? 'participant',
    ...(draft.color ? { color: draft.color } : {}),
  });
  return { ok: true, value: next };
}

export function updateSequenceParticipant(
  diagram: FlowSequenceDiagram,
  index: number,
  patch: Partial<FlowSequenceParticipant>
): StructuredOpResult<FlowSequenceDiagram> {
  if (index < 0 || index >= diagram.participants.length) {
    return { ok: false, reason: 'Participant index is out of range.' };
  }
  const next = cloneSequenceDiagram(diagram);
  const current = next.participants[index]!;
  const oldId = current.id;
  const nextId = patch.id !== undefined ? patch.id.trim() : oldId;

  if (!SEQ_IDENT_RE.test(nextId)) {
    return {
      ok: false,
      reason: `Participant ID "${nextId}" must start with a letter or underscore and contain only letters, digits, "_", "-", or ".".`,
    };
  }
  if (nextId !== oldId && next.participants.some((p, i) => i !== index && p.id === nextId)) {
    return { ok: false, reason: `Duplicate participant ID "${nextId}".` };
  }
  const nextLabel = patch.label !== undefined ? patch.label.trim() : current.label;
  if (!nextLabel) {
    return { ok: false, reason: `Participant "${nextId}" requires a non-empty label.` };
  }

  next.participants[index] = {
    ...current,
    ...patch,
    id: nextId,
    label: nextLabel,
  };

  if (nextId !== oldId) {
    for (const msg of next.messages) {
      if (msg.from === oldId) msg.from = nextId;
      if (msg.to === oldId) msg.to = nextId;
    }
    if (next.notes) {
      for (const note of next.notes) {
        note.participants = note.participants.map((pid) => (pid === oldId ? nextId : pid));
      }
    }
  }
  return { ok: true, value: next };
}

export function removeSequenceParticipant(
  diagram: FlowSequenceDiagram,
  index: number
): StructuredOpResult<FlowSequenceDiagram> {
  if (index < 0 || index >= diagram.participants.length) {
    return { ok: false, reason: 'Participant index is out of range.' };
  }
  if (diagram.participants.length <= 1) {
    return { ok: false, reason: 'Sequence diagram must keep at least one participant.' };
  }
  const target = diagram.participants[index]!;
  const usedInMessages = diagram.messages.some((m) => m.from === target.id || m.to === target.id);
  if (usedInMessages) {
    return {
      ok: false,
      reason: `Cannot remove participant "${target.id}" while messages reference it.`,
    };
  }
  const usedInNotes = (diagram.notes ?? []).some((n) => n.participants.includes(target.id));
  if (usedInNotes) {
    return {
      ok: false,
      reason: `Cannot remove participant "${target.id}" while notes reference it.`,
    };
  }
  const next = cloneSequenceDiagram(diagram);
  next.participants.splice(index, 1);
  return { ok: true, value: next };
}

export function reorderSequenceParticipant(
  diagram: FlowSequenceDiagram,
  fromIndex: number,
  toIndex: number
): StructuredOpResult<FlowSequenceDiagram> {
  const reordered = clampIndexSwap(diagram.participants, fromIndex, toIndex);
  if (!reordered) {
    return { ok: false, reason: 'Cannot reorder participant outside valid range.' };
  }
  const next = cloneSequenceDiagram(diagram);
  next.participants = reordered;
  return { ok: true, value: next };
}

export function addSequenceMessage(
  diagram: FlowSequenceDiagram,
  draft: Partial<FlowSequenceMessage> = {}
): StructuredOpResult<FlowSequenceDiagram> {
  if (diagram.participants.length === 0) {
    return { ok: false, reason: 'Add a participant before creating a sequence message.' };
  }
  const next = cloneSequenceDiagram(diagram);
  const pIds = new Set(next.participants.map((p) => p.id));
  const from = draft.from ?? next.participants[0]!.id;
  const to = draft.to ?? (next.participants[1]?.id ?? next.participants[0]!.id);
  if (!pIds.has(from)) {
    return { ok: false, reason: `Unknown source participant "${from}".` };
  }
  if (!pIds.has(to)) {
    return { ok: false, reason: `Unknown target participant "${to}".` };
  }
  const label = (draft.label ?? '').trim() || `message ${next.messages.length + 1}`;

  const usedIds = new Set(next.messages.map((m) => m.id));
  let id = draft.id?.trim() ?? '';
  if (!id || usedIds.has(id)) {
    let idx = next.messages.length + 1;
    id = `m${idx}`;
    while (usedIds.has(id)) {
      idx += 1;
      id = `m${idx}`;
    }
  }

  next.messages.push({
    id,
    from,
    to,
    label,
    style: draft.style ?? 'sync',
    ...(draft.activateTarget ? { activateTarget: true } : {}),
    ...(draft.deactivateSource ? { deactivateSource: true } : {}),
  });
  return { ok: true, value: next };
}

export function updateSequenceMessage(
  diagram: FlowSequenceDiagram,
  index: number,
  patch: Partial<FlowSequenceMessage>
): StructuredOpResult<FlowSequenceDiagram> {
  if (index < 0 || index >= diagram.messages.length) {
    return { ok: false, reason: 'Message index is out of range.' };
  }
  const next = cloneSequenceDiagram(diagram);
  const current = next.messages[index]!;
  const pIds = new Set(next.participants.map((p) => p.id));
  const from = patch.from ?? current.from;
  const to = patch.to ?? current.to;
  if (!pIds.has(from)) {
    return { ok: false, reason: `Unknown source participant "${from}".` };
  }
  if (!pIds.has(to)) {
    return { ok: false, reason: `Unknown target participant "${to}".` };
  }
  const label = patch.label !== undefined ? patch.label.trim() : current.label;
  if (!label) {
    return { ok: false, reason: 'Sequence message requires a non-empty label.' };
  }
  next.messages[index] = {
    ...current,
    ...patch,
    from,
    to,
    label,
  };
  return { ok: true, value: next };
}

export function removeSequenceMessage(
  diagram: FlowSequenceDiagram,
  index: number
): StructuredOpResult<FlowSequenceDiagram> {
  if (index < 0 || index >= diagram.messages.length) {
    return { ok: false, reason: 'Message index is out of range.' };
  }
  const next = cloneSequenceDiagram(diagram);
  next.messages.splice(index, 1);
  const lastIdx = next.messages.length - 1;
  if (next.frames) {
    next.frames = next.frames
      .filter((f) => f.startMessageIndex <= lastIdx)
      .map((f) => {
        const start = Math.max(0, f.startMessageIndex > index ? f.startMessageIndex - 1 : f.startMessageIndex);
        const end = Math.min(lastIdx, Math.max(start, f.endMessageIndex >= index ? f.endMessageIndex - 1 : f.endMessageIndex));
        return {
          ...f,
          startMessageIndex: start,
          endMessageIndex: end,
          ...(f.dividers
            ? {
                dividers: f.dividers
                  .map((d) => ({
                    ...d,
                    beforeMessageIndex:
                      d.beforeMessageIndex > index ? d.beforeMessageIndex - 1 : d.beforeMessageIndex,
                  }))
                  .filter((d) => d.beforeMessageIndex > start && d.beforeMessageIndex <= end),
              }
            : {}),
        };
      });
  }
  if (next.notes) {
    next.notes = next.notes.map((n) => ({
      ...n,
      afterMessageIndex: Math.min(
        lastIdx,
        n.afterMessageIndex >= index ? Math.max(-1, n.afterMessageIndex - 1) : n.afterMessageIndex
      ),
    }));
  }
  return { ok: true, value: next };
}

export function reorderSequenceMessage(
  diagram: FlowSequenceDiagram,
  fromIndex: number,
  toIndex: number
): StructuredOpResult<FlowSequenceDiagram> {
  const reordered = clampIndexSwap(diagram.messages, fromIndex, toIndex);
  if (!reordered) {
    return { ok: false, reason: 'Cannot reorder message outside valid range.' };
  }
  const next = cloneSequenceDiagram(diagram);
  next.messages = reordered;
  return { ok: true, value: next };
}
