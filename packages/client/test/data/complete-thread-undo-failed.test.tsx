import { act, waitFor } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { hold } from '../support/action-gates';
import { failingUpdate, taskStates } from '../support/task-completion-client';
import {
  expectFinished,
  expectToast,
  hasUndo,
  toastText,
  undo,
} from '../support/task-completion-toasts';
import { renderCompletion, without } from '../support/task-completion-world';

describe('undoing a completion that failed or is still reopening', () => {
  it('offers Späť after a failed completion only for what its rollback left', async () => {
    const world = await renderCompletion({
      onUpdate: failingUpdate((index) => index === 2 || index === 3, 'Server neodpovedá'),
    });
    const { base, items, toasts, updates, types } = world;
    const states = await taskStates(base);
    world.check();
    await expectToast(toasts, 'Server neodpovedá');
    const left = updates[2]?.taskId;
    expect(await taskStates(base)).toEqual({ ...states, [left ?? '']: 'done' });
    expect(types()).toEqual([]);
    undo(toasts);
    await waitFor(async () => {
      expect(await taskStates(base)).toEqual(states);
    });
    expect(updates).toHaveLength(5);
    await world.expectShown(items);
  });

  it('reverts a failed completion once when Späť was already tapped', async () => {
    const gate = hold();
    const fail = failingUpdate((index) => index === 2 || index === 3, 'Server neodpovedá');
    const world = await renderCompletion({
      onUpdate: async (update, index) => {
        await gate.released;
        await fail(update, index);
      },
    });
    const { base, items, toasts, updates } = world;
    const states = await taskStates(base);
    world.check();
    undo(toasts);
    act(gate.release);
    await expectToast(toasts, 'Server neodpovedá');
    expect(hasUndo(toasts)).toBe(false);
    await waitFor(async () => {
      expect(await taskStates(base)).toEqual(states);
    });
    expect(updates).toHaveLength(5);
    await world.expectShown(items);
  });

  it('cannot complete the thread again while a task is being reopened', async () => {
    const gate = hold();
    const world = await renderCompletion({
      onUpdate: async (update, index) => {
        if (index === 5) {
          await gate.released;
        }
        await failingUpdate((failed) => failed === 4)(update, index);
      },
    });
    const { base, queryClient, items, thread, toasts, completions, updates, types } = world;
    const states = await taskStates(base);
    world.check();
    await expectFinished(queryClient, ['done']);
    undo(toasts);
    await expectFinished(queryClient, ['done', 'undone', 'markUnread']);
    await world.expectShown(items);
    undo(toasts);
    await waitFor(() => {
      expect(updates).toHaveLength(5);
    });
    expect(completions.isBusy(thread.id)).toBe(true);
    world.check();
    expect(toastText(toasts)).toBeNull();
    await world.expectShown(items);
    act(gate.release);
    await waitFor(() => {
      expect(completions.isBusy(thread.id)).toBe(false);
    });
    expect(await taskStates(base)).toEqual(states);
    expect(types()).toEqual(['done', 'undone', 'markUnread']);
    world.check();
    expect(toastText(toasts)).toBe('Hotovo');
    await world.expectShown(without(items, thread));
  });
});
