import { queryKeys } from '@relay/client/react';
import type { QueryClient } from '@tanstack/react-query';
import { act, waitFor } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { failingOn, hold } from '../support/action-gates';
import { listTaskThreads, taskStates } from '../support/task-completion-client';
import { expectFinished, hasUndo, toastTexts, undoOf } from '../support/task-completion-toasts';
import { idsOf, renderCompletion, without } from '../support/task-completion-world';

const refetch = async (queryClient: QueryClient): Promise<void> => {
  await act(() => queryClient.refetchQueries({ queryKey: queryKeys.threadLists() }));
};

describe('the task list while a thread is being completed', () => {
  it('stays hidden while lists refetch and comes back exactly once after a failure', async () => {
    const gate = hold();
    const world = await renderCompletion({
      onUpdate: async (_update, index) => {
        if (index !== 2) {
          return;
        }
        await gate.released;
        await Promise.reject(new Error('Server neodpovedá'));
      },
    });
    const { base, queryClient, items, thread, toasts } = world;
    const presence = world.recordPresence();
    world.check();
    await waitFor(async () => {
      expect(Object.values(await taskStates(base)).sort()).not.toEqual(['open', 'waiting']);
    });
    expect(idsOf(await listTaskThreads(base))).toContain(thread.id);
    await refetch(queryClient);
    await refetch(queryClient);
    expect(world.shownIds()).toEqual(idsOf(without(items, thread)));
    act(gate.release);
    await waitFor(() => {
      expect(toastTexts(toasts)).toContain('Server neodpovedá');
    });
    await world.expectShown(items);
    await refetch(queryClient);
    await world.expectShown(items);
    expect(presence()).toEqual([true, false, true]);
  });

  it('comes back once when only moving the thread fails after a refetch without it', async () => {
    const gate = hold();
    const world = await renderCompletion({
      intercept: async (action) => {
        await gate.released;
        await failingOn('done', 'Presun zlyhal')(action);
      },
    });
    const { base, queryClient, items, thread, toasts, types } = world;
    const states = await taskStates(base);
    const presence = world.recordPresence();
    world.check();
    await waitFor(() => {
      expect(types()).toEqual(['done']);
    });
    expect(idsOf(await listTaskThreads(base))).not.toContain(thread.id);
    await refetch(queryClient);
    act(gate.release);
    await waitFor(() => {
      expect(toastTexts(toasts)).toContain('Presun zlyhal');
    });
    expect(hasUndo(toasts)).toBe(false);
    await world.expectShown(items);
    expect(await taskStates(base)).toEqual(states);
    expect(await world.stored()).toMatchObject({ state: 'inbox', unread: true });
    expect(presence()).toEqual([true, false, true]);
  });

  it('never shows a completed row again, also in another account', async () => {
    const world = await renderCompletion();
    const { queryClient, items, thread, hook } = world;
    const inScope = items.filter(({ accountId }) => accountId === thread.accountId);
    hook.rerender({ scope: thread.accountId });
    await world.expectShown(inScope);
    hook.rerender({ scope: 'all' });
    await world.expectShown(items);
    const presence = world.recordPresence();
    world.check();
    await expectFinished(queryClient, ['done']);
    hook.rerender({ scope: thread.accountId });
    await world.expectShown(without(inScope, thread));
    await refetch(queryClient);
    expect(presence()).toEqual([true, false]);
  });

  it('completes two threads at the same time and undoes only one', async () => {
    const gate = hold();
    const world = await renderCompletion({ onUpdate: () => gate.released });
    const { base, queryClient, items, thread, toasts } = world;
    const other = items.find(({ id }) => id !== thread.id);
    const presence = world.recordPresence();
    const states = await taskStates(base);
    world.check(other?.id);
    expect(world.shownIds()).toEqual(idsOf(without(items, other)));
    world.check();
    expect(world.shownIds()).toEqual(idsOf(without(items, other, thread)));
    await refetch(queryClient);
    expect(world.shownIds()).toEqual(idsOf(without(items, other, thread)));
    undoOf(toasts, thread);
    act(gate.release);
    await world.expectShown(without(items, other));
    await waitFor(async () => {
      expect(await world.stored()).toMatchObject({ state: 'inbox', unread: true });
    });
    expect(await taskStates(base)).toEqual(states);
    expect(await world.stored(other?.id)).toMatchObject({ state: 'done' });
    expect(Object.values(await taskStates(base, other?.id))).toEqual(['done']);
    expect(presence()).toEqual([true, false, true]);
  });
});
