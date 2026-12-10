import { testInfra } from '@relay/config/test-infra';
import { ThreadListQuerySchema } from '@relay/shared/api';
import type { MailAccount } from '@relay/shared/domain';
import { LOCAL_USER_ID } from '@relay/store-sqlite';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { ExpungeHarness } from '../../../mail-core/test/support/expunge-harness';
import { rawMail } from '../../../mail-core/test/support/raw-mail';
import { createLocalInvokeHandlers } from '../../src/handlers/local-handlers';
import { IpcInvokeRouter } from '../../src/ipc/invoke-router';
import { imapAccountBody } from '../support/imap-account-body';
import { type LocalCoreHarness, startLocalCore } from '../support/local-core-harness';

const { greenmail } = testInfra;

describe('local.threads.deleteForever against GreenMail and SQLite', () => {
  let harness: LocalCoreHarness;
  let mail: ExpungeHarness;
  let router: IpcInvokeRouter;
  let account: MailAccount;

  const appendToTrash = async (subject: string, flags: readonly string[] = []) => {
    const source = rawMail({ to: mail.user.email, subject, messageId: `<${subject}@relay.test>` });
    const appended = await mail.admin.append('Trash', Buffer.from(source), [...flags]);
    expect(appended).not.toBe(false);
    return appended === false ? 0 : (appended.uid ?? 0);
  };

  const trashRows = async () => {
    await mail.admin.mailboxOpen('Trash');
    const rows = await mail.admin.fetchAll('1:*', { uid: true, flags: true }, { uid: true });
    return rows.map((row) => ({ uid: row.uid, deleted: row.flags?.has('\\Deleted') ?? false }));
  };

  const trashThreads = async () => {
    await harness.core.sync.syncNow(account.id);
    const page = await harness.core.services.inbox.list(
      LOCAL_USER_ID,
      ThreadListQuerySchema.parse({ view: 'trash' }),
    );
    return page.items.filter((thread) => thread.accountId === account.id);
  };

  beforeEach(async () => {
    harness = startLocalCore();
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
    mail = await ExpungeHarness.create();
    await mail.admin.mailboxCreate('Trash');
    const { email, password } = mail.user;
    const mailbox = { email, password, ...greenmail, remove: () => Promise.resolve() };
    account = await core.services.accounts.create(LOCAL_USER_ID, imapAccountBody(mailbox));
  });

  afterEach(async () => {
    await harness.close();
    await mail.dispose();
  });

  it('expunges only the thread UID and keeps a bystander that was already marked deleted', async () => {
    const bystander = await appendToTrash('bystander', ['\\Deleted']);
    await appendToTrash('doomed');
    const threads = await trashThreads();
    const doomed = threads.find((thread) => thread.subject === 'doomed');
    expect(doomed).toBeDefined();

    const response = await router.dispatch({
      channel: 'local.threads.deleteForever',
      input: { threadId: doomed?.id ?? '' },
    });

    expect(response).toEqual({
      ok: true,
      data: { threadId: doomed?.id, deleted: 1, kept: 0, unknown: 0, thread: null },
    });
    expect(await trashRows()).toEqual([{ uid: bystander, deleted: true }]);
    expect((await trashThreads()).map((thread) => thread.subject)).not.toContain('doomed');
  });

  it('rejects a thread outside Trash and Spam with a validation error', async () => {
    await mail.deliver('<inbox@relay.test>');
    await harness.core.sync.syncNow(account.id);
    const page = await harness.core.services.inbox.list(
      LOCAL_USER_ID,
      ThreadListQuerySchema.parse({ view: 'inbox' }),
    );
    const [thread] = page.items.filter((item) => item.accountId === account.id);
    expect(thread).toBeDefined();

    const response = await router.dispatch({
      channel: 'local.threads.deleteForever',
      input: { threadId: thread?.id ?? '' },
    });

    expect(response).toMatchObject({ ok: false, error: { code: 'validation_failed' } });
    expect(await mail.inbox()).toHaveLength(1);
  });
});
