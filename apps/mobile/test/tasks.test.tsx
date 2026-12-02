import { PRIORITY_GROUP_LABEL } from '@relay/client';
import { demoIds } from '@relay/client/demo';
import { TASK_PRIORITIES, type ThreadSummary } from '@relay/shared';
import { act, screen, waitFor, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { useMobileUi } from '../src/state/mobile-ui-store';
import { subjectOf, tap } from './support/mail-list';
import { expectFinished } from './support/mutation-log';
import { pointerClick } from './support/swipe';
import {
  allDone,
  checkOf,
  expectTaskRows,
  groupTitles,
  inTaskOrder,
  listTaskThreads,
  panel,
  renderTasks,
  taskRow,
  taskStates,
  taskSubjects,
  TASKS,
  UNREAD_TASK,
  without,
} from './support/tasks';
import { layer, openThread, queryLayer } from './support/thread-screen';
import { UNDO } from './support/toasts';

const visibleText = (): string => {
  const names = [...panel().querySelectorAll('[aria-label]')].map((element) =>
    element.getAttribute('aria-label'),
  );
  return [panel().textContent, ...names].join('\n');
};

describe('tasks', () => {
  it('shows one row per thread in desktop order', async () => {
    const { base, items } = await renderTasks({
      wrap: (client) => ({
        ...client,
        listThreads: async (params) => {
          const page = await client.listThreads(params);
          return params.view === 'tasks' ? { ...page, items: page.items.toReversed() } : page;
        },
      }),
    });
    const listed = (await base.listThreads(TASKS)).items;
    expect(listed.length).toBeGreaterThan(3);
    const expected = inTaskOrder(listed);
    const shown = taskSubjects().map(
      (subject) => listed.find((thread) => subjectOf(thread) === subject)?.id,
    );
    expect(shown).toEqual(expected.map(({ id }) => id));
    expect((await base.listTasks({ threadId: UNREAD_TASK })).items).toHaveLength(2);
    const used = TASK_PRIORITIES.filter((priority) =>
      items.some(({ activeTask }) => activeTask?.priority === priority),
    );
    expect(used.length).toBeGreaterThan(2);
    const labels = [...panel().querySelectorAll('.m-group-title > span')];
    expect(labels.map(({ textContent }) => textContent)).toEqual(
      used.map((priority) => PRIORITY_GROUP_LABEL[priority]),
    );
    expect(within(panel()).getAllByRole('list')).toHaveLength(used.length);
  });

  it('shows no heading for a priority without threads', async () => {
    const { base, queryClient, items } = await renderTasks();
    const urgent = items.filter(({ activeTask }) => activeTask?.priority === 'urgent');
    expect(urgent).toHaveLength(1);
    expect(groupTitles()[0]).toBe('Urgentné, 1 konverzácia');
    await base.updateTask(demoIds.task(urgent[0]?.id ?? ''), { state: 'done' });
    await act(() => queryClient.invalidateQueries());
    await expectTaskRows(without(items, ...urgent));
    expect(groupTitles().join()).not.toContain('Urgentné');
  });

  it('shows mail subjects, not AI or task titles', async () => {
    const { base, items } = await renderTasks();
    const { items: tasks } = await base.listTasks({});
    const texts = tasks
      .flatMap(({ title, aiWhat }) => [title, aiWhat])
      .filter((text) => text !== null)
      .filter((text) => !items.some(({ subject }) => subject.includes(text)));
    expect(texts.length).toBeGreaterThan(5);
    const summaries = items.flatMap(({ aiOneLiner }) => aiOneLiner ?? []);
    expect(summaries.length).toBeGreaterThan(3);
    [...texts, ...summaries].forEach((text) => {
      expect(visibleText()).not.toContain(text);
    });
    const vat = items.find(({ id }) => id === demoIds.thread('fl-dph'));
    expect((await base.listTasks({ threadId: vat?.id })).items[0]?.source).toBe('ai');
    expect(taskRow(vat).textContent).toContain(vat?.subject);
    const names = within(panel())
      .getAllByRole('button')
      .map((button) => button.getAttribute('aria-label') ?? '');
    expect(names.filter((name) => name.startsWith('Dokončiť úlohy: '))).toHaveLength(items.length);
    expect(names).toHaveLength(items.length * 2 + 1);
    expect(visibleText()).not.toMatch(/Pridať|Upraviť|Priorita|Nová úloha/);
    expect(panel().querySelectorAll('select, input, textarea')).toHaveLength(0);
  });

  it('completes every open task and undoes everything', async () => {
    const { base, queryClient, items, thread, updates, types, stored } = await renderTasks();
    const states = await taskStates(base);
    expect(Object.values(states).sort()).toEqual(['open', 'waiting']);
    const before = await stored();
    expect(before).toMatchObject({ state: 'inbox', unread: true });

    pointerClick(checkOf(thread));
    expect(taskSubjects()).not.toContain(subjectOf(thread));
    expect(screen.getByText('Hotovo', { selector: '.m-toast span' })).toBeDefined();
    expect(useMobileUi.getState().opened).toBeNull();
    await expectFinished(queryClient, ['done']);
    expect(await taskStates(base)).toEqual(allDone(states));
    expect(await stored()).toMatchObject({ state: 'done', markedDone: true, unread: false });
    expect((await base.listThreads({ view: 'done' })).items.map(({ id }) => id)).toContain(
      thread.id,
    );
    await expectTaskRows(without(items, thread));

    tap(UNDO);
    await expectFinished(queryClient, ['done', 'undone', 'markUnread']);
    expect(await taskStates(base)).toEqual(states);
    expect(await stored()).toEqual(before);
    expect(updates.map(({ state }) => state)).toHaveLength(4);
    expect(types()).toEqual(['done', 'undone', 'markUnread']);
    await expectTaskRows(items);
    await waitFor(() => {
      expect(taskRow(thread).getAttribute('aria-label')).toMatch(/^Neprečítané, /);
    });
    expect(document.querySelector('.m-toast')).toBeNull();
  });

  it('rolls back when one task update fails', async () => {
    const { base, items, thread, types, updates, stored } = await renderTasks({
      onUpdate: (_update, index) =>
        index === 2 ? Promise.reject(new Error('Server neodpovedá')) : Promise.resolve(),
    });
    const states = await taskStates(base);
    const before = await stored();
    pointerClick(checkOf(thread));
    expect(await screen.findByText('Server neodpovedá')).toBeDefined();
    expect(screen.queryByRole('button', { name: UNDO })).toBeNull();
    expect(updates.slice(0, 2).map(({ state }) => state)).toEqual(['done', 'done']);
    expect(await taskStates(base)).toEqual(states);
    expect(Object.values(states)).not.toContain('done');
    expect(await stored()).toEqual(before);
    expect(types()).toEqual([]);
    await expectTaskRows(items);
    expect((await listTaskThreads(base)).map(({ id }) => id)).toEqual(items.map(({ id }) => id));
  });

  it('uses the same completion from a thread opened in Úlohy', async () => {
    const { base, queryClient, items, thread, types, stored } = await renderTasks();
    const states = await taskStates(base);
    pointerClick(taskRow(thread));
    await within(layer()).findByRole('button', { name: 'Hotovo' });
    await expectFinished(queryClient, ['markRead']);
    tap('Hotovo');
    expect(queryLayer()).toBeNull();
    expect(useMobileUi.getState()).toMatchObject({ tab: 'tasks', opened: null });
    expect(taskSubjects()).not.toContain(subjectOf(thread));
    await expectFinished(queryClient, ['markRead', 'done']);
    expect(await taskStates(base)).toEqual(allDone(states));
    tap(UNDO);
    await expectFinished(queryClient, ['markRead', 'done', 'undone']);
    expect(await taskStates(base)).toEqual(states);
    expect(await stored()).toMatchObject({ state: 'inbox', unread: false });
    expect(types()).toEqual(['markRead', 'done', 'undone']);
    await expectTaskRows(items);
  });

  it('uses plain done for the same thread opened in Pošta', async () => {
    const { base, queryClient, items, thread, updates, types, stored } = await renderTasks();
    const states = await taskStates(base);
    act(() => {
      useMobileUi.getState().selectTab('mail');
    });
    openThread(thread.id, 'mail');
    await within(layer()).findByRole('button', { name: 'Hotovo' });
    await expectFinished(queryClient, ['markRead']);
    tap('Hotovo');
    expect(queryLayer()).toBeNull();
    await expectFinished(queryClient, ['markRead', 'done']);
    expect(await stored()).toMatchObject({ state: 'done' });
    expect(await taskStates(base)).toEqual(states);
    expect(Object.values(states)).not.toContain('done');
    expect(updates).toEqual([]);
    expect(types()).toEqual(['markRead', 'done']);
    act(() => {
      useMobileUi.getState().selectTab('tasks');
    });
    await expectTaskRows(without(items, thread));
  });

  it('follows the selected account', async () => {
    const { base, items } = await renderTasks();
    const accountId = demoIds.account('efa');
    const account = (await base.listAccounts()).find(({ id }) => id === accountId);
    const own = (threads: readonly ThreadSummary[]) =>
      threads.filter((thread) => thread.accountId === accountId);
    expect(own(items).length).toBeGreaterThan(1);
    expect(own(items).length).toBeLessThan(items.length);
    expect(panel().querySelectorAll('li .acc-sq')).toHaveLength(items.length);
    tap('Účet: Všetky účty');
    tap(new RegExp(`^${account?.displayName ?? ''}`));
    await expectTaskRows(own(items));
    expect(panel().querySelectorAll('li .acc-sq')).toHaveLength(0);
    act(() => {
      useMobileUi.getState().selectTab('mail');
    });
    expect(
      screen.getByRole('button', { name: `Účet: ${account?.displayName ?? ''}` }),
    ).toBeDefined();
    act(() => {
      useMobileUi.getState().selectScope('all');
      useMobileUi.getState().selectTab('tasks');
    });
    await expectTaskRows(items);
  });
});
