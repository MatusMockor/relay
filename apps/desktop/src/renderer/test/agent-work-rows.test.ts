import type { AgentWorkDetail, AgentWorkEntry } from '@relay/shared';
import { describe, expect, it } from 'vitest';
import { FeedRows } from '../src/features/agent-work/feed/feed-rows';
import { applyWorkEvent, NOT_READ } from '../src/features/agent-work/live/work-state';
import { hermesDetail, myMessage, workMessage, workStep } from './support/work-fixture';

const NOW = new Date('2026-12-29T12:00:00.000Z');
const AT = NOW.toISOString();

const turns = (count: number): readonly AgentWorkEntry[] =>
  Array.from({ length: count }, (_, index) => [
    workStep({ id: `step-${String(index)}` }),
    workMessage({ id: `message-${String(index)}` }),
  ]).flat();

const detailOf = (entries: readonly AgentWorkEntry[]): AgentWorkDetail =>
  hermesDetail({ entries: [...entries], working: true });

describe('the rows of a feed', () => {
  it('keeps the rows before the changed end and equals a fresh computation', () => {
    const entries = turns(50);
    const rows = new FeedRows();
    const before = rows.of(detailOf(entries), NOW);
    const streamed = [...entries, workMessage({ id: 'live', markdown: 'Píšem', streaming: true })];
    const after = rows.of(detailOf(streamed), NOW);
    expect([before.length, after.length]).toEqual([52, 52]);
    expect(after).toEqual(new FeedRows().of(detailOf(streamed), NOW));
    expect(after.slice(0, 51).every((row, index) => row === before[index])).toBe(true);
  });

  it.each([
    [
      'an older part is added',
      13,
      (known: readonly AgentWorkEntry[]) => [myMessage({ id: 'older' }), ...known],
    ],
    [
      'a message in the middle disappears',
      11,
      (known: readonly AgentWorkEntry[]) => known.filter(({ id }) => id !== 'message-3'),
    ],
    [
      'a step in the middle changes',
      12,
      (known: readonly AgentWorkEntry[]) =>
        known.map((entry) =>
          entry.id === 'step-4' ? workStep({ id: 'step-4', state: 'failed' }) : entry,
        ),
    ],
    ['the end is taken back', 6, (known: readonly AgentWorkEntry[]) => known.slice(0, 7)],
    [
      'steps follow without an answer',
      13,
      (known: readonly AgentWorkEntry[]) => [
        ...known,
        workStep({ id: 'last-1' }),
        workStep({ id: 'last-2' }),
      ],
    ],
  ])('equals a fresh computation when %s', (_name, count, change) => {
    const rows = new FeedRows();
    const entries = turns(10);
    rows.of(detailOf(entries), NOW);
    const changed = change(entries);
    const after = rows.of(detailOf(changed), NOW);
    expect(after).toHaveLength(count);
    expect(after).toEqual(new FeedRows().of(detailOf(changed), NOW));
    const restored = rows.of(detailOf(entries), NOW);
    expect(restored).toHaveLength(12);
    expect(restored).toEqual(new FeedRows().of(detailOf(entries), NOW));
  });

  it('recognises entries of a repeated reading as the same', () => {
    const read = (detail: AgentWorkDetail) => ({ type: 'detail', detail }) as const;
    const first = applyWorkEvent(NOT_READ, read(detailOf(turns(20))), AT);
    const second = applyWorkEvent(first, read(detailOf(turns(21))), AT);
    expect([first.detail?.entries.length, second.detail?.entries.length]).toEqual([40, 42]);
    expect(
      second.detail?.entries
        .slice(0, 40)
        .every((entry, index) => entry === first.detail?.entries[index]),
    ).toBe(true);
    const rows = new FeedRows();
    const before = rows.of(first.detail ?? detailOf([]), NOW);
    const after = rows.of(second.detail ?? detailOf([]), NOW);
    expect([before.length, after.length]).toEqual([22, 23]);
    expect(after.slice(0, 20).every((row, index) => row === before[index])).toBe(true);
  });
});
