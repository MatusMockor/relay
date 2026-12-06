import type { MailClient } from '@relay/client';
import { createLocalMailClient } from '@relay/client/local';
import { testInfra } from '@relay/config/test-infra';
import type { GreenMailAccount } from '@relay/local-runtime/testing';
import type { ToCore } from '@relay/mobile-core';
import { createDevTrust } from '@relay/react-native-node/sockets';
import { routeCommonJsSocketsToShims, TEST_TRUST_PINS } from '@relay/react-native-node/testing';
import type { MailAccount } from '@relay/shared';
import { openDatabase } from '@relay/store-sqlite';
import { waitFor } from '@testing-library/react-native';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type { AppServices } from '../../src/app/app-services';
import type { JournalFolder } from '../../src/features/compose/journal-files';
import { RemovalLog } from '../../src/features/accounts/removal-log';
import { sessionClient } from '../../src/session/session-client';
import type { CoreTap } from './core-tap';
import { memoryPlatform } from './memory-platform';
import type { RefusingSecretStore } from './refusing-secret-store';
import { testServices } from './render-app';
import { runTappedInProcessCore } from './tapped-in-process-core';

const { greenmail } = testInfra;
const HISTORY_LATER = { historyCadence: { startDelayMs: 3_600_000 } };

export const SYNC_TIMEOUT = { timeout: 20_000, interval: 200 };

export type Cleanups = (() => Promise<void> | void)[];

export interface AppSession {
  readonly core: MailClient;
  readonly client: MailClient;
  readonly removals: RemovalLog;
  readonly services: AppServices;
  readonly tap: CoreTap;
  readonly stop: () => Promise<void>;
  readonly logs: readonly string[];
}

export interface CoreSetup {
  readonly pageLimit?: number;
  readonly folder?: JournalFolder;
}

export const accountBody = (mailbox: GreenMailAccount, displayName: string) => ({
  provider: 'imap' as const,
  email: mailbox.email,
  displayName,
  settings: {
    imap: { host: greenmail.host, port: greenmail.imapsPort, secure: true },
    smtp: { host: greenmail.host, port: greenmail.smtpsPort, secure: true },
    username: mailbox.email,
  },
  password: mailbox.password,
});

const withPageLimit =
  (limit: number | undefined) =>
  (message: ToCore): ToCore => {
    if (limit === undefined || message.type !== 'invoke') {
      return message;
    }
    const { channel, input } = message.envelope;
    if (channel !== 'local.threads.list' || typeof input !== 'object' || input === null) {
      return message;
    }
    return { ...message, envelope: { ...message.envelope, input: { ...input, limit } } };
  };

export const tempDatabaseFile = (cleanups: Cleanups): string => {
  const folder = mkdtempSync(join(tmpdir(), 'relay-accounts-'));
  cleanups.push(() => {
    rmSync(folder, { recursive: true, force: true });
  });
  return join(folder, 'relay.db');
};

export const startAppSession = async (
  cleanups: Cleanups,
  file: string,
  secrets: RefusingSecretStore,
  setup: CoreSetup = {},
): Promise<AppSession> => {
  cleanups.push(routeCommonJsSocketsToShims());
  const { connection, tap } = runTappedInProcessCore(
    memoryPlatform(createDevTrust(TEST_TRUST_PINS), [], secrets),
    () => openDatabase(file, { transactionScope: 'explicit' }),
    null,
    { toCore: withPageLimit(setup.pageLimit) },
    undefined,
    HISTORY_LATER,
  );
  let stopped = false;
  const shutdown = async (): Promise<void> => {
    if (stopped) {
      return;
    }
    stopped = true;
    await connection.shutdown();
  };
  cleanups.push(shutdown);
  await connection.ready;
  const core = createLocalMailClient(connection.bridge);
  const removals = new RemovalLog();
  const logs: string[] = [];
  const services = testServices(core, {
    removals,
    folder: setup.folder,
    log: (line) => logs.push(line),
  });
  const client = sessionClient(core, services.sends, removals);
  return { core, client, removals, services, tap, stop: shutdown, logs };
};

export const addSyncedAccount = async (
  core: MailClient,
  mailbox: GreenMailAccount,
  displayName: string,
  subjects: readonly string[],
): Promise<MailAccount> => {
  const account = await core.createAccount(accountBody(mailbox, displayName));
  await core.syncNow(account.id);
  await waitFor(async () => {
    const { items } = await core.listThreads({ view: 'inbox', accountId: account.id });
    expect(items.map(({ subject }) => subject).sort()).toEqual([...subjects].sort());
  }, SYNC_TIMEOUT);
  return account;
};
