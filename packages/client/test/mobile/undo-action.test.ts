import { createDemoMailClient } from '@relay/client/demo';
import { undoActionOf } from '@relay/client/mobile';
import type { ThreadSummary } from '@relay/shared';
import { describe, expect, it } from 'vitest';

const NOW = new Date(2026, 10, 30, 18, 56);
const FUTURE = new Date(NOW.getTime() + 60_000).toISOString();

const threadWith = async (change: Partial<ThreadSummary>): Promise<ThreadSummary> => {
  const client = createDemoMailClient({ now: () => NOW });
  const [first] = (await client.listThreads({ view: 'inbox' })).items;
  expect(first).toBeDefined();
  return { ...first, ...change } as ThreadSummary;
};

describe('undoActionOf', () => {
  it.each([
    ['done', 'undone'],
    ['remind', 'cancelReminder'],
  ] as const)('returns a thread to the inbox after %s', async (type, undo) => {
    const before = await threadWith({ state: 'inbox', remindAt: null });
    expect(undoActionOf(before, type, NOW)).toEqual({ type: undo });
  });

  it('sets a cancelled reminder again only when its time is in the future', async () => {
    const future = await threadWith({ state: 'reminder', remindAt: FUTURE });
    expect(undoActionOf(future, 'cancelReminder', NOW)).toEqual({ type: 'remind', at: FUTURE });
    for (const remindAt of [
      new Date(NOW.getTime() - 60_000).toISOString(),
      NOW.toISOString(),
      null,
    ]) {
      const before = await threadWith({ state: 'reminder', remindAt });
      expect(undoActionOf(before, 'cancelReminder', NOW)).toBeNull();
    }
  });

  it.each([
    [true, 'done'],
    [false, 'archive'],
    [undefined, 'archive'],
  ] as const)('returns a thread with markedDone %s to %s', async (markedDone, undo) => {
    const before = await threadWith({ state: 'done', markedDone });
    expect(undoActionOf(before, 'undone', NOW)).toEqual({ type: undo });
  });

  it.each(['inbox', 'done'] as const)(
    'undoes the trash of a thread trashed from %s',
    async (state) => {
      const before = await threadWith({ state, remindAt: FUTURE });
      expect(undoActionOf(before, 'trash', NOW)).toEqual({ type: 'undoTrash' });
    },
  );

  it.each([
    ['done', 'reminder'],
    ['done', 'done'],
    ['remind', 'reminder'],
    ['remind', 'done'],
    ['cancelReminder', 'inbox'],
    ['undone', 'inbox'],
    ['undone', 'trash'],
    ['trash', 'reminder'],
    ['undone', 'spam'],
    ['trash', 'trash'],
    ['trash', 'spam'],
  ] as const)('has no undo for %s from %s', async (type, state) => {
    const before = await threadWith({ state, remindAt: FUTURE, markedDone: true });
    expect(undoActionOf(before, type, NOW)).toBeNull();
  });
});
