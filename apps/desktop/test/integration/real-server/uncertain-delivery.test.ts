// @vitest-environment jsdom
import '../support/node-abort-globals';
import { describeSendFailure, type MailClient } from '@relay/client';
import {
  type LostReplySmtpOptions,
  type LostReplySmtpServer,
  startLostReplySmtpServer,
} from '@relay/mail-core/testing';
import type { AccountId } from '@relay/shared';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import type { GreenMailAccount } from '../../main/support/greenmail';
import { createMailbox, imapAccount } from './support/mail-fixtures';
import { type RelayServer, SERVER_HOOK_TIMEOUT_MS, startRelayServer } from './support/relay-server';
import { startSyncedDesktop, type SyncedDesktop, uniqueEmail } from './support/synced-desktop';

const UNCERTAIN = 'Nie je isté, či sa mail odoslal. Kým ho pošleš znova, skontroluj Odoslané.';

describe('failed sends in server mode', { timeout: 60_000 }, () => {
  let server: RelayServer | null = null;
  let desktop: SyncedDesktop | null = null;
  let owner: GreenMailAccount | null = null;
  let smtp: LostReplySmtpServer | null = null;

  beforeAll(async () => {
    server = await startRelayServer();
  }, SERVER_HOOK_TIMEOUT_MS);

  beforeEach(async () => {
    desktop = await startSyncedDesktop(server?.url ?? '');
    owner = await createMailbox();
    await desktop.register(uniqueEmail('uncertain'));
  });

  afterEach(async () => {
    await desktop?.close();
    await owner?.remove();
    await smtp?.close();
  });

  afterAll(async () => {
    await server?.close();
  }, SERVER_HOOK_TIMEOUT_MS);

  const failureThrough = async (options: LostReplySmtpOptions): Promise<string> => {
    expect(desktop).not.toBeNull();
    expect(owner).not.toBeNull();
    smtp = await startLostReplySmtpServer(options);
    const client = (desktop as SyncedDesktop).openClient();
    const { settings, ...account } = imapAccount(owner as GreenMailAccount);
    const { id } = await client.createAccount({
      ...account,
      settings: { ...settings, smtp: { ...settings.smtp, port: smtp.port } },
    });
    const failure = await sendZmluva(client, id).then(
      () => null,
      (error: unknown) => error,
    );
    expect(failure).not.toBeNull();
    return describeSendFailure(failure).message;
  };

  const sendZmluva = (client: MailClient, accountId: AccountId) =>
    client.send({
      source: 'inline',
      draft: {
        accountId,
        to: [{ name: null, email: 'partner@relay.test' }],
        cc: [],
        bcc: [],
        subject: 'Zmluva',
        body: 'Posielam zmluvu.',
        inReplyToThreadId: null,
        inReplyToMessageId: null,
        attachments: [],
      },
    });

  it('does not claim that a mail with a lost confirmation was not sent', async () => {
    expect(await failureThrough({})).toBe(UNCERTAIN);
    expect(smtp?.accepted()).toBe(1);
  });

  it('says that a refused mail was not sent', async () => {
    expect(await failureThrough({ reject: 554 })).toBe('Mail sa neodoslal, server ho odmietol.');
  });
});
