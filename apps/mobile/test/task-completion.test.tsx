import { queryKeys } from '@relay/client/react';
import type { ThreadSummary } from '@relay/shared';
import { act, renderHook, screen, waitFor } from '@testing-library/react';
import type { ReactNode } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { AppProviders } from '../src/composition/AppProviders';
import { useMobileUi } from '../src/state/mobile-ui-store';
import { runToastAction, useToastStore } from '../src/state/toast-store';
import { useCompleteThread } from '../src/tasks/use-complete-thread';
import { failingOn } from './support/action-client';
import { toastText } from './support/composer';
import { advanceTapClock, freezeTapClock } from './support/frozen-clock';
import { hold } from './support/list-clients';
import { subjectOf, tap } from './support/mail-list';
import { expectFinished } from './support/mutation-log';
import { testDependencies, testQueryClient } from './support/render-mobile';
import { pointerClick } from './support/swipe';
import {
  check,
  checkOf,
  EMPTY_TASKS,
  expectTaskRows,
  listTaskThreads,
  panel,
  renderTasks,
  taskClient,
  taskRow,
  taskStates,
  taskSubjects,
  UNREAD_TASK,
  without,
} from './support/tasks';
import { undo, UNDO } from './support/toasts';

const recordPresence = (thread: ThreadSummary): (() => boolean[]) => {
  const isShown = () => taskSubjects().includes(subjectOf(thread));
  const seen = [isShown()];
  const observer = new MutationObserver(() => {
    const shown = isShown();
    if (seen.at(-1) === shown) {
      return;
    }
    seen.push(shown);
  });
  observer.observe(panel(), { childList: true, subtree: true, characterData: true });
  return () => seen;
};

const refetch = async (queryClient: ReturnType<typeof testQueryClient>): Promise<void> => {
  await act(() => queryClient.refetchQueries({ queryKey: queryKeys.threadLists() }));
};

