import { demoIds } from '@relay/client/demo';
import { applyRealtimeEvent } from '@relay/client/react';
import type { TaskId } from '@relay/shared';
import { act, screen, waitFor } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { hold } from './support/list-clients';
import { expectFinished } from './support/mutation-log';
import { pointerClick } from './support/swipe';
import {
  checkOf,
  expectTaskRows,
  groupTitles,
  listTaskThreads,
  renderTasks,
  taskStates,
  UNREAD_TASK,
  without,
} from './support/tasks';

type Rendered = Awaited<ReturnType<typeof renderTasks>>;
type TaskPatch = Parameters<Rendered['base']['updateTask']>[1];

const updateElsewhere = async (
  { base, queryClient }: Pick<Rendered, 'base' | 'queryClient'>,
  taskId: TaskId,
  patch: TaskPatch,
): Promise<void> => {
  const task = await base.updateTask(taskId, patch);
  act(() => {
    applyRealtimeEvent(queryClient, { type: 'task.upserted', at: task.updatedAt, data: { task } });
  });
};

describe('live updates in Úlohy', () => {
  it('updates rows, groups and counts when a task changes elsewhere', async () => {
    const rendered = await renderTasks();
    const { base, items } = rendered;
    expect(groupTitles().slice(0, 2)).toEqual(['Urgentné, 1 konverzácia', 'Vysoká, 2 konverzácie']);
    const high = items.find(({ activeTask }) => activeTask?.priority === 'high');
    const highTask = demoIds.task(high?.id ?? '');
    await updateElsewhere(rendered, highTask, { priority: 'urgent' });
    await waitFor(() => {
      expect(groupTitles().slice(0, 2)).toEqual([
        'Urgentné, 2 konverzácie',
        'Vysoká, 1 konverzácia',
      ]);
    });
    await expectTaskRows(await listTaskThreads(base));
    await updateElsewhere(rendered, highTask, { state: 'done' });
    await expectTaskRows(without(items, high));
    expect(groupTitles().slice(0, 2)).toEqual(['Urgentné, 1 konverzácia', 'Vysoká, 1 konverzácia']);
  });

  it('removes a thread as soon as it leaves the inbox elsewhere', async () => {
    const { base, items, queryClient } = await renderTasks();
    const [first, second, third] = items;
    await act(async () => {
      await base.applyThreadAction(first?.id ?? UNREAD_TASK, { type: 'done' });
    });
    await expectTaskRows(without(items, first));
    expect(groupTitles().join()).not.toContain('Urgentné');
    act(() => {
      applyRealtimeEvent(queryClient, {
        type: 'thread.removed',
        at: new Date().toISOString(),
        data: {
          threadId: second?.id ?? UNREAD_TASK,
          accountId: second?.accountId ?? demoIds.account('efa'),
        },
      });
    });
    await expectTaskRows(without(items, first, second));
    expect(groupTitles()[0]).toBe('Vysoká, 1 konverzácia');
    expect(third?.activeTask?.priority).toBe('high');
  });

  it('keeps a pending completion through live updates', async () => {
    const gate = hold();
    const rendered = await renderTasks({
      onUpdate: async (_update, index) => {
        if (index === 2) {
          await gate.released;
        }
      },
    });
    const { base, items, queryClient, thread, stored } = rendered;
    const other = items.find(({ activeTask }) => activeTask?.priority === 'urgent');
    pointerClick(checkOf(thread));
    await waitFor(async () => {
      expect(Object.values(await taskStates(base))).toContain('done');
    });
    await updateElsewhere(rendered, demoIds.task('second'), { priority: 'urgent' });
    await updateElsewhere(rendered, demoIds.task(other?.id ?? ''), { priority: 'low' });
    const current = await stored();
    act(() => {
      applyRealtimeEvent(queryClient, {
        type: 'thread.upserted',
        at: new Date().toISOString(),
        data: { thread: { ...current, snippet: 'Zmenené inde' } },
      });
    });
    const expected = without(await listTaskThreads(base), thread);
    expect(expected).toHaveLength(items.length - 1);
    await expectTaskRows(expected);
    expect(groupTitles()).toContain('Nízka, 2 konverzácie');
    expect(groupTitles().join()).not.toContain('Urgentné');
    act(gate.release);
    await expectFinished(queryClient, ['done']);
    await expectTaskRows(expected);
    expect(screen.getByText('Hotovo', { selector: '.m-toast span' })).toBeDefined();
    expect(await stored()).toMatchObject({ state: 'done' });
  });
});
