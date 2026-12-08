import { createDemoMailClient, demoIds } from '@relay/client/demo';
import { describe, expect, it } from 'vitest';

const THREAD = demoIds.thread('os-chata');

describe('demo task updates', () => {
  it('updates the task only once the held write is released', async () => {
    const holds: string[] = [];
    const gate = { open: (): void => undefined };
    const held = new Promise<void>((resolve) => {
      gate.open = resolve;
    });
    const client = createDemoMailClient({
      taskWrites: {
        hold: () => {
          holds.push('hold');
          return held;
        },
      },
    });
    const [task] = (await client.listTasks({ threadId: THREAD })).items;
    expect(task?.state).toBe('open');
    if (task === undefined) {
      return;
    }

    const updated = client.updateTask(task.id, { state: 'done' });
    await Promise.resolve();
    const before = (await client.listTasks({ threadId: THREAD })).items[0]?.state;
    gate.open();

    expect(await updated).toMatchObject({ id: task.id, state: 'done' });
    expect(before).toBe('open');
    expect(holds).toEqual(['hold']);
    expect((await client.listTasks({ threadId: THREAD })).items[0]?.state).toBe('done');
  });
});