describe('completing a thread', () => {
  afterEach(() => {
    vi.useRealTimers();
  });

  it('stays hidden while lists refetch and comes back exactly once after a failure', async () => {
    const gate = hold();
    const { base, queryClient, items, thread } = await renderTasks({
      onUpdate: async (_update, index) => {
        if (index !== 2) {
          return;
        }
        await gate.released;
        await Promise.reject(new Error('Server neodpovedá'));
      },
    });
    const presence = recordPresence(thread);
    pointerClick(checkOf(thread));
    await waitFor(async () => {
      expect(Object.values(await taskStates(base)).sort()).not.toEqual(['open', 'waiting']);
    });
    expect((await listTaskThreads(base)).map(({ id }) => id)).toContain(thread.id);
    await refetch(queryClient);
    await refetch(queryClient);
    expect(taskSubjects()).toEqual(without(items, thread).map(subjectOf));
    act(gate.release);
    await screen.findByText('Server neodpovedá');
    await expectTaskRows(items);
    await refetch(queryClient);
    await expectTaskRows(items);
    expect(presence()).toEqual([true, false, true]);
  });

  it('comes back once when only moving the thread fails after a refetch without it', async () => {
    const gate = hold();
    const { base, queryClient, items, thread, types, stored } = await renderTasks({
      intercept: async (action) => {
        await gate.released;
        await failingOn('done', 'Presun zlyhal')(action);
      },
    });
    const states = await taskStates(base);
    const presence = recordPresence(thread);
    pointerClick(checkOf(thread));
    await waitFor(() => {
      expect(types()).toEqual(['done']);
    });
    expect((await listTaskThreads(base)).map(({ id }) => id)).not.toContain(thread.id);
    await refetch(queryClient);
    act(gate.release);
    await screen.findByText('Presun zlyhal');
    expect(screen.queryByRole('button', { name: UNDO })).toBeNull();
    await expectTaskRows(items);
    expect(await taskStates(base)).toEqual(states);
    expect(await stored()).toMatchObject({ state: 'inbox', unread: true });
    expect(presence()).toEqual([true, false, true]);
  });

  it('never shows a completed row again, also in another account', async () => {
    const { queryClient, items, thread } = await renderTasks();
    const inScope = items.filter(({ accountId }) => accountId === thread.accountId);
    act(() => {
      useMobileUi.getState().selectScope(thread.accountId);
    });
    await expectTaskRows(inScope);
    act(() => {
      useMobileUi.getState().selectScope('all');
    });
    await expectTaskRows(items);
    const presence = recordPresence(thread);
    pointerClick(checkOf(thread));
    await expectFinished(queryClient, ['done']);
    act(() => {
      useMobileUi.getState().selectScope(thread.accountId);
    });
    await expectTaskRows(without(inScope, thread));
    await refetch(queryClient);
    expect(presence()).toEqual([true, false]);
  });

  it('completes two threads at the same time and undoes only one', async () => {
    const gate = hold();
    const { base, queryClient, items, thread, stored } = await renderTasks({
      onUpdate: () => gate.released,
    });
    const other = items.find(({ id }) => id !== thread.id);
    const presence = recordPresence(thread);
    const states = await taskStates(base);
    check(other);
    expect(taskSubjects()).toEqual(without(items, other).map(subjectOf));
    check(thread);
    expect(taskSubjects()).toEqual(without(items, other, thread).map(subjectOf));
    await refetch(queryClient);
    expect(taskSubjects()).toEqual(without(items, other, thread).map(subjectOf));
    undo(subjectOf(thread));
    act(gate.release);
    await expectTaskRows(without(items, other));
    await waitFor(async () => {
      expect(await stored()).toMatchObject({ state: 'inbox', unread: true });
    });
    expect(await taskStates(base)).toEqual(states);
    expect(await stored(other?.id)).toMatchObject({ state: 'done' });
    expect(Object.values(await taskStates(base, other?.id))).toEqual(['done']);
    expect(presence()).toEqual([true, false, true]);
  });

  it('starts once on a double tap and protects the next row from the second tap', async () => {
    const gate = hold();
    const { queryClient, items, updates, types } = await renderTasks({
      onUpdate: () => gate.released,
    });
    const first = checkOf(items[0]);
    const next = checkOf(items[1]);
    freezeTapClock();
    act(() => {
      first.click();
      first.click();
    });
    advanceTapClock(349);
    pointerClick(next);
    pointerClick(taskRow(items[1]));
    expect(useMobileUi.getState().opened).toBeNull();
    await waitFor(() => {
      expect(updates).toHaveLength(1);
    });
    act(gate.release);
    await expectFinished(queryClient, ['done']);
    expect(updates).toHaveLength(1);
    expect(types()).toEqual(['done']);
    await expectTaskRows(items.slice(1));
    advanceTapClock(1);
    pointerClick(taskRow(items[1]));
    expect(useMobileUi.getState().opened?.threadId).toBe(items[1]?.id);
  });

  it('can complete the last thread and shows the empty state at once', async () => {
    const { items } = await renderTasks();
    const last = items.find(({ activeTask }) => activeTask?.priority === 'none');
    const scope = last?.accountId ?? 'all';
    expect(items.filter(({ accountId }) => accountId === scope)).toHaveLength(1);
    act(() => {
      useMobileUi.getState().selectScope(scope);
    });
    await expectTaskRows([last as ThreadSummary]);
    pointerClick(checkOf(last));
    expect(panel().querySelector('[role="status"]')?.textContent).toBe(EMPTY_TASKS);
    tap(UNDO);
    await expectTaskRows([last as ThreadSummary]);
  });

  it('keeps its guard, completion and undo after the component unmounts', async () => {
    const gate = hold();
    const recorded = taskClient({ onUpdate: () => gate.released });
    const thread = (await recorded.base.getThread(UNREAD_TASK)).thread;
    const states = await taskStates(recorded.base);
    const dependencies = testDependencies({ client: recorded.client });
    const queryClient = testQueryClient();
    const wrapper = ({ children }: { readonly children: ReactNode }) => (
      <AppProviders dependencies={dependencies} queryClient={queryClient}>
        {children}
      </AppProviders>
    );
    const first = renderHook(useCompleteThread, { wrapper });
    act(() => {
      first.result.current(thread);
    });
    first.unmount();
    const second = renderHook(useCompleteThread, { wrapper });
    const { toasts } = useToastStore.getState();
    expect(toasts).toHaveLength(1);
    act(() => {
      second.result.current(thread);
    });
    expect(useToastStore.getState().toasts).toBe(toasts);
    second.unmount();
    act(() => {
      runToastAction(toasts[0]?.id ?? 0);
    });
    act(gate.release);
    await expectFinished(queryClient, ['done', 'undone', 'markUnread']);
    expect(recorded.updates.map(({ state }) => state).sort()).toEqual([
      'done',
      'done',
      'open',
      'waiting',
    ]);
    expect(await taskStates(recorded.base)).toEqual(states);
    expect((await recorded.base.getThread(thread.id)).thread).toEqual(thread);
    expect(toastText()).toBeNull();
  });
});
