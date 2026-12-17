import { describe, expect, it } from 'vitest';
import {
  KanbanHistoryStack,
  canMoveKanbanCard,
  createKanbanState,
  getKanbanColumnCards,
  moveKanbanCard,
  registerPallattuKanbanElement,
  renderKanbanHtml,
  toggleKanbanColumnCollapse,
  validateKanbanSpec,
  type UiKanbanSpec,
} from '../src/kanban.js';

const BASE_SPEC: UiKanbanSpec = {
  id: 'ops-board',
  ariaLabel: 'Dispatch workflow',
  enforceWipLimit: true,
  columns: [
    { id: 'backlog', title: 'Backlog', tone: 'neutral' },
    { id: 'doing', title: 'In Progress', tone: 'accent', wipLimit: 2 },
    { id: 'done', title: 'Done', tone: 'success' },
  ],
  cards: [
    { id: 'c1', columnId: 'backlog', title: 'Inspect Camera #104', assignee: 'Nadia', tags: ['Hardware'] },
    { id: 'c2', columnId: 'doing', title: 'Calibrate Sensor #209', assignee: 'Marco' },
    { id: 'c3', columnId: 'doing', title: 'Ship Spare Kit', assignee: 'Ava' },
  ],
};

describe('@pallattu/ui/kanban model, validation, and SSR HTML', () => {
  it('validates Kanban specs and catches duplicate IDs, unknown columns, and unsafe URLs', () => {
    expect(validateKanbanSpec(BASE_SPEC).valid).toBe(true);

    const bad = validateKanbanSpec({
      columns: [
        { id: 'a', title: 'A', wipLimit: 0 },
        { id: 'a', title: '' },
      ],
      cards: [
        { id: 'c1', columnId: 'missing', title: 'Card', href: 'javascript:alert(1)' },
        { id: 'c1', columnId: 'a', title: 'Dup', moveFormAction: 'data:text/html,1' },
      ],
    });
    expect(bad.valid).toBe(false);
    const codes = bad.issues.map((i) => i.code);
    expect(codes).toContain('INVALID_NUMBER');
    expect(codes).toContain('DUPLICATE_ID');
    expect(codes).toContain('UNKNOWN_COLUMN');
    expect(codes).toContain('UNSAFE_URL');
  });

  it('enforces WIP limits, transition allowlists, intra-column reorder, and undo/redo history', () => {
    const initial = createKanbanState(BASE_SPEC);
    const history = new KanbanHistoryStack();

    // WIP limit (doing already has 2/2)
    expect(canMoveKanbanCard(initial, 'c1', 'doing')).toEqual({
      allowed: false,
      reason: 'WIP_LIMIT_REACHED',
    });
    const blocked = moveKanbanCard(initial, 'c1', 'doing');
    expect(blocked.moved).toBe(false);
    expect(blocked.reason).toBe('WIP_LIMIT_REACHED');

    // Move c2 from doing -> done, freeing a slot in doing
    const step1 = moveKanbanCard(initial, 'c2', 'done');
    expect(step1.moved).toBe(true);
    history.push(initial);
    expect(getKanbanColumnCards(step1.state, 'doing').map((c) => c.id)).toEqual(['c3']);
    expect(getKanbanColumnCards(step1.state, 'done').map((c) => c.id)).toEqual(['c2']);

    // Now c1 can move to doing at index 0
    const step2 = moveKanbanCard(step1.state, 'c1', 'doing', 0);
    expect(step2.moved).toBe(true);
    history.push(step1.state);
    expect(getKanbanColumnCards(step2.state, 'doing').map((c) => c.id)).toEqual(['c1', 'c3']);

    // Reorder within doing
    const step3 = moveKanbanCard(step2.state, 'c1', 'doing', 1);
    expect(step3.moved).toBe(true);
    expect(getKanbanColumnCards(step3.state, 'doing').map((c) => c.id)).toEqual(['c3', 'c1']);

    // Undo / redo
    const undone = history.undo(step2.state);
    expect(undone).not.toBeNull();
    expect(getKanbanColumnCards(undone!, 'doing').map((c) => c.id)).toEqual(['c3']);
    const redone = history.redo(undone!);
    expect(getKanbanColumnCards(redone!, 'doing').map((c) => c.id)).toEqual(['c1', 'c3']);

    // Transition allowlist check
    const restricted = createKanbanState({
      columns: [
        { id: 'draft', title: 'Draft', allowedTransitions: ['review'] },
        { id: 'review', title: 'Review' },
        { id: 'published', title: 'Published' },
      ],
      cards: [{ id: 'k1', columnId: 'draft', title: 'Spec' }],
    });
    expect(canMoveKanbanCard(restricted, 'k1', 'published')).toEqual({
      allowed: false,
      reason: 'TRANSITION_BLOCKED',
    });

    // Collapse column
    const collapsed = toggleKanbanColumnCollapse(initial, 'backlog');
    expect(collapsed.columns[0]?.collapsed).toBe(true);
  });

  it('renders accessible SSR Kanban HTML with single-pointer moves, form progressive enhancement, and XSS escaping', () => {
    const html = renderKanbanHtml({
      id: 'kb-1',
      ariaLabel: 'Release Board',
      columns: [
        { id: 'todo', title: 'To Do', wipLimit: 2 },
        { id: 'done', title: 'Done' },
      ],
      cards: [
        {
          id: 't1',
          columnId: 'todo',
          title: '<script>xss</script>',
          href: '/tasks/1',
          moveFormAction: '/tasks/1/move',
          tags: ['P1'],
        },
      ],
    });

    expect(html).toContain('aria-label="Release Board"');
    expect(html).toContain('data-pui-kanban-live');
    expect(html).toContain('data-pui-kanban-count="todo">1 / 2<');
    expect(html).toContain('&lt;script&gt;xss&lt;/script&gt;');
    expect(html).toContain('href="/tasks/1"');
    expect(html).toContain('action="/tasks/1/move"');
    expect(html).toContain('data-pui-kanban-handle="t1"');
    expect(html).toContain('data-pui-move-btn="prev"');
    expect(html).toContain('data-pui-move-btn="next"');

    expect(() => registerPallattuKanbanElement()).not.toThrow();
  });
});
