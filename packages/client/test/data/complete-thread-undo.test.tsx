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

describe('undoing a completion', () => {
  it('waits for the completion and reverts it once', async () => {
    const gate = hold();
    const world = await renderCompletion({ onUpdate: () => gate.released });
    const { base, queryClient, items, toasts, updates } = world;
    const states = await taskStates(base);
    const before = await world.stored();
    world.check();
    const run = toasts.toasts().at(-1)?.action?.run;
    undo(toasts);
    expect(hasUndo(toasts)).toBe(false);
    await waitFor(() => {
      expect(updates).toHaveLength(2);
    });
    expect(updates.map(({ state }) => state)).toEqual(['done', 'done']);
    expect(run).toBeDefined();
    act(gate.release);
    await expectFinished(queryClient, ['done', 'undone', 'markUnread']);
    expect(updates).toHaveLength(4);
    expect(await taskStates(base)).toEqual(states);
    expect(await world.stored()).toEqual(before);
    await world.expectShown(items);
  });

  it('does nothing when the completion changed nothing', async () => {
    const gate = hold();
    const world = await renderCompletion({
      wrap: (client) => ({
        ...client,
        listTasks: async () => {
          await gate.released;
          return Promise.reject(new Error('Úlohy sa nenačítali'));
        },
      }),
    });
    const { toasts, updates, types } = world;
    world.check();
    undo(toasts);
    act(gate.release);
    await expectToast(toasts, 'Úlohy sa nenačítali');
    expect(hasUndo(toasts)).toBe(false);
    await world.expectShown(world.items);
    expect(updates).toEqual([]);
    expect(types()).toEqual([]);
  });

  it('offers Späť again only for the task that could not be reopened', async () => {
    const world = await renderCompletion({ onUpdate: failingUpdate((index) => index === 4) });
    const { base, queryClient, items, toasts, updates, types } = world;
    const states = await taskStates(base);
    world.check();
    await expectFinished(queryClient, ['done']);
    undo(toasts);
    await expectToast(toasts, 'Úlohu sa nepodarilo vrátiť');
    await expectFinished(queryClient, ['done', 'undone', 'markUnread']);
    const left = updates[3]?.taskId;
    expect(left).toBeDefined();
    expect(await taskStates(base)).toEqual({ ...states, [left ?? '']: 'done' });
    expect(await world.stored()).toMatchObject({ state: 'inbox', unread: true });
    expect(toastText(toasts)).toBe('Úlohu sa nepodarilo vrátiť');

    undo(toasts);
    await waitFor(async () => {
      expect(await taskStates(base)).toEqual(states);
    });
    expect(updates).toHaveLength(5);
    expect(updates[4]).toEqual({ taskId: left, state: states[left ?? ''] });
    await world.expectShown(items);
    expect(hasUndo(toasts)).toBe(false);
    expect(types()).toEqual(['done', 'undone', 'markUnread']);
  });

  it('moves the thread and restores unread on the second Späť when only the move failed', async () => {
    const moves = { failed: 0 };
    const world = await renderCompletion({
      intercept: async (action) => {
        if (action.type !== 'undone' || moves.failed > 0) {
          return;
        }
        moves.failed += 1;
        await Promise.reject(new Error('Vrátenie zlyhalo'));
      },
    });
    const { base, queryClient, items, thread, toasts, updates, types } = world;
    const states = await taskStates(base);
    world.check();
    await expectFinished(queryClient, ['done']);
    undo(toasts);
    await expectToast(toasts, 'Vrátenie zlyhalo');
    expect(await taskStates(base)).toEqual(states);
    expect(types()).toEqual(['done', 'undone']);
    await world.expectShown(without(items, thread));
    undo(toasts);
    await expectFinished(queryClient, ['done', 'undone', 'undone', 'markUnread']);
    expect(updates).toHaveLength(4);
    expect(await world.stored()).toMatchObject({ state: 'inbox', unread: true });
    await world.expectShown(items);
    expect(hasUndo(toasts)).toBe(false);
  });
});
