import type { MailClient } from '@relay/client';
import { createLocalMailClient } from '@relay/client/local';
import { testInfra } from '@relay/config/test-infra';
import { deliverMail, type GreenMailAccount } from '@relay/local-runtime/testing';
import type { CoreHostInput } from '@relay/mobile-core';
import { createDevTrust, type DevTrustPin } from '@relay/react-native-node/sockets';
import { routeCommonJsSocketsToShims, TEST_TRUST_PINS } from '@relay/react-native-node/testing';
import type { MailAccount } from '@relay/shared';
import { openDatabase } from '@relay/store-sqlite';
import { waitFor } from '@testing-library/react-native';
import type { AppServices } from '../../src/app/app-services';
import type { BackgroundTime } from '../../src/platform/background-time';
import { sessionClient } from '../../src/session/session-client';
import type { CoreTap } from './core-tap';
import { createGreenMailMailbox } from './greenmail-mailbox';
import { memoryPlatform } from './memory-platform';
import { tempJournalFolder, type NodeJournalFolder } from './node-journal-folder';
import { testServices } from './render-app';
import { runTappedInProcessCore } from './tapped-in-process-core';

const { greenmail } = testInfra;

export const SYNC_TIMEOUT = { timeout: 20_000, interval: 200 };

export type Cleanups = (() => Promise<void> | void)[];

export interface SendWorld {
  readonly core: MailClient;
  readonly tap: CoreTap;
  readonly client: MailClient;
  readonly account: MailAccount;
  readonly sender: GreenMailAccount;
  readonly recipient: GreenMailAccount;
  readonly services: AppServices;
  readonly folder: NodeJournalFolder;
  readonly logs: string[];
}

const memoryDatabase: CoreHostInput['openDatabase'] = () =>
  openDatabase(':memory:', { transactionScope: 'explicit' });

export const accountBody = (mailbox: GreenMailAccount, smtpPort = greenmail.smtpsPort) => ({
  provider: 'imap' as const,
  email: mailbox.email,
  displayName: 'Odosielateľ',
  settings: {
    imap: { host: greenmail.host, port: greenmail.imapsPort, secure: true },
    smtp: { host: greenmail.host, port: smtpPort, secure: true },
    username: mailbox.email,
  },
  password: mailbox.password,
});

const mailboxes = async (cleanups: Cleanups) => {
  const sender = await createGreenMailMailbox();
  cleanups.push(() => sender.remove());
  const recipient = await createGreenMailMailbox();
  cleanups.push(() => recipient.remove());
  return { sender, recipient };
};

export interface AppProcess {
  readonly client: MailClient;
  readonly services: AppServices;
}

export interface ProcessSetup {
  readonly now?: () => Date;
  readonly lookupTimeoutMs?: number;
  readonly sendWatchdogMs?: number;
  readonly survivorReadMs?: number;
  readonly time?: BackgroundTime;
}

export const newAppProcess = (
  core: MailClient,
  folder: NodeJournalFolder,
  logs: string[],
  setup: ProcessSetup = {},
): AppProcess => {
  const services = testServices(core, { ...setup, folder, log: (line) => logs.push(line) });
  return { client: sessionClient(core, services.sends, services.removals), services };
};

const startCore = async (cleanups: Cleanups, pins: readonly DevTrustPin[]) => {
  cleanups.push(routeCommonJsSocketsToShims());
  const platform = memoryPlatform(createDevTrust([...TEST_TRUST_PINS, ...pins]));
  const { connection, tap } = runTappedInProcessCore(platform, memoryDatabase);
  cleanups.push(() => connection.shutdown());
  await connection.ready;
  return { core: createLocalMailClient(connection.bridge), tap };
};

export const startSendWorld = async (
  cleanups: Cleanups,
  incoming: readonly string[] = [],
  pins: readonly DevTrustPin[] = [],
): Promise<SendWorld> => {
  const { sender, recipient } = await mailboxes(cleanups);
  for (const subject of incoming) {
    await deliverMail(sender, { from: recipient.email, subject, text: 'Posielam otazku.' });
  }
  const { core, tap } = await startCore(cleanups, pins);
  const account = await core.createAccount(accountBody(sender));
  await core.syncNow(account.id);
  await waitFor(async () => {
    const { items } = await core.listThreads({ view: 'inbox' });
    expect(items).toHaveLength(incoming.length);
  }, SYNC_TIMEOUT);
  const temp = tempJournalFolder();
  cleanups.push(temp.cleanup);
  const logs: string[] = [];
  const { client, services } = newAppProcess(core, temp.folder, logs);
  return { core, tap, client, account, sender, recipient, services, folder: temp.folder, logs };
};
