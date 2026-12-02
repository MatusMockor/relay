import type { ThreadSummary } from '@relay/shared';
import { act, waitFor, within, fireEvent } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { failingOn } from './support/action-client';
import { hold } from './support/list-clients';
import { subjectOf } from './support/mail-list';
import { expectFinished } from './support/mutation-log';
import {
  allDone,
  check,
  expectTaskRows,
  failingUpdate,
  openMail,
  renderTasks,
  taskStates,
  UNREAD_TASK,
  without,
} from './support/tasks';
import { layer, openThread } from './support/thread-screen';
import { hasUndoOf, toastTexts, undo, undoButtons } from './support/toasts';

const ERROR = 'Server neodpovedá';

const otherThan = (items: readonly ThreadSummary[], thread: ThreadSummary): ThreadSummary => {
  const other = items.find(({ id }) => id !== thread.id);
  expect(other).toBeDefined();
  return other as ThreadSummary;
};

describe('cards of completed threads', () => {
  it('undoes two completions one after the other', async () => {
    const { base, queryClient, items, thread } = await renderTasks();
    const other = otherThan(items, thread);
    const states = [await taskStates(base), await taskStates(base, other.id)];
    check(thread);
    check(other);
    await expectFinished(queryClient, ['done', 'done']);
    expect(toastTexts()).toEqual(['Hotovo', 'Hotovo']);
    undo(subjectOf(thread));
    await expectTaskRows(without(items, other));
    expect(await taskStates(base, other.id)).toEqual(allDone(states[1] ?? {}));
    undo(subjectOf(other));
    await expectTaskRows(items);
    expect([await taskStates(base), await taskStates(base, other.id)]).toEqual(states);
    expect(toastTexts()).toEqual([]);
  });

  it('drops its Späť when the completion fails, and keeps the other one', async () => {
    const gate = hold();
    const { items, thread } = await renderTasks({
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
    const other = otherThan(items, thread);
    check(thread);
    check(other);
    expect(undoButtons()).toHaveLength(2);
    act(gate.release);
    await waitFor(() => {
      expect(toastTexts()).toEqual(['Hotovo', ERROR]);
    });
    expect([thread, other].map((item) => hasUndoOf(subjectOf(item)))).toEqual([false, true]);
    await expectTaskRows(without(items, other));
  });

  it('replaces its own card with the error and Späť for what is left', async () => {
    const gate = hold();
    const fail = failingUpdate((index) => index === 2 || index === 3, ERROR);
    const updates = { own: 0 };
    const { base, items, thread } = await renderTasks({
      onUpdate: async ({ taskId }) => {
        const ids = Object.keys(await taskStates(base));
        if (!ids.includes(taskId)) {
          return;
        }
        await gate.released;
        updates.own += 1;
        await fail(undefined, updates.own);
      },
    });
    const states = await taskStates(base);
    const other = otherThan(items, thread);
    check(thread);
    check(other);
    act(gate.release);
    await waitFor(() => {
      expect(toastTexts()).toEqual(['Hotovo', ERROR]);
    });
    expect([thread, other].map((item) => hasUndoOf(subjectOf(item)))).toEqual([true, true]);
    undo(subjectOf(thread));
    await waitFor(async () => {
      expect(await taskStates(base)).toEqual(states);
    });
    expect(hasUndoOf(subjectOf(other))).toBe(true);
    await expectTaskRows(without(items, other));
  });

  it('is replaced by a newer action of its thread, whose card a failure only closes itself', async () => {
    const { base, queryClient, items, thread } = await renderTasks({
      intercept: failingOn('undone', ERROR),
    });
    const other = otherThan(items, thread);
    const states = await taskStates(base);
    check(thread);
    check(other);
    await expectFinished(queryClient, ['done', 'done']);
    openMail();
    openThread(thread.id);
    const back = await within(layer()).findByRole('button', { name: 'Vrátiť do Doručenej pošty' });
    fireEvent.click(back);
    expect(toastTexts()).toEqual(['Hotovo', 'Vrátené do Doručenej pošty']);
    await waitFor(() => {
      expect(toastTexts()).toEqual(['Hotovo', ERROR]);
    });
    expect([thread, other].map((item) => hasUndoOf(subjectOf(item)))).toEqual([false, true]);
    expect(await taskStates(base)).toEqual(allDone(states));
  });
});
