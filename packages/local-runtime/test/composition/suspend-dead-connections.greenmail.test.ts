import { ThreadListQuerySchema } from '@relay/shared/api';
import type { MailAccount } from '@relay/shared/domain';
import { LOCAL_USER_ID } from '@relay/store-sqlite';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  type FreezingProxy,
  startFreezingProxy,
} from '../../../mail-core/test/support/freezing-proxy';
import { createGreenMailAccount, deliverMail, type GreenMailAccount } from '../support/greenmail';
import { imapAccountBody } from '../support/imap-account-body';
import { type LocalCoreHarness, startLocalCore } from '../support/local-core-harness';

const QUICK_MS = 4_000;

const connectionsGrow = async (proxy: FreezingProxy, from: number): Promise<void> => {
  for (let tries = 0; tries < 200 && proxy.connections() <= from; tries += 1) {
    await new Promise((resolve) => setTimeout(resolve, 5));
  }
  expect(proxy.connections()).toBeGreaterThan(from);
};

describe('suspend while mail connections are dead', () => {
  let harness: LocalCoreHarness;
  let mailbox: GreenMailAccount;
  let proxy: FreezingProxy;
  let account: MailAccount;

  beforeEach(async () => {
    harness = startLocalCore();
    mailbox = await createGreenMailAccount();
    proxy = await startFreezingProxy(mailbox.host, mailbox.imapPort);
    const body = imapAccountBody(mailbox);
    account = await harness.core.services.accounts.create(LOCAL_USER_ID, {
      ...body,
      settings: {
        ...body.settings,
        imap: { host: proxy.host, port: proxy.port, secure: false },
      },
    });
    await harness.core.sync.syncNow(account.id);
  });

  afterEach(async () => {
    proxy.thaw();
    await harness.close();
    await proxy.close();
    await mailbox.remove();
  });

  const inboxSubjects = async () =>
    (
      await harness.core.services.inbox.list(
        LOCAL_USER_ID,
        ThreadListQuerySchema.parse({ view: 'inbox' }),
      )
    ).items.map((thread) => thread.subject);

  const startBackground = async () => {
    const { core, time } = harness;
    await core.background.start();
    await time.advance(0);
    await core.background.scheduler.idle();
    await vi.waitFor(() => {
      expect(core.background.idle.watching()).toEqual([account.id]);
    });
  };

  it(
    'suspends at once while a refresh logs in on a dead connection with a sync queued behind it',
    async () => {
      const { core, power, time } = harness;
      await startBackground();
      proxy.freeze();
      const opened = proxy.connections();
      const refresh = core.sync.refreshFolder({ role: 'inbox' }).then(
        () => 'refreshed',
        () => 'interrupted',
      );
      await connectionsGrow(proxy, opened);
      const scheduled = core.background.scheduler.syncNow(account.id);

      const suspendStarted = Date.now();
      power.emitSuspend();
      await core.background.lifecycle.pause();
      expect(Date.now() - suspendStarted).toBeLessThan(1_000);

      await expect(refresh).resolves.toBe('interrupted');
      await scheduled;
      expect(core.background.lifecycle.isRunning).toBe(false);
      expect(proxy.connections()).toBe(opened + 1);

      proxy.thaw();
      await deliverMail(mailbox, {
        from: 'Jana <jana@example.com>',
        subject: 'Po návrate',
        text: 'Ahoj',
      });
      power.emitResume();
      await core.background.lifecycle.resume();
      await time.advance(0);
      await core.background.scheduler.idle();

      expect(await inboxSubjects()).toEqual(['Po návrate']);
    },
    QUICK_MS,
  );

  it(
    'interrupts on resume a sync that hung on a dead connection while suspended',
    async () => {
      const { core, power } = harness;
      await startBackground();
      power.emitSuspend();
      await core.background.lifecycle.pause();
      proxy.freeze();
      const opened = proxy.connections();
      const stale = core.sync.syncNow(account.id).then(
        () => 'synced',
        () => 'interrupted',
      );
      await connectionsGrow(proxy, opened);

      proxy.thaw();
      power.emitResume();
      await core.background.lifecycle.resume();

      await expect(stale).resolves.toBe('interrupted');
      expect(
        await core.services.accounts.list(LOCAL_USER_ID).then((accounts) => accounts[0]?.status),
      ).not.toBe('error');
    },
    QUICK_MS,
  );

  it(
    'resumes and suspends again at once while IMAP IDLE logs in on a dead connection',
    async () => {
      const { core, power } = harness;
      await startBackground();
      power.emitSuspend();
      await core.background.lifecycle.pause();
      const opened = proxy.connections();
      proxy.freezeFrom(opened + 2);

      const started = Date.now();
      power.emitResume();
      await core.background.lifecycle.resume();
      await connectionsGrow(proxy, opened + 1);
      power.emitSuspend();
      await core.background.lifecycle.pause();

      expect(Date.now() - started).toBeLessThan(1_000);
      expect(proxy.connections()).toBe(opened + 2);
      expect(core.background.lifecycle.isRunning).toBe(false);
    },
    QUICK_MS,
  );
});
