import { expect, test } from 'vitest';
import { readDiagram, replaceOnce, SOURCE_LIMIT } from '../src/diagram.js';

test('sequence and JSON edits retain stable IDs and geometry', () => {
  const sequence = readDiagram('sequence\nA ->> B: Send\nB -->> A: Reply');
  expect(sequence.config.sequence?.participants).toHaveLength(2);
  const { json } = readDiagram('flow LR\nA[API] --> B[(Database)]');
  const moved = JSON.parse(json);
  moved.nodes[0].x = 99;
  const next = readDiagram(replaceOnce(JSON.stringify(moved), 'API', 'API $&'));
  expect(next.config.nodes[0]).toMatchObject({ id: 'A', label: 'API $&', x: 99 });
});

test('rejects invalid, ambiguous and excessive input', () => {
  expect(() => replaceOnce('A A', 'A', 'B')).toThrow(/exactly one/);
  for (const source of [' ', '{', 'flow LR', 'A'.repeat(SOURCE_LIMIT + 1),
    '{"schemaVersion":1,"nodes":[],"edges":[],"__proto__":{}}',
    'flow LR\n' + Array.from({ length: 151 }, (_, i) => 'n' + i).join('\n')]) {
    expect(() => readDiagram(source)).toThrow();
  }
});
