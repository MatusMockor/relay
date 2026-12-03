import { DEFAULT_TASK_PRIORITY, type ThreadId, type ThreadSummary } from '@relay/shared/domain';
import { describe, expect, it } from 'vitest';
import { deliverMail, present, seedAccount } from '../support/fixtures';
import { createTestEngine, TEST_NOW, USER_ID, type TestEngine } from '../support/test-engine';

const seedThread = async (engine: TestEngine, subject: string): Promise<ThreadSummary> => {
  const { account, server } = await seedAccount(engine);
  deliverMail(server, 'INBOX', { id: 'm1', subject });
  await engine.services.sync.syncAccount(USER_ID, account.id);
  return present((await engine.services.inbox.list(USER_ID, { view: 'inbox', limit: 5 })).items[0]);
};

describe('TaskService.createManual', () => {
  it('creates an open manual task titled by the thread subject', async () => {
    const engine = createTestEngine();
    const thread = await seedThread(engine, 'Ponuka na web');

    const task = await engine.services.tasks.createManual(USER_ID, { threadId: thread.id });

    expect(task).toMatchObject({
      userId: USER_ID,
      source: 'manual',
      state: 'open',
      jiraKey: null,
      aiWhat: null,
      threadId: thread.id,
      priority: DEFAULT_TASK_PRIORITY,
      title: 'Ponuka na web',
      createdAt: TEST_NOW,
      updatedAt: TEST_NOW,
    });
    const events = engine.events.ofType('task.upserted');
    expect(events).toHaveLength(1);
    expect(events[0]?.data).toEqual({ task });
    const listed = await engine.services.tasks.list(USER_ID, { threadId: thread.id, limit: 5 });
    expect(listed.items.map((item) => item.id)).toEqual([task.id]);
  });

  it('uses the given title and priority', async () => {
    const engine = createTestEngine();
    const thread = await seedThread(engine, 'Ponuka na web');

    const task = await engine.services.tasks.createManual(USER_ID, {
      threadId: thread.id,
      title: '  Zavolať klientovi  ',
      priority: 'high',
    });

    expect(task).toMatchObject({ title: 'Zavolať klientovi', priority: 'high' });
  });

  it('falls back to Úloha when the subject and title are empty', async () => {
    const engine = createTestEngine();
    const thread = await seedThread(engine, '');

    const task = await engine.services.tasks.createManual(USER_ID, {
      threadId: thread.id,
      title: '   ',
    });

    expect(task.title).toBe('Úloha');
  });

  it('truncates a subject longer than 500 characters to 500', async () => {
    const engine = createTestEngine();
    const thread = await seedThread(engine, 'a'.repeat(620));

    const task = await engine.services.tasks.createManual(USER_ID, { threadId: thread.id });

    expect(task.title).toBe('a'.repeat(500));
  });

  it('does not split a surrogate pair when truncating', async () => {
    const engine = createTestEngine();
    const thread = await seedThread(engine, `${'a'.repeat(499)}😀tail`);

    const task = await engine.services.tasks.createManual(USER_ID, { threadId: thread.id });

    expect(task.title).toBe('a'.repeat(499));
  });

  it('rejects an unknown thread with NotFoundError', async () => {
    const engine = createTestEngine();

    await expect(
      engine.services.tasks.createManual(USER_ID, { threadId: 'thread_x' as ThreadId }),
    ).rejects.toMatchObject({ code: 'not_found' });
    expect(engine.events.ofType('task.upserted')).toHaveLength(0);
  });

  it('rejects an invalid input with ValidationError', async () => {
    const engine = createTestEngine();
    const thread = await seedThread(engine, 'Ponuka na web');

    await expect(
      engine.services.tasks.createManual(USER_ID, { threadId: thread.id, title: 'x'.repeat(501) }),
    ).rejects.toMatchObject({ code: 'validation_failed' });
  });
});
