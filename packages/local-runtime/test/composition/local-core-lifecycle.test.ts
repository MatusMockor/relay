import { ThreadListQuerySchema } from '@relay/shared/api';
import { LOCAL_USER_ID } from '@relay/store-sqlite';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createGreenMailAccount, deliverMail, type GreenMailAccount } from '../support/greenmail';
import { imapAccountBody } from '../support/imap-account-body';
import { type LocalCoreHarness, startLocalCore } from '../support/local-core-harness';

const TEN_MINUTES_MS = 10 * 60 * 1_000;

describe('LocalCore lifecycle', () => {
  let harness: LocalCoreHarness;

  beforeEach(() => {
    harness = startLocalCore();
  });

  afterEach(async () => {
    await harness.close();
  });

  describe('with a GreenMail mailbox', () => {
    let mailbox: GreenMailAccount;

    beforeEach(async () => {
      mailbox = await createGreenMailAccount();
    });

    afterEach(async () => {
      await mailbox.remove();
    });

    it('does not start background work on its own', async () => {
      const { core, time } = harness;
      await core.services.accounts.create(LOCAL_USER_ID, imapAccountBody(mailbox));
      await deliverMail(mailbox, {
        from: 'Jana Nováková <jana@example.com>',
        subject: 'Porada v pondelok',
        text: 'Stretneme sa o deviatej.',
      });
      const inboxSubjects = async () =>
        (
          await core.services.inbox.list(
            LOCAL_USER_ID,
            ThreadListQuerySchema.parse({ view: 'inbox' }),
          )
        ).items.map((thread) => thread.subject);

      await core.start();
      await time.advance(TEN_MINUTES_MS);
      await core.background.scheduler.idle();

      expect(await inboxSubjects()).toEqual([]);

      await core.background.start();
      await time.advance(0);

      await vi.waitFor(async () => {
        expect(await inboxSubjects()).toEqual(['Porada v pondelok']);
      });
    });
  });

  it('close leaves the store open for the caller', async () => {
    const { core, store } = harness;
    await core.start();
    await core.background.start();

    await core.close();

    await expect(store.repositories.accounts.listByUser(LOCAL_USER_ID)).resolves.toEqual([]);

    store.close();

    await expect(
      Promise.resolve().then(() => store.repositories.accounts.listByUser(LOCAL_USER_ID)),
    ).rejects.toThrow();
  });
});
