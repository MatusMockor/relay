import { act, fireEvent, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { toastText } from './support/composer';
import { type Hold, hold } from './support/list-clients';
import { tap } from './support/mail-list';
import { expectFinished } from './support/mutation-log';
import { rowOf, stubRowWidth, swipe } from './support/swipe';
import {
  allDone,
  check,
  expectTaskRows,
  openMail,
  openTasks,
  renderTasks,
  taskStates,
  type TasksOptions,
  without,
} from './support/tasks';
import { layer, openThread } from './support/thread-screen';
import { UNDO } from './support/toasts';

describe('a completion after an older mail action', () => {
  beforeEach(stubRowWidth);

  afterEach(() => {
    vi.restoreAllMocks();
  });

  const renderDone = async ({
    gate,
    error,
    ...options
  }: TasksOptions & { readonly gate: Hold; readonly error: string | null }) => {
    const lists = { held: false };
    const later = hold();
    const rendered = await renderTasks({
      ...options,
      intercept: async (action) => {
        if (action.type !== 'undone') {
          return;
        }
        await gate.released;
        await (error === null ? Promise.resolve() : Promise.reject(new Error(error)));
      },
      wrap: (client) => ({
        ...client,
        listThreads: async (params) => {
          if (lists.held && params.view === 'tasks') {
            await later.released;
          }
          return client.listThreads(params);
        },
      }),
    });
    const { queryClient, thread } = rendered;
    const states = await taskStates(rendered.base);
    lists.held = true;
    openMail();
    swipe(rowOf(thread), 200);
    await expectFinished(queryClient, ['done']);
    return { ...rendered, states, showLists: later.release };
  };

  type Done = Awaited<ReturnType<typeof renderDone>>;

  const startOlderUndo = ({ types }: Done): Promise<void> => {
    tap(UNDO);
    return waitFor(() => {
      expect(types()).toEqual(['done', 'undone']);
    });
  };

  const startOlderReturn = async ({ thread, types }: Done): Promise<void> => {
    openThread(thread.id, 'mail');
    const button = await within(layer()).findByRole('button', {
      name: 'Vrátiť do Doručenej pošty',
    });
    fireEvent.click(button, { detail: 0 });
    await waitFor(() => {
      expect(types()).toEqual(['done', 'undone']);
    });
  };

  const complete = async ({ items, thread, updates }: Done): Promise<void> => {
    openTasks();
    await expectTaskRows(items);
    check(thread);
    expect(toastText()).toBe('Hotovo');
    await expectTaskRows(without(items, thread));
    expect(updates).toEqual([]);
  };

  it.each([
    ['Späť', startOlderUndo, ['done', 'undone', 'markUnread'], true],
    ['return', startOlderReturn, ['done', 'undone'], false],
  ] as const)(
    'waits for an older %s that succeeds, and its own Späť restores everything',
    async (_name, startOlder, older, unread) => {
      const gate = hold();
      const done = await renderDone({ gate, error: null });
      const { base, queryClient, items, thread, log, states, stored, showLists } = done;
      await startOlder(done);
      await complete(done);
      act(gate.release);
      await expectFinished(queryClient, [...older, 'done']);
      expect(log).toEqual([...older, 'task done', 'task done', 'done']);
      expect(await stored()).toMatchObject({ state: 'done', markedDone: true });
      expect(await taskStates(base)).toEqual(allDone(states));
      act(showLists);
      await expectTaskRows(without(items, thread));
      tap(UNDO);
      const restored = unread ? ['undone', 'markUnread'] : ['undone'];
      await expectFinished(queryClient, [...older, 'done', ...restored] as never);
      expect(await taskStates(base)).toEqual(states);
      expect(await stored()).toMatchObject({ state: 'inbox', unread });
      await expectTaskRows(items);
    },
  );

  it.each([
    ['Späť', startOlderUndo],
    ['return', startOlderReturn],
  ] as const)('finishes after an older %s that fails', async (_name, startOlder) => {
    const gate = hold();
    const done = await renderDone({ gate, error: 'Vrátenie zlyhalo' });
    const { base, queryClient, items, thread, log, states, stored, showLists } = done;
    await startOlder(done);
    await complete(done);
    act(gate.release);
    await expectFinished(queryClient, ['done', 'undone']);
    expect(log).toEqual(['done', 'task done', 'task done']);
    expect(toastText()).toBe('Vrátenie zlyhalo');
    expect(await stored()).toMatchObject({ state: 'done', markedDone: true });
    expect(await taskStates(base)).toEqual(allDone(states));
    act(showLists);
    await expectTaskRows(without(items, thread));
    tap(UNDO);
    await waitFor(async () => {
      expect(await taskStates(base)).toEqual(states);
    });
    await expectFinished(queryClient, ['done', 'undone']);
    expect(await stored()).toMatchObject({ state: 'done', markedDone: true });
  });

  it.each([
    ['succeeds', null, ['done', 'undone', 'done', 'task done', 'task done']],
    ['fails', 'Vrátenie zlyhalo', ['done', 'task done', 'task done']],
  ] as const)(
    'lets a pending Späť of a return that %s finish before any task closes',
    async (_name, error, order) => {
      const gate = hold();
      const done = await renderDone({ gate, error });
      const { base, queryClient, log, states, stored } = done;
      await startOlderReturn(done);
      tap(UNDO);
      await complete(done);
      act(gate.release);
      await waitFor(() => {
        expect(log).toEqual(order);
        expect(queryClient.isMutating()).toBe(0);
      });
      expect(await stored()).toMatchObject({ state: 'done', markedDone: true });
      expect(await taskStates(base)).toEqual(allDone(states));
    },
  );

  it('offers Späť for what is left when both the older action and the completion fail', async () => {
    const gate = hold();
    const done = await renderDone({
      gate,
      error: 'Vrátenie zlyhalo',
      onUpdate: (_update, index) =>
        index === 2 || index === 3 ? Promise.reject(new Error('Úloha zlyhala')) : Promise.resolve(),
    });
    const { base, queryClient, states, updates } = done;
    await startOlderUndo(done);
    await complete(done);
    act(gate.release);
    await waitFor(() => {
      expect(toastText()).toBe('Úloha zlyhala');
    });
    expect(Object.values(await taskStates(base))).toContain('done');
    tap(UNDO);
    await waitFor(async () => {
      expect(await taskStates(base)).toEqual(states);
    });
    expect(updates).toHaveLength(5);
    await expectFinished(queryClient, ['done', 'undone']);
  });
});
