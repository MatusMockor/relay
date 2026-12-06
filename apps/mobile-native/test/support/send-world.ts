import type { MailClient } from '@relay/client';
import { createLocalMailClient } from '@relay/client/local';
import { testInfra } from '@relay/config/test-infra';
import { deliverMail, type GreenMailAccount } from '@relay/local-runtime/testing';
import type { CoreHostInput } from '@relay/mobile-core';
import { createDevTrust } from '@relay/react-native-node/sockets';
import { routeCommonJsSocketsToShims, TEST_TRUST_PINS } from '@relay/react-native-node/testing';
import type { MailAccount } from '@relay/shared';
import { openDatabase } from '@relay/store-sqlite';
import { waitFor } from '@testing-library/react-native';
import type { AppServices } from '../../src/app/app-services';
import { runInProcessCore } from '../../src/core/run-in-process-core';
import { createGreenMailMailbox } from './greenmail-mailbox';
import { memoryPlatform } from './memory-platform';
import { tempJournalFolder, type NodeJournalFolder } from './node-journal-folder';
import { testServices } from './render-app';

const { greenmail } = testInfra;

export const SYNC_TIMEOUT = { timeout: 20_000, interval: 200 };

export type Cleanups = (() => Promise<void> | void)[];

export interface SendWorld {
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
  const recipient = await createGreenMailMailbox();
  cleanups.push(
    () => sender.remove(),
    () => recipient.remove(),
  );
  return { sender, recipient };
};

export const startSendWorld = async (
  cleanups: Cleanups,
  incoming: readonly string[] = [],
): Promise<SendWorld> => {
  const { sender, recipient } = await mailboxes(cleanups);
  for (const subject of incoming) {
    await deliverMail(sender, { from: recipient.email, subject, text: 'Posielam otazku.' });
  }
  cleanups.push(routeCommonJsSocketsToShims());
  const connection = runInProcessCore(
    memoryPlatform(createDevTrust(TEST_TRUST_PINS)),
    memoryDatabase,
  );
  cleanups.push(() => connection.shutdown());
  await connection.ready;
  const client = createLocalMailClient(connection.bridge);
  const account = await client.createAccount(accountBody(sender));
  await client.syncNow(account.id);
  await waitFor(async () => {
    const { items } = await client.listThreads({ view: 'inbox' });
    expect(items).toHaveLength(incoming.length);
  }, SYNC_TIMEOUT);
  const temp = tempJournalFolder();
  cleanups.push(temp.cleanup);
  const logs: string[] = [];
  const services = testServices(client, { folder: temp.folder, log: (line) => logs.push(line) });
  return { client, account, sender, recipient, services, folder: temp.folder, logs };
};
