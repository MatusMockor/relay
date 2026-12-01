import { queryKeys } from '@relay/client/react';
import type { ThreadDetail } from '@relay/shared';
import { act, waitFor } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { useToastStore } from '../src/state/toast-store';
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
  UNREAD_TASK,
  without,
} from './support/tasks';

describe('undoing a completion', () => {
  it('waits for the completion and reverts it once', async () => {
    const gate = hold();
    const { base, queryClient, items, thread, updates, stored } = await renderTasks({
      onUpdate: () => gate.released,
    });
    const states = await taskStates(base);
    const before = await stored();
    pointerClick(checkOf(thread));
    const run = useToastStore.getState().toast?.action?.run;
    tap('Späť');
    expect(undoButton()).toBeNull();
    await waitFor(() => {
      expect(updates).toHaveLength(2);
    });
    expect(updates.map(({ state }) => state)).toEqual(['done', 'done']);
    expect(run).toBeDefined();
    act(gate.release);
    await expectFinished(queryClient, ['done', 'undone', 'markUnread']);
    expect(updates).toHaveLength(4);
    expect(await taskStates(base)).toEqual(states);
    expect(await stored()).toEqual(before);
    await expectTaskRows(items);
  });

  it('does nothing when the completion changed nothing', async () => {
    const gate = hold();
    const { items, thread, updates, types } = await renderTasks({
      wrap: (client) => ({
        ...client,
        listTasks: async () => {
          await gate.released;
          return Promise.reject(new Error('Úlohy sa nenačítali'));
        },
      }),
    });
    pointerClick(checkOf(thread));
    tap('Späť');
    act(gate.release);
    await expectToast('Úlohy sa nenačítali');
    expect(undoButton()).toBeNull();
    await expectTaskRows(items);
    expect(updates).toEqual([]);
    expect(types()).toEqual([]);
  });

  it('offers Späť again only for the task that could not be reopened', async () => {
    const { base, queryClient, items, thread, updates, types, stored } = await renderTasks({
      onUpdate: failingUpdate((index) => index === 4),
    });
    const states = await taskStates(base);
    pointerClick(checkOf(thread));
    await expectFinished(queryClient, ['done']);
    tap('Späť');
    await expectToast('Úlohu sa nepodarilo vrátiť');
    await expectFinished(queryClient, ['done', 'undone', 'markUnread']);
    const left = updates[3]?.taskId;
    expect(left).toBeDefined();
    expect(await taskStates(base)).toEqual({ ...states, [left ?? '']: 'done' });
    expect(await stored()).toMatchObject({ state: 'inbox', unread: true });
    expect(toastText()).toBe('Úlohu sa nepodarilo vrátiť');

    tap('Späť');
    await waitFor(async () => {
      expect(await taskStates(base)).toEqual(states);
    });
    expect(updates).toHaveLength(5);
    expect(updates[4]).toEqual({ taskId: left, state: states[left ?? ''] });
    await expectTaskRows(items);
    expect(undoButton()).toBeNull();
    expect(types()).toEqual(['done', 'undone', 'markUnread']);
  });

  it('moves the thread and restores unread on the second Späť when only the move failed', async () => {
    const moves = { failed: 0 };
    const { base, queryClient, items, thread, updates, types, stored } = await renderTasks({
      intercept: async (action) => {
        if (action.type !== 'undone' || moves.failed > 0) {
          return;
        }
        moves.failed += 1;
        await Promise.reject(new Error('Vrátenie zlyhalo'));
      },
    });
    const states = await taskStates(base);
    pointerClick(checkOf(thread));
    await expectFinished(queryClient, ['done']);
    tap('Späť');
    await expectToast('Vrátenie zlyhalo');
    expect(await taskStates(base)).toEqual(states);
    expect(types()).toEqual(['done', 'undone']);
    await expectTaskRows(without(items, thread));
    tap('Späť');
    await expectFinished(queryClient, ['done', 'undone', 'undone', 'markUnread']);
    expect(updates).toHaveLength(4);
    expect(await stored()).toMatchObject({ state: 'inbox', unread: true });
    await expectTaskRows(items);
    expect(undoButton()).toBeNull();
  });

  it('offers Späť after a failed completion only for what its rollback left', async () => {
    const { base, items, thread, updates, types } = await renderTasks({
      onUpdate: failingUpdate((index) => index === 2 || index === 3, 'Server neodpovedá'),
    });
    const states = await taskStates(base);
    pointerClick(checkOf(thread));
    await expectToast('Server neodpovedá');
    const left = updates[2]?.taskId;
    expect(await taskStates(base)).toEqual({ ...states, [left ?? '']: 'done' });
    expect(types()).toEqual([]);
    tap('Späť');
    await waitFor(async () => {
      expect(await taskStates(base)).toEqual(states);
    });
    expect(updates).toHaveLength(5);
    await expectTaskRows(items);
  });

  it('reverts a failed completion once when Späť was already tapped', async () => {
    const gate = hold();
    const fail = failingUpdate((index) => index === 2 || index === 3, 'Server neodpovedá');
    const { base, items, thread, updates } = await renderTasks({
      onUpdate: async (update, index) => {
        await gate.released;
        await fail(update, index);
      },
    });
    const states = await taskStates(base);
    pointerClick(checkOf(thread));
    tap('Späť');
    act(gate.release);
    await expectToast('Server neodpovedá');
    expect(undoButton()).toBeNull();
    await waitFor(async () => {
      expect(await taskStates(base)).toEqual(states);
    });
    expect(updates).toHaveLength(5);
    await expectTaskRows(items);
  });

  it('cannot complete the thread again while a task is being reopened', async () => {
    const gate = hold();
    const { base, queryClient, items, thread, updates, types } = await renderTasks({
      onUpdate: async (update, index) => {
        if (index === 5) {
          await gate.released;
        }
        await failingUpdate((failed) => failed === 4)(update, index);
      },
    });
    const states = await taskStates(base);
    pointerClick(checkOf(thread));
    await expectFinished(queryClient, ['done']);
    tap('Späť');
    await expectFinished(queryClient, ['done', 'undone', 'markUnread']);
    await expectTaskRows(items);
    tap('Späť');
    await waitFor(() => {
      expect(updates).toHaveLength(5);
    });
    expect(checkOf(thread).disabled).toBe(true);
    check(thread);
    expect(toastText()).toBeNull();
    await expectTaskRows(items);
    act(gate.release);
    await waitFor(() => {
      expect(checkOf(thread).disabled).toBe(false);
    });
    expect(await taskStates(base)).toEqual(states);
    expect(types()).toEqual(['done', 'undone', 'markUnread']);
    check(thread);
    expect(toastText()).toBe('Hotovo');
    await expectTaskRows(without(items, thread));
  });

  it('refreshes the lists, the tasks and the open thread after every step', async () => {
    const { base, queryClient, thread } = await renderTasks({
      onUpdate: failingUpdate((index) => index === 3 || index === 4),
      wrap: (client) => ({
        ...client,
        getThread: async (id) => structuredClone(await client.getThread(id)),
      }),
    });
    const keys = [queryKeys.tasks({}), queryKeys.thread(thread.id)];
    const load = async () => {
      await queryClient.fetchQuery({ queryKey: keys[0] ?? [], queryFn: () => base.listTasks({}) });
      await queryClient.fetchQuery<ThreadDetail>({
        queryKey: keys[1] ?? [],
        queryFn: () => base.getThread(UNREAD_TASK),
      });
      expect(invalidated()).toEqual([false, false]);
    };
    const invalidated = () =>
      keys.map((queryKey) => queryClient.getQueryState(queryKey)?.isInvalidated);
    const expectRefreshed = () =>
      waitFor(() => {
        expect(invalidated()).toEqual([true, true]);
      });
    await load();
    pointerClick(checkOf(thread));
    await expectRefreshed();
    await load();
    tap('Späť');
    await expectToast('Úlohu sa nepodarilo vrátiť');
    await expectFinished(queryClient, ['done', 'undone', 'markUnread']);
    await expectRefreshed();
    await load();
    tap('Späť');
    await expectRefreshed();
  });
});
