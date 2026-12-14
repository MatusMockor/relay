import { ThreadListQuerySchema } from '@relay/shared/api';
import type { MailAccount } from '@relay/shared/domain';
import { LOCAL_USER_ID } from '@relay/store-sqlite';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { createLocalInvokeHandlers } from '../../src/handlers/local-handlers';
import { IpcInvokeRouter } from '../../src/ipc/invoke-router';
import { createGreenMailAccount, deliverMail, type GreenMailAccount } from '../support/greenmail';
import { imapAccountBody } from '../support/imap-account-body';
import { type LocalCoreHarness, startLocalCore } from '../support/local-core-harness';

describe('local.sync.folder', () => {
  let harness: LocalCoreHarness;
  let router: IpcInvokeRouter;
  let mailbox: GreenMailAccount;
  let account: MailAccount;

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
    mailbox = await createGreenMailAccount();
    account = await core.services.accounts.create(LOCAL_USER_ID, imapAccountBody(mailbox));
    await core.sync.syncNow(account.id);
  });

  afterEach(async () => {
    await harness.close();
    await mailbox.remove();
  });

  const inboxSubjects = async () =>
    (
      await harness.core.services.inbox.list(
        LOCAL_USER_ID,
        ThreadListQuerySchema.parse({ view: 'inbox' }),
      )
    ).items.map((thread) => thread.subject);

  it('fetches new inbox mail of the requested accounts', async () => {
    await deliverMail(mailbox, {
      from: 'Jana Nováková <jana@example.com>',
      subject: 'Nová faktúra',
      text: 'Posielam faktúru.',
    });

    const result = await router.dispatch({
      channel: 'local.sync.folder',
      input: { accountIds: [account.id], role: 'inbox' },
    });

    expect(result).toEqual({ ok: true, data: { ok: true } });
    expect(await inboxSubjects()).toEqual(['Nová faktúra']);
    await harness.core.sync.syncNow(account.id);
  });

  it('rejects a folder role that cannot be refreshed on its own', async () => {
    const result = await router.dispatch({
      channel: 'local.sync.folder',
      input: { role: 'custom' },
    });

    expect(result).toMatchObject({ ok: false, error: { code: 'validation_failed' } });
  });
});
