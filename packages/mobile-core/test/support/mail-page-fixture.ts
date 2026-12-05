import type { MailClient } from '@relay/client';
import { createLocalMailClient } from '@relay/client/local';
import { resolveMailPalette } from '@relay/client/mail-html';
import {
  createGreenMailAccount,
  deliverMail,
  type GreenMailAccount,
  type GreenMailMessage,
} from '@relay/local-runtime/testing';
import type { IpcResult } from '@relay/shared/ipc';
import type { LocalCore } from '@relay/local-runtime';
import type { AttachmentId, Message } from '@relay/shared/domain';
import { createSqliteLocalStore, LOCAL_USER_ID, type SqliteLocalStore } from '@relay/store-sqlite';
import { assert, vi } from 'vitest';
import type { MailPageResult } from '../../src/mail/mail-page-result';
import type { MailPageRequest } from '../../src/protocol/mobile-request';
import {
  type CoreHostHarness,
  openMemoryDatabase,
  startCoreHostHarness,
} from './core-host-harness';
import { countingCores } from './counting-core';
import { secureAccountBody } from './greenmail-account';

export const NATIVE_DARK_PALETTE = resolveMailPalette({
  background: '#0b0d12',
  text: '#f1f3f8',
  link: '#8ea2ff',
  muted: '#9096a6',
  line: '#252b39',
});

export type IncomingMail = Omit<GreenMailMessage, 'from'>;

export interface MailPageFixture {
  readonly harness: CoreHostHarness;
  readonly mailbox: GreenMailAccount;
  readonly core: LocalCore;
  readonly attachmentReads: AttachmentId[];
  receive(mail: IncomingMail): Promise<Message>;
  page(request: MailPageRequest): Promise<IpcResult<MailPageResult>>;
  makeBodiesRemote(): Promise<void>;
  makeServerUnreachable(): Promise<() => Promise<void>>;
  close(): Promise<void>;
}

export const pageRequest = (message: Message, allowRemote = false): MailPageRequest => ({
  kind: 'mail.page',
  messageId: message.id,
  allowRemote,
  palette: NATIVE_DARK_PALETTE,
  inlineParts: message.attachments.flatMap((attachment) =>
    attachment.contentId === null
      ? []
      : [
          {
            attachmentId: attachment.id,
            contentId: attachment.contentId,
            contentType: attachment.contentType,
          },
        ],
  ),
});

export const readyPage = (result: IpcResult<MailPageResult>): string =>
  result.ok && result.data.status === 'ready' ? result.data.page : '';

const findMessage = async (client: MailClient, subject: string): Promise<Message | undefined> => {
  const { items } = await client.listThreads({ view: 'inbox' });
  const thread = items.find((item) => item.subject === subject);
  if (thread === undefined) {
    return undefined;
  }
  const detail = await client.getThread(thread.id);
  return detail.messages.find((message) => message.subject === subject);
};

const waitForMessage = (client: MailClient, subject: string): Promise<Message> =>
  vi.waitFor(
    async () => {
      const message = await findMessage(client, subject);
      assert(message !== undefined, `message "${subject}" was not synced`);
      return message;
    },
    { timeout: 20_000, interval: 200 },
  );

const cleanedUpOnFailure = async <Result>(
  work: () => Promise<Result>,
  cleanup: () => Promise<void>,
): Promise<Result> => {
  let ready = false;
  try {
    const result = await work();
    ready = true;
    return result;
  } finally {
    if (!ready) {
      await cleanup().catch(() => undefined);
    }
  }
};

const connectFixture = async (
  mailbox: GreenMailAccount,
  harness: CoreHostHarness,
  opened: readonly SqliteLocalStore[],
  counting: ReturnType<typeof countingCores>,
): Promise<MailPageFixture> => {
  const client = createLocalMailClient(harness.connection.bridge);
  await harness.connection.ready;
  const account = await client.createAccount(secureAccountBody(mailbox));
  const [local] = opened;
  const [core] = counting.cores;
  assert(local !== undefined, 'the core did not open its database');
  assert(core !== undefined, 'the core was not created');
  return {
    harness,
    mailbox,
    core,
    attachmentReads: counting.reads,
    receive: async (mail) => {
      await deliverMail(mailbox, { from: mailbox.email, ...mail });
      await client.syncNow(account.id);
      return waitForMessage(client, mail.subject);
    },
    page: (request) => harness.connection.request(request),
    makeBodiesRemote: async () => {
      await local.messageBodies.evictBefore(account.id, new Date(Date.now() + 60_000), 100);
    },
    makeServerUnreachable: async () => {
      const current = await local.repositories.accounts.findById(LOCAL_USER_ID, account.id);
      assert(current?.settings !== undefined, 'the account has no IMAP settings');
      const { settings } = current;
      await local.repositories.accounts.update(LOCAL_USER_ID, account.id, {
        settings: { ...settings, imap: { host: '127.0.0.1', port: 1, secure: true } },
      });
      return async () => {
        await local.repositories.accounts.update(LOCAL_USER_ID, account.id, { settings });
      };
    },
    close: async () => {
      await harness.close();
      await mailbox.remove();
    },
  };
};

const startHarness = async (mailbox: GreenMailAccount): Promise<MailPageFixture> => {
  const opened: SqliteLocalStore[] = [];
  const counting = countingCores();
  const harness = startCoreHostHarness({
    createCore: (input) => counting.create(input),
    openDatabase: (onQueueStall) => {
      const database = openMemoryDatabase(onQueueStall);
      opened.push(createSqliteLocalStore(database));
      return database;
    },
  });
  return cleanedUpOnFailure(
    () => connectFixture(mailbox, harness, opened, counting),
    () => harness.close(),
  );
};

export const startMailPageFixture = async (): Promise<MailPageFixture> => {
  const mailbox = await createGreenMailAccount();
  return cleanedUpOnFailure(
    () => startHarness(mailbox),
    () => mailbox.remove(),
  );
};
