import type { MailClient } from '@relay/client';
import { createLocalMailClient } from '@relay/client/local';
import { testInfra } from '@relay/config/test-infra';
import {
  deliverMail,
  type GreenMailAccount,
  type GreenMailMessage,
} from '@relay/local-runtime/testing';
import type { CoreHostInput } from '@relay/mobile-core';
import { createDevTrust } from '@relay/react-native-node/sockets';
import { routeCommonJsSocketsToShims, TEST_TRUST_PINS } from '@relay/react-native-node/testing';
import { type Message, MessageSchema } from '@relay/shared';
import { openDatabase } from '@relay/store-sqlite';
import { waitFor } from '@testing-library/react-native';
import { type CachedFiles, cachedFiles } from './cached-files';
import { createGreenMailMailbox } from './greenmail-mailbox';
import { memoryPlatform } from './memory-platform';
import {
  type ChannelRewrites,
  runTappedInProcessCore,
  type TappedCore,
} from './tapped-in-process-core';

const { greenmail } = testInfra;
const SYNC_TIMEOUT = { timeout: 20_000, interval: 200 };

export type Cleanups = (() => Promise<void> | void)[];

export interface AttachmentCore extends TappedCore {
  readonly client: MailClient;
  readonly mailbox: GreenMailAccount;
  readonly message: Message;
  readonly cache: CachedFiles;
  readonly root: string;
}

export const memoryDatabase: CoreHostInput['openDatabase'] = () =>
  openDatabase(':memory:', { transactionScope: 'explicit' });

const accountBody = (mailbox: GreenMailAccount) => ({
  provider: 'imap' as const,
  email: mailbox.email,
  displayName: 'GreenMail',
  settings: {
    imap: { host: greenmail.host, port: greenmail.imapsPort, secure: true },
    smtp: { host: greenmail.host, port: greenmail.smtpsPort, secure: true },
    username: mailbox.email,
  },
  password: mailbox.password,
});

const firstMessage = async (client: MailClient): Promise<Message | null> => {
  const { items } = await client.listThreads({ view: 'inbox' });
  const thread = items[0];
  if (thread === undefined) {
    return null;
  }
  return (await client.getThread(thread.id)).messages[0] ?? null;
};

const syncedMessage = async (client: MailClient): Promise<Message> => {
  const message = await waitFor(async () => {
    const found = await firstMessage(client);
    expect(found).not.toBeNull();
    return found;
  }, SYNC_TIMEOUT);
  return MessageSchema.parse(message);
};

export const startAttachmentCoreFor = async (
  mailbox: GreenMailAccount,
  cleanups: Cleanups,
  rewrites: ChannelRewrites = {},
): Promise<AttachmentCore> => {
  cleanups.push(routeCommonJsSocketsToShims());
  const cache = cachedFiles();
  cleanups.push(() => {
    cache.remove();
  });
  const core = runTappedInProcessCore(
    memoryPlatform(createDevTrust(TEST_TRUST_PINS)),
    memoryDatabase,
    cache.files,
    rewrites,
  );
  cleanups.push(() => core.connection.shutdown());
  await core.connection.ready;
  const client = createLocalMailClient(core.connection.bridge);
  cleanups.push(() => {
    client.dispose();
  });
  const account = await client.createAccount(accountBody(mailbox));
  await client.syncNow(account.id);
  const message = await syncedMessage(client);
  return { ...core, client, mailbox, message, cache, root: cache.root };
};

export const startAttachmentCore = async (
  mail: Omit<GreenMailMessage, 'from'>,
  cleanups: Cleanups,
  rewrites: ChannelRewrites = {},
): Promise<AttachmentCore> => {
  const mailbox = await createGreenMailMailbox();
  cleanups.push(() => mailbox.remove());
  await deliverMail(mailbox, { from: 'Jana <jana@example.com>', ...mail });
  return startAttachmentCoreFor(mailbox, cleanups, rewrites);
};
