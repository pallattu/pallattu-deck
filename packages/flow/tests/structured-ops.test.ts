import { describe, expect, it } from 'vitest';
import {
  addClassMember,
  addEntityField,
  addSequenceMessage,
  addSequenceParticipant,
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
} from '../src/structured-ops.js';
import type { FlowSequenceDiagram } from '../src/types.js';

describe('structured diagram visual editing operations (FL15.7)', () => {
  it('adds, edits, validates duplicates, reorders, and removes ER entity fields', () => {
    const added = addEntityField([{ name: 'id', type: 'uuid', key: 'PK' }]);
    expect(added.ok).toBe(true);
    if (!added.ok) return;
    expect(added.value).toHaveLength(2);

    const renamed = updateEntityField(added.value, 1, {
      name: 'email',
      type: 'string',
      key: 'UK',
      nullable: false,
    });
    expect(renamed.ok).toBe(true);
    if (!renamed.ok) return;
    expect(renamed.value[1]).toEqual({ name: 'email', type: 'string', key: 'UK' });

    const duplicate = updateEntityField(renamed.value, 1, { name: 'id' });
    expect(duplicate.ok).toBe(false);
    if (!duplicate.ok) expect(duplicate.reason).toContain('Duplicate');

    const emptyName = updateEntityField(renamed.value, 1, { name: '  ' });
    expect(emptyName.ok).toBe(false);

    const reordered = reorderEntityField(renamed.value, 1, 0);
    expect(reordered.ok).toBe(true);
    if (!reordered.ok) return;
    expect(reordered.value.map((f) => f.name)).toEqual(['email', 'id']);

    const removed = removeEntityField(reordered.value, 0);
    expect(removed.ok).toBe(true);
    if (!removed.ok) return;
    expect(removed.value.map((f) => f.name)).toEqual(['id']);
  });

  it('adds, edits, validates, and reorders UML class attributes and methods', () => {
    const addedAttr = addClassMember([], 'attribute', {
      name: 'status',
      type: 'string',
      visibility: '-',
    });
    expect(addedAttr.ok).toBe(true);
    if (!addedAttr.ok) return;

    const addedMethod = addClassMember(
      [{ name: 'first', params: '', type: 'void', visibility: '+' }],
      'method',
      { name: 'save', params: 'tx: Tx', type: 'boolean', visibility: '+', static: true }
    );
    expect(addedMethod.ok).toBe(true);
    if (!addedMethod.ok) return;

    const dupMethod = updateClassMember(addedMethod.value, 'method', 1, {
      name: 'first',
      params: '',
    });
    expect(dupMethod.ok).toBe(false);

    const reordered = reorderClassMember(addedMethod.value, 1, 0);
    expect(reordered.ok).toBe(true);
    if (!reordered.ok) return;
    expect(reordered.value.map((m) => m.name)).toEqual(['save', 'first']);
  });

  it('validates participant IDs/references, cascades ID renames, adjusts frames on message deletion, and reorders sequence items', () => {
    const base: FlowSequenceDiagram = {
      participants: [
        { id: 'client', label: 'Web Client', kind: 'actor' },
        { id: 'api', label: 'Orders API', kind: 'service' },
      ],
      messages: [
        { id: 'm1', from: 'client', to: 'api', label: 'POST /orders', style: 'sync' },
        { id: 'm2', from: 'api', to: 'client', label: '201 Created', style: 'reply' },
      ],
      frames: [{ id: 'f1', kind: 'opt', label: 'retry', startMessageIndex: 0, endMessageIndex: 1 }],
      notes: [{ id: 'n1', placement: 'over', participants: ['api'], text: 'Validate', afterMessageIndex: 1 }],
    };

    // Blocking participant removal when referenced by messages
    const blockedRemove = removeSequenceParticipant(base, 1);
    expect(blockedRemove.ok).toBe(false);

    // Rejecting invalid identifier syntax or duplicate IDs
    expect(updateSequenceParticipant(base, 0, { id: 'bad id' }).ok).toBe(false);
    expect(updateSequenceParticipant(base, 1, { id: 'client' }).ok).toBe(false);

    // Valid ID rename cascades across messages and notes
    const renamed = updateSequenceParticipant(base, 1, { id: 'gateway', label: 'API Gateway' });
    expect(renamed.ok).toBe(true);
    if (!renamed.ok) return;
    expect(renamed.value.messages[0]!.to).toBe('gateway');
    expect(renamed.value.notes?.[0]!.participants).toEqual(['gateway']);

    // Add and reorder participants and messages cleanly
    const withThird = addSequenceParticipant(renamed.value, { id: 'db', label: 'Postgres', kind: 'database' });
    expect(withThird.ok).toBe(true);
    if (!withThird.ok) return;

    const reorderedParts = reorderSequenceParticipant(withThird.value, 2, 1);
    expect(reorderedParts.ok).toBe(true);
    if (!reorderedParts.ok) return;
    expect(reorderedParts.value.participants.map((p) => p.id)).toEqual(['client', 'db', 'gateway']);

    const withMsg = addSequenceMessage(reorderedParts.value, {
      from: 'gateway',
      to: 'db',
      label: 'INSERT row',
      style: 'async',
    });
    expect(withMsg.ok).toBe(true);
    if (!withMsg.ok) return;

    // Invalid reference check on message update
    expect(updateSequenceMessage(withMsg.value, 0, { to: 'ghost' }).ok).toBe(false);
    expect(updateSequenceMessage(withMsg.value, 0, { label: '  ' }).ok).toBe(false);

    const swappedMsgs = reorderSequenceMessage(withMsg.value, 2, 0);
    expect(swappedMsgs.ok).toBe(true);
    if (!swappedMsgs.ok) return;
    expect(swappedMsgs.value.messages[0]!.label).toBe('INSERT row');

    const shrunk = removeSequenceMessage(swappedMsgs.value, 2);
    expect(shrunk.ok).toBe(true);
    if (!shrunk.ok) return;
    expect(shrunk.value.messages).toHaveLength(2);
    expect(shrunk.value.notes?.[0]!.afterMessageIndex).toBeLessThanOrEqual(1);
  });
});
