import { MailClientError } from '@relay/client';
import { buildDemoState, createDemoMailClient } from '@relay/client/demo';
import { ThreadIdSchema } from '@relay/shared';
import { describe, expect, it } from 'vitest';

const NOW = new Date('2026-12-05T09:00:00.000Z');
const MISSING_THREAD = ThreadIdSchema.parse('thread-missing');

const demoWith = (subject: string | null = null) => {
  const state = buildDemoState(NOW);
  const [record] = [...state.threads.values()];
  expect(record).toBeDefined();
  if (record !== undefined && subject !== null) {
    record.summary = { ...record.summary, subject };
  }
  const client = createDemoMailClient({ state, now: () => NOW });
  return { client, threadId: record?.summary.id ?? MISSING_THREAD };
};

describe('demo manual tasks', () => {
  it('creates an open manual task titled by the subject', async () => {
    const { client, threadId } = demoWith('Ponuka na web');

    const task = await client.createTask({ threadId });

    expect(task).toMatchObject({
      threadId,
      title: 'Ponuka na web',
      state: 'open',
      source: 'manual',
      priority: 'none',
      jiraKey: null,
      aiWhat: null,
      createdAt: NOW.toISOString(),
    });
    const { items } = await client.listTasks({ threadId });
    expect(items.map((listed) => listed.id)).toContain(task.id);
    const tasks = await client.listThreads({ view: 'tasks' });
    expect(tasks.items.map((thread) => thread.id)).toContain(threadId);
  });

  it('uses the trimmed title and the priority', async () => {
    const { client, threadId } = demoWith('Ponuka na web');

    const task = await client.createTask({
      threadId,
      title: '  Zavolať klientovi  ',
      priority: 'high',
    });

    expect(task).toMatchObject({ title: 'Zavolať klientovi', priority: 'high' });
  });

  it('falls back to Úloha without a title and a subject', async () => {
    const { client, threadId } = demoWith('   ');

    const task = await client.createTask({ threadId, title: ' ' });

    expect(task.title).toBe('Úloha');
  });

  it('gives each task its own id', async () => {
    const { client, threadId } = demoWith();

    const first = await client.createTask({ threadId });
    const second = await client.createTask({ threadId });

    expect(first.id).not.toBe(second.id);
  });

  it('rejects a thread that does not exist with not_found', async () => {
    const { client } = demoWith();

    const created = client.createTask({ threadId: MISSING_THREAD });

    await expect(created).rejects.toBeInstanceOf(MailClientError);
    await expect(created).rejects.toMatchObject({ code: 'not_found' });
  });
});
