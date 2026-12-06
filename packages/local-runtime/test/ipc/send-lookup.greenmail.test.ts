import { randomBytes } from 'node:crypto';
import { ThreadListQuerySchema } from '@relay/shared/api';
import type { MailAccount, ServerEndpoint } from '@relay/shared/domain';
import { LOCAL_USER_ID } from '@relay/store-sqlite';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  type LostReplySmtpServer,
  startLostReplySmtpServer,
} from '../../../mail-core/test/support/lost-reply-smtp-server';
import { createLocalInvokeHandlers } from '../../src/handlers/local-handlers';
import { IpcInvokeRouter } from '../../src/ipc/invoke-router';
import { createGreenMailAccount, type GreenMailAccount } from '../support/greenmail';
import { imapAccountBody } from '../support/imap-account-body';
import { type LocalCoreHarness, startLocalCore } from '../support/local-core-harness';

const chosenId = (): string => `<b6-${randomBytes(8).toString('hex')}@relay.test>`;

describe('send with a chosen Message-ID and the Sent lookup', () => {
  let harness: LocalCoreHarness;
  let router: IpcInvokeRouter;
  let sender: GreenMailAccount;
  let recipient: GreenMailAccount;
  let account: MailAccount;
  let lostReply: LostReplySmtpServer | null = null;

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
    sender = await createGreenMailAccount();
    recipient = await createGreenMailAccount();
    account = await core.services.accounts.create(LOCAL_USER_ID, imapAccountBody(sender));
    await core.sync.syncNow(account.id);
  });

  afterEach(async () => {
    await lostReply?.close();
    lostReply = null;
    await harness.close();
    await sender.remove();
    await recipient.remove();
  });

  const send = (messageIdHeader: string, scheduledAt?: string) =>
    router.dispatch({
      channel: 'local.send',
      input: {
        source: 'inline',
        messageIdHeader,
        scheduledAt,
        draft: {
          accountId: account.id,
          to: [{ name: null, email: recipient.email }],
          cc: [],
          bcc: [],
          subject: 'Zápisnica',
          body: 'Posielam zápisnicu.',
          inReplyToThreadId: null,
          inReplyToMessageId: null,
          attachments: [],
        },
      },
    });

  const lookup = (messageIdHeader: string) =>
    router.dispatch({
      channel: 'local.send.lookup',
      input: { accountId: account.id, messageIdHeader },
    });

  const moveServer = async (change: { imap?: ServerEndpoint; smtp?: ServerEndpoint }) => {
    await harness.core.repositories.accounts.update(LOCAL_USER_ID, account.id, {
      settings: { ...account.settings, ...change },
    });
  };

  const recipientInbox = (): Promise<MailAccount> =>
    harness.core.services.accounts.create(LOCAL_USER_ID, imapAccountBody(recipient));

  const recipientMessageIds = async (inbox: MailAccount): Promise<(string | null)[]> => {
    const { services, sync } = harness.core;
    await sync.syncNow(inbox.id);
    const page = await services.inbox.list(
      LOCAL_USER_ID,
      ThreadListQuerySchema.parse({ view: 'inbox' }),
    );
    const threads = page.items.filter((thread) => thread.accountId === inbox.id);
    const details = await Promise.all(
      threads.map((thread) => services.threads.getDetail(LOCAL_USER_ID, thread.id)),
    );
    return details.flatMap((detail) => detail.messages.map((message) => message.messageIdHeader));
  };

  it('sends with the given Message-ID', async () => {
    const messageIdHeader = chosenId();

    expect(await send(messageIdHeader)).toMatchObject({
      ok: true,
      data: { status: 'sent', messageIdHeader },
    });
    const inbox = await recipientInbox();
    await vi.waitFor(async () => {
      expect(await recipientMessageIds(inbox)).toEqual([messageIdHeader]);
    });
  });

  it('refuses to schedule a send with a chosen Message-ID', async () => {
    const tomorrow = new Date(Date.now() + 86_400_000).toISOString();

    expect(await send(chosenId(), tomorrow)).toMatchObject({
      ok: false,
      error: { code: 'validation_failed' },
    });
    expect(await harness.core.services.compose.listScheduled(LOCAL_USER_ID)).toEqual([]);
  });

  it('finds the mail in Odoslané by Message-ID', async () => {
    const messageIdHeader = chosenId();
    expect(await send(messageIdHeader)).toMatchObject({ ok: true });

    expect(await lookup(messageIdHeader)).toEqual({ ok: true, data: { status: 'sent' } });
  });

  it('reports not_found for an unknown Message-ID', async () => {
    expect(await send(chosenId())).toMatchObject({ ok: true });

    expect(await lookup(chosenId())).toEqual({ ok: true, data: { status: 'not_found' } });
  });

  it('reports unknown when the server is unreachable', async () => {
    const messageIdHeader = chosenId();
    expect(await send(messageIdHeader)).toMatchObject({ ok: true });
    await moveServer({ imap: { host: '127.0.0.1', port: 1, secure: false } });

    expect(await lookup(messageIdHeader)).toEqual({ ok: true, data: { status: 'unknown' } });
  });

  it('answers an uncertain send with delivery uncertain', async () => {
    lostReply = await startLostReplySmtpServer();
    await moveServer({ smtp: { host: '127.0.0.1', port: lostReply.port, secure: false } });

    expect(await send(chosenId())).toMatchObject({
      ok: false,
      error: { code: 'provider_error', delivery: 'uncertain' },
    });
    expect(lostReply.accepted()).toBe(1);
  });
});
