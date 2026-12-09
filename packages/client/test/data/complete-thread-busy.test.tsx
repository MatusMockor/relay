import { act, waitFor } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { failingOn, hold } from '../support/action-gates';
import { failingUpdate, taskStates } from '../support/task-completion-client';
import { expectToast, undo } from '../support/task-completion-toasts';
import { renderCompletion } from '../support/task-completion-world';

describe('a busy thread in Úlohy', () => {
  it('enables its completion only after unread is restored', async () => {
    const gate = hold();
    const world = await renderCompletion({
      intercept: async (action) => {
        if (action.type === 'markUnread') {
          await gate.released;
        }
        await failingOn('markUnread', 'Neprečítané sa neobnovilo')(action);
      },
    });
    const { queryClient, items, toasts, types } = world;
    world.check();
    undo(toasts);
    await world.expectShown(items);
    await waitFor(() => {
      expect(types()).toEqual(['done', 'undone', 'markUnread']);
    });
    expect(world.busyShown()).toBe(true);
    expect(world.busyShown(items[0]?.id)).toBe(false);
    act(gate.release);
    await waitFor(() => {
      expect(world.busyShown()).toBe(false);
    });
    expect(queryClient.isMutating()).toBe(0);
  });

  it('stays busy without a gap when Späť is tapped again before unread is restored', async () => {
    const gate = hold();
    const world = await renderCompletion({
      onUpdate: failingUpdate((index) => index === 4),
      intercept: (action) => (action.type === 'markUnread' ? gate.released : Promise.resolve()),
    });
    const { base, items, toasts, types, updates } = world;
    const states = await taskStates(base);
    world.check();
    undo(toasts);
    await expectToast(toasts, 'Úlohu sa nepodarilo vrátiť');
    await waitFor(() => {
      expect(types()).toEqual(['done', 'undone', 'markUnread']);
    });
    await world.expectShown(items);
    const busy = world.recordBusy();
    undo(toasts);
    expect(world.busyShown()).toBe(true);
    expect(updates).toHaveLength(4);
    act(gate.release);
    await waitFor(() => {
      expect(world.busyShown()).toBe(false);
    });
    expect(busy()).toEqual([true, false]);
    expect(updates).toHaveLength(5);
    expect(await taskStates(base)).toEqual(states);
    expect(types()).toEqual(['done', 'undone', 'markUnread']);
  });
});
