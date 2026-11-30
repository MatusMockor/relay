import { compareTaskRows, type TaskRow } from '@relay/client';
import { TASK_PRIORITIES } from '@relay/shared';
import { describe, expect, it } from 'vitest';

const row = (
  key: string,
  priority: TaskRow['priority'] = 'medium',
  lastMessageTime = 1_000,
): TaskRow => ({ key, priority, lastMessageTime });

const expectOrder = (expected: readonly TaskRow[]) => {
  const keys = expected.map((item) => item.key);
  const rotated = [...expected.slice(1), ...expected.slice(0, 1)];
  [expected, [...expected].reverse(), rotated].forEach((input) => {
    expect([...input].sort(compareTaskRows).map((item) => item.key)).toEqual(keys);
  });
};

describe('task order', () => {
  it('puts every priority in order before newer mail and higher keys', () => {
    const expected = [
      row('a', 'urgent', 1_000),
      row('b', 'high', 2_000),
      row('c', 'medium', 3_000),
      row('d', 'low', 4_000),
      row('e', 'none', 5_000),
    ];

    expect(expected.map((item) => item.priority)).toEqual([...TASK_PRIORITIES]);
    expectOrder(expected);
  });

  it('puts newer mail first within a priority, before higher keys', () => {
    expectOrder([row('a', 'high', 3_000), row('b', 'high', 2_000), row('c', 'high', 0)]);
  });

  it('puts higher keys first when the priority and time are equal', () => {
    expectOrder([row('c'), row('b'), row('a')]);
  });

  it('treats identical rows as equal', () => {
    expect(compareTaskRows(row('a'), row('a'))).toBe(0);
  });
});
