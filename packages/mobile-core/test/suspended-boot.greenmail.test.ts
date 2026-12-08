import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createLocalMailClient } from '@relay/client/local';
import { testInfra } from '@relay/config/test-infra';
import type { Clock } from '@relay/engine';
import { createLocalCore, type LocalCore } from '@relay/local-runtime';
import {
  createGreenMailAccount,
  deliverMail,
  type GreenMailAccount,
} from '@relay/local-runtime/testing';
import { routeNodeSocketsToShims } from '@relay/react-native-node/testing';
import type { AccountId } from '@relay/shared/domain';
import { openDatabase } from '@relay/store-sqlite';
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import type { CoreHostInput } from '../src/core/start-core-host';
import { type CoreHostHarness, startCoreHostHarness } from './support/core-host-harness';
import { secureAccountBody } from './support/greenmail-account';
import { createTestPlatform, type TestPlatform } from './support/platform-services';

const { greenmail } = testInfra;

const SCHEDULED_SUBJECT = 'Naplánovaná správa';
const SCHEDULED_IN_MS = 60_000;
const SYNC_WAIT = { timeout: 20_000, interval: 200 };
const QUIET_MS = 800;
const GREENMAIL_TEST = { timeout: 60_000 };

const clockShiftedBy = (shiftMs: number): Clock => ({
  now: () => new Date(Date.now() + shiftMs),
});

const quietPeriod = (): Promise<void> =>
  new Promise((resolve) => {
    setTimeout(resolve, QUIET_MS);
  });

interface SeededMailbox {
  readonly mailbox: GreenMailAccount;
  readonly accountId: AccountId;
  readonly platform: TestPlatform;
  readonly openFile: CoreHostInput['openDatabase'];
}

interface SuspendedCore {
  readonly harness: CoreHostHarness;
  readonly core: () => LocalCore | undefined;
}

describe('core host booted suspended for the background', () => {
  const cleanups: (() => Promise<void> | void)[] = [];
  let restoreSockets: () => void = () => undefined;

  beforeAll(() => {
    restoreSockets = routeNodeSocketsToShims();
  });

  afterAll(() => {
    restoreSockets();
  });

  afterEach(async () => {
    for (const cleanup of cleanups.splice(0).reverse()) {
      await cleanup();
    }
  });

  const seedMailboxWithDueSend = async (): Promise<SeededMailbox> => {
    const mailbox = await createGreenMailAccount();
    cleanups.push(() => mailbox.remove());
    const directory = await mkdtemp(join(tmpdir(), 'relay-suspended-boot-'));
    cleanups.push(() => rm(directory, { recursive: true, force: true }));
    const openFile: CoreHostInput['openDatabase'] = () =>
      openDatabase(join(directory, 'relay.sqlite'), { transactionScope: 'explicit' });
    const platform = createTestPlatform();
    const first = startCoreHostHarness({ platform, openDatabase: openFile });
    const client = createLocalMailClient(first.connection.bridge);
    const account = await client.createAccount(secureAccountBody(mailbox));
    await client.send({
      source: 'inline',
      draft: {
        accountId: account.id,
        to: [{ name: null, email: mailbox.email }],
        cc: [],
        bcc: [],
        subject: SCHEDULED_SUBJECT,
        body: 'Odoslať neskôr',
        inReplyToThreadId: null,
        inReplyToMessageId: null,
        attachments: [],
      },
      scheduledAt: new Date(Date.now() + SCHEDULED_IN_MS).toISOString(),
    });
    await first.close();
    return { mailbox, accountId: account.id, platform, openFile };
  };

  const bootSuspended = async (seeded: SeededMailbox): Promise<SuspendedCore> => {
    const captured: { core?: LocalCore } = {};
    const harness = startCoreHostHarness({
      platform: seeded.platform,
      openDatabase: seeded.openFile,
      clock: clockShiftedBy(2 * SCHEDULED_IN_MS),
      initialPower: 'suspend',
      createCore: (input) => {
        captured.core = createLocalCore(input);
        return captured.core;
      },
    });
    cleanups.push(() => harness.close());
    await harness.connection.ready;
    return { harness, core: () => captured.core };
  };

  const inboxSubjects = async (harness: CoreHostHarness): Promise<string[]> => {
    const { items } = await createLocalMailClient(harness.connection.bridge).listThreads({
      view: 'inbox',
    });
    return items.map((thread) => thread.subject).sort();
  };

  it('boots suspended without background work', GREENMAIL_TEST, async () => {
    const seeded = await seedMailboxWithDueSend();

    const { harness, core } = await bootSuspended(seeded);
    await createLocalMailClient(harness.connection.bridge).listAccounts();
    await quietPeriod();

    expect(core()?.background.lifecycle.isRunning).toBe(false);
    expect(harness.socketFactory.connects).toEqual([]);
    expect(harness.logs).toContainEqual(
      expect.stringContaining('Background work waits for the app to resume'),
    );
  });

  it('syncs on request while suspended', GREENMAIL_TEST, async () => {
    const seeded = await seedMailboxWithDueSend();
    const { harness, core } = await bootSuspended(seeded);
    await deliverMail(seeded.mailbox, {
      from: seeded.mailbox.email,
      subject: 'Nová pošta',
      text: 'Ahoj',
    });

    await createLocalMailClient(harness.connection.bridge).syncNow(seeded.accountId);

    await vi.waitFor(async () => {
      expect(await inboxSubjects(harness)).toEqual(['Nová pošta']);
    }, SYNC_WAIT);
    expect(core()?.background.lifecycle.isRunning).toBe(false);
    expect(harness.socketFactory.connects.map(({ port }) => port)).not.toContain(
      greenmail.smtpsPort,
    );
  });

  it('starts background work on the first resume', GREENMAIL_TEST, async () => {
    const seeded = await seedMailboxWithDueSend();
    const { harness, core } = await bootSuspended(seeded);

    harness.connection.postPower('resume');

    await vi.waitFor(() => {
      expect(core()?.background.lifecycle.isRunning).toBe(true);
    });
    await vi.waitFor(async () => {
      await createLocalMailClient(harness.connection.bridge).syncNow(seeded.accountId);
      expect(await inboxSubjects(harness)).toEqual([SCHEDULED_SUBJECT]);
    }, SYNC_WAIT);
  });
});
