import { MailClientError } from '@relay/client';
import { buildDemoState, createDemoMailClient } from '@relay/client/demo';
import { ThreadIdSchema } from '@relay/shared';
import { describe, expect, it } from 'vitest';

const NOW = new Date('2026-12-05T09:00:00.000Z');
const MISSING_THREAD = ThreadIdSchema.parse('thread-missing');

const demoWith = (subject: string | null = null, hold?: () => Promise<void>) => {
  const state = buildDemoState(NOW);
  const [record] = [...state.threads.values()];
  expect(record).toBeDefined();
  if (record !== undefined && subject !== null) {
    record.summary = { ...record.summary, subject };
  }
  const client = createDemoMailClient({ state, now: () => NOW, taskWrites: { hold } });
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

  it('rejects a title longer than 500 characters like the engine', async () => {
    const { client, threadId } = demoWith();

    const created = client.createTask({ threadId, title: 'a'.repeat(501) });

    await expect(created).rejects.toBeInstanceOf(MailClientError);
    await expect(created).rejects.toMatchObject({ code: 'validation_failed' });
    expect((await client.listTasks({ threadId })).items).not.toContainEqual(
      expect.objectContaining({ source: 'manual' }),
    );
  });

  it('saves the task only once the held write is released', async () => {
    let release: () => void = () => undefined;
    const gate = new Promise<void>((resolve) => {
      release = resolve;
    });
    const { client, threadId } = demoWith('Ponuka na web', () => gate);

    const created = client.createTask({ threadId });
    await Promise.resolve();
    const before = (await client.listTasks({ threadId })).items;
    release();
    const task = await created;

    expect(before.map((listed) => listed.id)).not.toContain(task.id);
    expect((await client.listTasks({ threadId })).items.map((listed) => listed.id)).toContain(
      task.id,
    );
  });
});
