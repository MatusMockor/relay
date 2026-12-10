import { testInfra } from '@relay/config/test-infra';
import { ThreadListQuerySchema } from '@relay/shared/api';
import type { MailAccount, ThreadAction, ThreadSummary } from '@relay/shared/domain';
import { LOCAL_USER_ID } from '@relay/store-sqlite';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { ExpungeHarness } from '../../../mail-core/test/support/expunge-harness';
import { rawMail } from '../../../mail-core/test/support/raw-mail';
import { createLocalInvokeHandlers } from '../../src/handlers/local-handlers';
import { IpcInvokeRouter } from '../../src/ipc/invoke-router';
import { imapAccountBody } from '../support/imap-account-body';
import { type LocalCoreHarness, startLocalCore } from '../support/local-core-harness';

const { greenmail } = testInfra;
const FIRST_ID = '<ponuka@relay.test>';

describe('undo of a trash through local.threads.action against GreenMail and SQLite', () => {
  let harness: LocalCoreHarness;
  let mail: ExpungeHarness;
  let router: IpcInvokeRouter;
  let account: MailAccount;

  const append = async (subject: string, messageId: string, inReplyTo?: string) => {
    const source = rawMail({ to: mail.user.email, subject, messageId, inReplyTo });
    expect(await mail.admin.append('INBOX', Buffer.from(source))).not.toBe(false);
  };

  const subjectsIn = async (path: string): Promise<string[]> => {
    const status = await mail.admin.status(path, { messages: true });
    if (status.messages === 0) {
      return [];
    }
    await mail.admin.mailboxOpen(path);
    const rows = await mail.admin.fetchAll('1:*', { envelope: true });
    return rows.map((row) => row.envelope?.subject ?? '').sort();
  };

  const onlyThread = async (): Promise<ThreadSummary | undefined> => {
    await harness.core.sync.syncNow(account.id);
    const page = await harness.core.services.inbox.list(
      LOCAL_USER_ID,
      ThreadListQuerySchema.parse({ view: 'inbox' }),
    );
    return page.items.find((thread) => thread.accountId === account.id);
  };

  const act = (thread: ThreadSummary | undefined, action: ThreadAction) =>
    router.dispatch({ channel: 'local.threads.action', input: { threadId: thread?.id, action } });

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

  it('returns only the reply the trash moved and leaves the earlier trashed message in Trash', async () => {
    await append('Ponuka', FIRST_ID);
    expect(await act(await onlyThread(), { type: 'trash' })).toMatchObject({ ok: true });
    await append('Re: Ponuka', '<odpoved@relay.test>', FIRST_ID);
    const returned = await onlyThread();
    expect(returned).toBeDefined();
    expect(await act(returned, { type: 'trash' })).toMatchObject({ ok: true });
    expect(await subjectsIn('Trash')).toEqual(['Ponuka', 'Re: Ponuka']);

    const undone = await act(returned, { type: 'undoTrash' });

    expect(undone).toMatchObject({ ok: true, data: { state: 'inbox' } });
    expect(await subjectsIn('INBOX')).toEqual(['Re: Ponuka']);
    expect(await subjectsIn('Trash')).toEqual(['Ponuka']);
  });
});
