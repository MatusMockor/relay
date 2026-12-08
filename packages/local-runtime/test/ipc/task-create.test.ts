import { ThreadListQuerySchema } from '@relay/shared/api';
import { TaskSchema, type ThreadId } from '@relay/shared/domain';
import { LOCAL_USER_ID } from '@relay/store-sqlite';
import { afterEach, assert, beforeEach, describe, expect, it } from 'vitest';
import { createLocalInvokeHandlers } from '../../src/handlers/local-handlers';
import { IpcInvokeRouter } from '../../src/ipc/invoke-router';
import { createGreenMailAccount, deliverMail, type GreenMailAccount } from '../support/greenmail';
import { imapAccountBody } from '../support/imap-account-body';
import { type LocalCoreHarness, startLocalCore } from '../support/local-core-harness';

const SUBJECT = 'Ponuka na web';
const MISSING_THREAD = 'thread-0000000000000000000000';

describe('local.tasks.create', () => {
  let harness: LocalCoreHarness;
  let mailbox: GreenMailAccount;
  let router: IpcInvokeRouter;

  beforeEach(async () => {
    harness = startLocalCore();
    mailbox = await createGreenMailAccount();
    const { core } = harness;
    router = new IpcInvokeRouter(
      createLocalInvokeHandlers({
        userId: LOCAL_USER_ID,
        services: core.services,
        sync: core.sync,
        history: core.history,
        hub: core.hub,
      }),
    );
  });

  afterEach(async () => {
    await mailbox.remove();
    await harness.close();
  });

  const syncedThread = async (): Promise<ThreadId> => {
    await deliverMail(mailbox, { from: 'Jana <jana@example.com>', subject: SUBJECT, text: 'Ahoj' });
    const { services, sync } = harness.core;
    const account = await services.accounts.create(LOCAL_USER_ID, imapAccountBody(mailbox));
    await sync.syncNow(account.id);
    const page = await services.inbox.list(
      LOCAL_USER_ID,
      ThreadListQuerySchema.parse({ view: 'inbox' }),
    );
    const threadId = page.items[0]?.id;
    assert(threadId !== undefined, 'the synced thread is missing');
    return threadId;
  };

  it('creates a manual task over local.tasks.create', async () => {
    const threadId = await syncedThread();

    const created = await router.dispatch({ channel: 'local.tasks.create', input: { threadId } });

    expect(created).toMatchObject({
      ok: true,
      data: { threadId, source: 'manual', state: 'open', title: SUBJECT, priority: 'none' },
    });
    assert(created.ok, 'the task was not created');
    const { id } = TaskSchema.parse(created.data);
    const tasks = await router.dispatch({ channel: 'local.tasks.list', input: { threadId } });
    expect(tasks).toMatchObject({ ok: true, data: { items: [{ id }] } });
    const threads = await router.dispatch({
      channel: 'local.threads.list',
      input: { view: 'tasks' },
    });
    expect(threads).toMatchObject({ ok: true, data: { items: [{ id: threadId }] } });
  });

  it('uses the given title and priority', async () => {
    const threadId = await syncedThread();

    const created = await router.dispatch({
      channel: 'local.tasks.create',
      input: { threadId, title: '  Zavolať klientovi  ', priority: 'high' },
    });

    expect(created).toMatchObject({
      ok: true,
      data: { title: 'Zavolať klientovi', priority: 'high', source: 'manual' },
    });
  });

  it('answers not_found for a thread that does not exist', async () => {
    const created = await router.dispatch({
      channel: 'local.tasks.create',
      input: { threadId: MISSING_THREAD },
    });

    expect(created).toMatchObject({
      ok: false,
      error: { code: 'not_found', message: `Thread ${MISSING_THREAD} was not found` },
    });
  });

  it('answers validation_failed for malformed input', async () => {
    const emptyThread = await router.dispatch({
      channel: 'local.tasks.create',
      input: { threadId: '' },
    });
    const unknownPriority = await router.dispatch({
      channel: 'local.tasks.create',
      input: { threadId: MISSING_THREAD, priority: 'asap' },
    });

    const invalid = {
      code: 'validation_failed',
      message: 'Invalid input for "local.tasks.create"',
    };
    expect(emptyThread).toMatchObject({ ok: false, error: invalid });
    expect(unknownPriority).toMatchObject({ ok: false, error: invalid });
  });
});
