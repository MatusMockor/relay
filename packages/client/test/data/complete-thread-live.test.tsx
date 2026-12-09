import { demoIds } from '@relay/client/demo';
import { applyRealtimeEvent } from '@relay/client/react';
import { activeTaskPriority, type TaskId } from '@relay/shared';
import { act, waitFor } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { hold } from '../support/action-gates';
import { listTaskThreads, taskStates } from '../support/task-completion-client';
import { expectFinished, toastTexts } from '../support/task-completion-toasts';
import { type CompletionWorld, renderCompletion, without } from '../support/task-completion-world';

type TaskPatch = Parameters<CompletionWorld['base']['updateTask']>[1];

const updateElsewhere = async (
  { base, queryClient }: CompletionWorld,
  taskId: TaskId,
  patch: TaskPatch,
): Promise<void> => {
  const task = await base.updateTask(taskId, patch);
  act(() => {
    applyRealtimeEvent(queryClient, { type: 'task.upserted', at: task.updatedAt, data: { task } });
  });
};

describe('live updates in Úlohy', () => {
  it('keeps a pending completion through live updates', async () => {
    const gate = hold();
    const world = await renderCompletion({
      onUpdate: async (_update, index) => {
        if (index === 2) {
          await gate.released;
        }
      },
    });
    const { base, items, queryClient, thread, toasts } = world;
    const other = items.find(({ activeTask }) => activeTask?.priority === 'urgent');
    expect(other).toBeDefined();
    world.check();
    await waitFor(async () => {
      expect(Object.values(await taskStates(base))).toContain('done');
    });
    await updateElsewhere(world, demoIds.task('second'), { priority: 'urgent' });
    await updateElsewhere(world, demoIds.task(other?.id ?? ''), { priority: 'low' });
    const current = await world.stored();
    act(() => {
      applyRealtimeEvent(queryClient, {
        type: 'thread.upserted',
        at: new Date().toISOString(),
        data: { thread: { ...current, snippet: 'Zmenené inde' } },
      });
    });
    const expected = without(await listTaskThreads(base), thread);
    expect(expected).toHaveLength(items.length - 1);
    await world.expectShown(expected);
    const priorities = (world.hook.result.current.shown ?? []).map(activeTaskPriority);
    expect(priorities.filter((priority) => priority === 'low')).toHaveLength(2);
    expect(priorities).not.toContain('urgent');
    act(gate.release);
    await expectFinished(queryClient, ['done']);
    await world.expectShown(expected);
    expect(toastTexts(toasts)).toContain('Hotovo');
    expect(await world.stored()).toMatchObject({ state: 'done' });
  });
});
