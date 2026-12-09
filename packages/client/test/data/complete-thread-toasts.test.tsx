import type { ThreadSummary } from '@relay/shared';
import { act, waitFor } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { failingOn, hold } from '../support/action-gates';
import { allDone, failingUpdate, taskStates, UNREAD_TASK } from '../support/task-completion-client';
import { openThread } from '../support/task-completion-thread';
import {
  expectFinished,
  hasUndoOf,
  toastTexts,
  undoCards,
  undoOf,
} from '../support/task-completion-toasts';
import { renderCompletion, without } from '../support/task-completion-world';

const ERROR = 'Server neodpovedá';

const otherThan = (items: readonly ThreadSummary[], thread: ThreadSummary): ThreadSummary => {
  const other = items.find(({ id }) => id !== thread.id);
  expect(other).toBeDefined();
  return other as ThreadSummary;
};

describe('cards of completed threads', () => {
  it('undoes two completions one after the other', async () => {
    const world = await renderCompletion();
    const { base, queryClient, items, thread, toasts } = world;
    const other = otherThan(items, thread);
    const states = [await taskStates(base), await taskStates(base, other.id)];
    world.check();
    world.check(other.id);
    await expectFinished(queryClient, ['done', 'done']);
    expect(toastTexts(toasts)).toEqual(['Hotovo', 'Hotovo']);
    undoOf(toasts, thread);
    await world.expectShown(without(items, other));
    expect(await taskStates(base, other.id)).toEqual(allDone(states[1] ?? {}));
    undoOf(toasts, other);
    await world.expectShown(items);
    expect([await taskStates(base), await taskStates(base, other.id)]).toEqual(states);
    expect(toastTexts(toasts)).toEqual([]);
  });

  it('drops its Späť when the completion fails, and keeps the other one', async () => {
    const gate = hold();
    const world = await renderCompletion({
      wrap: (client) => ({
        ...client,
        listTasks: async (query) => {
          if (query.threadId !== UNREAD_TASK) {
            return client.listTasks(query);
          }
          await gate.released;
          return Promise.reject(new Error(ERROR));
        },
      }),
    });
    const { items, thread, toasts } = world;
    const other = otherThan(items, thread);
    world.check();
    world.check(other.id);
    expect(undoCards(toasts)).toHaveLength(2);
    act(gate.release);
    await waitFor(() => {
      expect(toastTexts(toasts)).toEqual(['Hotovo', ERROR]);
    });
    expect([thread, other].map((item) => hasUndoOf(toasts, item))).toEqual([false, true]);
    await world.expectShown(without(items, other));
  });

  it('replaces its own card with the error and Späť for what is left', async () => {
    const gate = hold();
    const fail = failingUpdate((index) => index === 2 || index === 3, ERROR);
    const updates = { own: 0 };
    const world = await renderCompletion({
      onUpdate: async ({ taskId }) => {
        const ids = Object.keys(await taskStates(world.base));
        if (!ids.includes(taskId)) {
          return;
        }
        await gate.released;
        updates.own += 1;
        await fail(undefined, updates.own);
      },
    });
    const { base, items, thread, toasts } = world;
    const states = await taskStates(base);
    const other = otherThan(items, thread);
    world.check();
    world.check(other.id);
    act(gate.release);
    await waitFor(() => {
      expect(toastTexts(toasts)).toEqual(['Hotovo', ERROR]);
    });
    expect([thread, other].map((item) => hasUndoOf(toasts, item))).toEqual([true, true]);
    undoOf(toasts, thread);
    await waitFor(async () => {
      expect(await taskStates(base)).toEqual(states);
    });
    expect(hasUndoOf(toasts, other)).toBe(true);
    await world.expectShown(without(items, other));
  });

  it('is replaced by a newer action of its thread, whose card a failure only closes itself', async () => {
    const world = await renderCompletion({ intercept: failingOn('undone', ERROR) });
    const { base, queryClient, items, thread, toasts } = world;
    const other = otherThan(items, thread);
    const states = await taskStates(base);
    world.check();
    world.check(other.id);
    await expectFinished(queryClient, ['done', 'done']);
    const opened = await openThread(world);
    act(() => {
      world.hook.result.current.mail.returnToInbox(opened.thread());
    });
    expect(toastTexts(toasts)).toEqual(['Hotovo', 'Vrátené do Doručenej pošty']);
    await waitFor(() => {
      expect(toastTexts(toasts)).toEqual(['Hotovo', ERROR]);
    });
    expect([thread, other].map((item) => hasUndoOf(toasts, item))).toEqual([false, true]);
    expect(await taskStates(base)).toEqual(allDone(states));
  });
});
