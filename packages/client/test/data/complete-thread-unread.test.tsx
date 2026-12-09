import { act, waitFor } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { failingOn, hold } from '../support/action-gates';
import { failingUpdate, taskStates } from '../support/task-completion-client';
import {
  expectFinished,
  expectToast,
  hasUndo,
  toastText,
  toastTexts,
  undo,
} from '../support/task-completion-toasts';
import { renderCompletion } from '../support/task-completion-world';

const UNREAD_FAILED = 'Neprečítané sa neobnovilo';

describe('restoring unread after an undo', () => {
  it('keeps a read thread read', async () => {
    const world = await renderCompletion();
    const { queryClient, items, toasts, types } = world;
    const read = items.find(({ unread }) => !unread);
    expect(read).toBeDefined();
    world.check(read?.id);
    await expectFinished(queryClient, ['done']);
    undo(toasts);
    await expectFinished(queryClient, ['done', 'undone']);
    expect(types()).toEqual(['done', 'undone']);
    expect(await world.stored(read?.id)).toMatchObject({ state: 'inbox', unread: false });
    await world.expectShown(items);
  });

  it('shows the error and keeps the thread and tasks restored', async () => {
    const world = await renderCompletion({ intercept: failingOn('markUnread', UNREAD_FAILED) });
    const { base, queryClient, items, toasts } = world;
    const states = await taskStates(base);
    world.check();
    undo(toasts);
    await expectToast(toasts, UNREAD_FAILED);
    await expectFinished(queryClient, ['done', 'undone', 'markUnread']);
    expect(hasUndo(toasts)).toBe(false);
    expect(await taskStates(base)).toEqual(states);
    expect(await world.stored()).toMatchObject({ state: 'inbox', unread: false });
    await world.expectShown(items);
  });

  it('never hides the Späť that is still needed', async () => {
    const world = await renderCompletion({
      onUpdate: failingUpdate((index) => index === 4),
      intercept: failingOn('markUnread', UNREAD_FAILED),
    });
    const { base, queryClient, toasts } = world;
    const states = await taskStates(base);
    world.check();
    await expectFinished(queryClient, ['done']);
    undo(toasts);
    await expectFinished(queryClient, ['done', 'undone', 'markUnread']);
    expect(toastTexts(toasts)).toEqual(['Úlohu sa nepodarilo vrátiť', UNREAD_FAILED]);
    undo(toasts);
    expect(toastTexts(toasts)).toEqual([UNREAD_FAILED]);
    await waitFor(async () => {
      expect(await taskStates(base)).toEqual(states);
    });
  });

  it('never hides the Späť of another thread', async () => {
    const gate = hold();
    const world = await renderCompletion({
      intercept: async (action) => {
        if (action.type === 'markUnread') {
          await gate.released;
        }
        await failingOn('markUnread', UNREAD_FAILED)(action);
      },
    });
    const { base, queryClient, items, toasts, types } = world;
    const other = items.find(({ unread }) => !unread);
    expect(other).toBeDefined();
    world.check();
    undo(toasts);
    await waitFor(() => {
      expect(types()).toEqual(['done', 'undone', 'markUnread']);
    });
    world.check(other?.id);
    act(gate.release);
    await expectFinished(queryClient, ['done', 'undone', 'markUnread', 'done']);
    expect(toastTexts(toasts)).toEqual(['Hotovo', UNREAD_FAILED]);
    undo(toasts);
    expect(toastTexts(toasts)).toEqual([UNREAD_FAILED]);
    await world.expectShown(items);
    expect(Object.values(await taskStates(base, other?.id))).not.toContain('done');
    act(() => {
      toasts.show('Ďalšia správa');
    });
    expect(toastText(toasts)).toBe('Ďalšia správa');
  });
});
