import { ServerSearchRequestSchema, ThreadListQuerySchema } from '@relay/shared/api';
import { LOCAL_USER_ID } from '@relay/store-sqlite';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { createGreenMailAccount, deliverMail, type GreenMailAccount } from '../support/greenmail';
import { type LocalCoreHarness, startLocalCore } from '../support/local-core-harness';

const imapAccountBody = (mailbox: GreenMailAccount) => ({
  provider: 'imap' as const,
  email: mailbox.email,
  displayName: 'Práca',
  settings: {
    imap: { host: mailbox.host, port: mailbox.imapPort, secure: false },
    smtp: { host: mailbox.host, port: mailbox.smtpPort, secure: false },
    username: mailbox.email,
  },
  password: mailbox.password,
});

describe('createLocalCore', () => {
  let harness: LocalCoreHarness;

  beforeEach(() => {
    harness = startLocalCore();
  });

  afterEach(async () => {
    await harness.close();
  });

  it('starts and closes with no accounts', async () => {
    const { core } = harness;

    await core.start();
    await core.sync.syncNow();
    await core.close();

    expect(await core.services.accounts.list(LOCAL_USER_ID)).toEqual([]);
  });

  describe('with a GreenMail mailbox', () => {
    let mailbox: GreenMailAccount;

    beforeEach(async () => {
      mailbox = await createGreenMailAccount();
    });

    afterEach(async () => {
      await mailbox.remove();
    });

    it('adds an IMAP account and syncs mail from GreenMail', async () => {
      const { core, events, ports } = harness;
      await core.start();
      const account = await core.services.accounts.create(LOCAL_USER_ID, imapAccountBody(mailbox));
      expect(ports.tcp.requests.map(({ host, port }) => ({ host, port }))).toContainEqual({
        host: mailbox.host,
        port: mailbox.smtpPort,
      });
      await deliverMail(mailbox, {
        from: 'Jana Nováková <jana@example.com>',
        subject: 'Faktúra za október',
        text: 'Dobrý deň, posielam faktúru.',
      });
      await deliverMail(mailbox, {
        from: 'Peter <peter@example.com>',
        subject: 'Obed v piatok?',
        text: 'Ideme na obed?',
      });

      await core.sync.syncNow(account.id);

      expect(ports.scheduler.yields).toBeGreaterThan(0);
      const page = await core.services.inbox.list(
        LOCAL_USER_ID,
        ThreadListQuerySchema.parse({ view: 'inbox' }),
      );
      expect(page.items.map((thread) => thread.subject).sort()).toEqual([
        'Faktúra za október',
        'Obed v piatok?',
      ]);
      expect(
        events.some(
          (event) => event.type === 'account.upserted' && event.data.account.id === account.id,
        ),
      ).toBe(true);
    });

    it('runs the server search deadline on the provided interval timer', async () => {
      const { core, ports } = harness;
      await core.services.accounts.create(LOCAL_USER_ID, imapAccountBody(mailbox));

      const response = await core.services.search.search(
        LOCAL_USER_ID,
        ServerSearchRequestSchema.parse({ requestId: 'search-1', q: 'faktúra' }),
      );

      expect(response.requestId).toBe('search-1');
      expect(ports.intervalTimer.intervals.length).toBeGreaterThan(0);
    });

    it('stores account secrets under the credentials namespace', async () => {
      const { core, secrets } = harness;

      await core.services.accounts.create(LOCAL_USER_ID, imapAccountBody(mailbox));

      const keys = secrets.keys();
      expect(keys).toHaveLength(1);
      expect(keys.filter((key) => key.startsWith('credentials'))).toHaveLength(1);
    });
  });
});
