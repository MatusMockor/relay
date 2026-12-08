import { createDemoMailClient, demoIds } from '@relay/client/demo';
import { describe, expect, it } from 'vitest';

const TASK_THREAD = demoIds.thread('os-chata');

const archivedTaskThread = async (tasksInEveryState: boolean) => {
  const client = createDemoMailClient({ threadList: { tasksInEveryState } });
  await client.applyThreadAction(TASK_THREAD, { type: 'archive' });
  const { items } = await client.listThreads({ view: 'tasks' });
  return items.find(({ id }) => id === TASK_THREAD) ?? null;
};

describe('demo tasks view states', () => {
  it('lists task threads only in Doručená pošta by default', async () => {
    expect(await archivedTaskThread(false)).toBeNull();
  });

  it('lists task threads in every state that is not held, like the engine', async () => {
    const thread = await archivedTaskThread(true);

    expect(thread).toMatchObject({ id: TASK_THREAD, state: 'done' });
    expect(thread?.activeTask).not.toBeNull();
  });
});
