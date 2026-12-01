import { demoIds } from '@relay/client/demo';
import { applyRealtimeEvent, queryKeys } from '@relay/client/react';
import type { ThreadSummary } from '@relay/shared';
import { act, fireEvent, screen, waitFor, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { useMobileUi } from '../src/state/mobile-ui-store';
import { toastText } from './support/composer';
import { hold } from './support/list-clients';
import { expectFinished } from './support/mutation-log';
import { pointerClick } from './support/swipe';
import {
  checkOf,
  EMPTY_TASKS,
  expectTaskRows,
  groupTitles,
  listTaskThreads,
  renderTasks,
  taskRow,
  without,
} from './support/tasks';
import { layer, queryLayer } from './support/thread-screen';

const pressEnter = (control: HTMLElement): void => {
  act(() => {
    control.focus();
  });
  fireEvent.keyDown(control, { key: 'Enter' });
  fireEvent.click(control, { detail: 0 });
};

const priorityOf = (thread: ThreadSummary | undefined) => thread?.activeTask?.priority;

describe('focus in the task list', () => {
  it('moves to the next row, also in another group', async () => {
    const { items } = await renderTasks();
    expect(priorityOf(items[0])).not.toBe(priorityOf(items[1]));
    pressEnter(checkOf(items[0]));
    expect(document.activeElement).toBe(taskRow(items[1]));
    expect(priorityOf(items[1])).toBe(priorityOf(items[2]));
    pressEnter(checkOf(items[1]));
    expect(document.activeElement).toBe(taskRow(items[2]));
    await expectTaskRows(items.slice(2));
    expect(document.activeElement).toBe(taskRow(items[2]));
  });

  it('moves to the previous group after the last row', async () => {
    const { items } = await renderTasks();
    const last = items.length - 1;
    expect(priorityOf(items[last])).not.toBe(priorityOf(items[last - 1]));
    pressEnter(checkOf(items[last]));
    expect(document.activeElement).toBe(taskRow(items[last - 1]));
  });

  it('moves to the status after the only row', async () => {
    const { items } = await renderTasks();
    const only = items.find(({ id }) => id === demoIds.thread('fl-dph'));
    act(() => {
      useMobileUi.getState().selectScope(demoIds.account('fl'));
    });
    await expectTaskRows([only as ThreadSummary]);
    pressEnter(checkOf(only));
    expect(document.activeElement).toBe(screen.getByText(EMPTY_TASKS));
  });

  it('works for VoiceOver, which clicks without a key', async () => {
    const { items } = await renderTasks();
    const check = checkOf(items[0]);
    fireEvent.pointerDown(screen.getByRole('heading', { name: 'Moje úlohy' }));
    act(() => {
      check.focus();
    });
    fireEvent.click(check, { detail: 0 });
    expect(document.activeElement).toBe(taskRow(items[1]));
  });

  it('does not move after a touch', async () => {
    const { queryClient, items } = await renderTasks();
    const check = checkOf(items[0]);
    act(() => {
      check.focus();
    });
    fireEvent.pointerDown(check);
    pointerClick(check);
    expect(document.activeElement).toBe(document.body);
    await expectFinished(queryClient, ['done']);
    await expectTaskRows(items.slice(1));
    expect(document.activeElement).toBe(document.body);
  });

  it('stays where it moved when the completion fails', async () => {
    const gate = hold();
    const { items } = await renderTasks({
      onUpdate: async () => {
        await gate.released;
        await Promise.reject(new Error('Server neodpovedá'));
      },
    });
    pressEnter(checkOf(items[0]));
    const next = taskRow(items[1]);
    expect(document.activeElement).toBe(next);
    act(gate.release);
    await expectTaskRows(items);
    expect(toastText()).toBe('Server neodpovedá');
    expect(document.activeElement).toBe(next);
    expect(taskRow(items[1])).toBe(next);
  });

  it('follows a row that a live update moves to another group', async () => {
    const { base, queryClient, items } = await renderTasks();
    const moved = items.at(-1);
    const row = taskRow(moved);
    fireEvent.keyDown(row, { key: 'Tab' });
    act(() => {
      row.focus();
    });
    const task = await base.updateTask(demoIds.task(moved?.id ?? ''), { priority: 'urgent' });
    act(() => {
      applyRealtimeEvent(queryClient, {
        type: 'task.upserted',
        at: task.updatedAt,
        data: { task },
      });
    });
    await waitFor(() => {
      expect(groupTitles()[0]).toBe('Urgentné, 2 konverzácie');
    });
    await expectTaskRows(await listTaskThreads(base));
    expect(row.isConnected).toBe(false);
    expect(document.activeElement).toBe(taskRow(moved));
  });

  it('returns to the opened row and moves on after Hotovo in the thread', async () => {
    const { queryClient, items } = await renderTasks();
    const second = items[1];
    expect(priorityOf(items[0])).not.toBe(priorityOf(second));
    pressEnter(taskRow(second));
    await within(layer()).findByRole('button', { name: 'Hotovo' });
    pressEnter(screen.getByRole('button', { name: 'Späť na Úlohy' }));
    expect(document.activeElement).toBe(taskRow(second));
    pressEnter(taskRow(second));
    pressEnter(await within(layer()).findByRole('button', { name: 'Hotovo' }));
    expect(queryLayer()).toBeNull();
    expect(document.activeElement).toBe(taskRow(items[2]));
    await waitFor(() => {
      expect(queryClient.isMutating()).toBe(0);
    });
    await expectTaskRows(without(items, second));
    expect(document.activeElement).toBe(taskRow(items[2]));
  });

  it('does not move when rows are refreshed', async () => {
    const { queryClient, items } = await renderTasks();
    const check = checkOf(items[2]);
    fireEvent.keyDown(check, { key: 'Tab' });
    act(() => {
      check.focus();
    });
    await act(() => queryClient.refetchQueries({ queryKey: queryKeys.threadLists() }));
    expect(document.activeElement).toBe(check);
  });
});
