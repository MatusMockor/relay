import { act, waitFor } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { toastStore } from '../src/state/toast-store';
import { failingOn } from './support/action-client';
import { toastText } from './support/composer';
import { hold } from './support/list-clients';
import { tap } from './support/mail-list';
import { expectFinished } from './support/mutation-log';
import { pointerClick } from './support/swipe';
import {
  check,
  checkOf,
  expectTaskRows,
  expectToast,
  failingUpdate,
  renderTasks,
  taskStates,
  undoButton,
} from './support/tasks';
import { toastTexts, UNDO } from './support/toasts';

describe('restoring unread after an undo', () => {
  it('keeps a read thread read', async () => {
    const { queryClient, items, types, stored } = await renderTasks();
    const read = items.find(({ unread }) => !unread);
    pointerClick(checkOf(read));
    await expectFinished(queryClient, ['done']);
    tap(UNDO);
    await expectFinished(queryClient, ['done', 'undone']);
    expect(types()).toEqual(['done', 'undone']);
    expect(await stored(read?.id)).toMatchObject({ state: 'inbox', unread: false });
    await expectTaskRows(items);
  });

  it('shows the error and keeps the thread and tasks restored', async () => {
    const { base, queryClient, items, thread, stored } = await renderTasks({
      intercept: failingOn('markUnread', 'Neprečítané sa neobnovilo'),
    });
    const states = await taskStates(base);
    pointerClick(checkOf(thread));
    tap(UNDO);
    await expectToast('Neprečítané sa neobnovilo');
    await expectFinished(queryClient, ['done', 'undone', 'markUnread']);
    expect(undoButton()).toBeNull();
    expect(await taskStates(base)).toEqual(states);
    expect(await stored()).toMatchObject({ state: 'inbox', unread: false });
    await expectTaskRows(items);
  });

  it('never hides the Späť that is still needed', async () => {
    const { base, queryClient, thread } = await renderTasks({
      onUpdate: failingUpdate((index) => index === 4),
      intercept: failingOn('markUnread', 'Neprečítané sa neobnovilo'),
    });
    const states = await taskStates(base);
    pointerClick(checkOf(thread));
    await expectFinished(queryClient, ['done']);
    tap(UNDO);
    await expectFinished(queryClient, ['done', 'undone', 'markUnread']);
    expect(toastTexts()).toEqual(['Úlohu sa nepodarilo vrátiť', 'Neprečítané sa neobnovilo']);
    tap(UNDO);
    expect(toastTexts()).toEqual(['Neprečítané sa neobnovilo']);
    await waitFor(async () => {
      expect(await taskStates(base)).toEqual(states);
    });
  });

  it('never hides the Späť of another thread', async () => {
    const gate = hold();
    const { base, queryClient, items, thread, types } = await renderTasks({
      intercept: async (action) => {
        if (action.type === 'markUnread') {
          await gate.released;
        }
        await failingOn('markUnread', 'Neprečítané sa neobnovilo')(action);
      },
    });
    const other = items.find(({ unread }) => !unread);
    check(thread);
    tap(UNDO);
    await waitFor(() => {
      expect(types()).toEqual(['done', 'undone', 'markUnread']);
    });
    check(other);
    act(gate.release);
    await expectFinished(queryClient, ['done', 'undone', 'markUnread', 'done']);
    expect(toastTexts()).toEqual(['Hotovo', 'Neprečítané sa neobnovilo']);
    tap(UNDO);
    expect(toastTexts()).toEqual(['Neprečítané sa neobnovilo']);
    await expectTaskRows(items);
    expect(Object.values(await taskStates(base, other?.id))).not.toContain('done');
    act(() => {
      toastStore.show('Ďalšia správa');
    });
    expect(toastText()).toBe('Ďalšia správa');
  });
});
