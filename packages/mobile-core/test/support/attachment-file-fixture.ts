import { mkdtempSync, readdirSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, relative } from 'node:path';
import type { MailClient } from '@relay/client';
import { createLocalMailClient } from '@relay/client/local';
import {
  createGreenMailAccount,
  deliverMail,
  type GreenMailAccount,
  type GreenMailMessage,
} from '@relay/local-runtime/testing';
import {
  type AttachmentId,
  type AttachmentMeta,
  MAX_ATTACHMENT_BYTES,
  type Message,
} from '@relay/shared/domain';
import type { IpcResult } from '@relay/shared/ipc';
import { assert, vi } from 'vitest';
import type { AttachmentFileResult } from '../../src/protocol/mobile-request';
import { type CoreHostHarness, startCoreHostHarness } from './core-host-harness';
import { droppableSockets } from './droppable-sockets';
import { secureAccountBody } from './greenmail-account';
import { type NodeAttachmentFiles, nodeAttachmentFiles } from './node-attachment-files';

export const OPEN_LIMIT = MAX_ATTACHMENT_BYTES;

export interface AttachmentFileFixture {
  readonly harness: CoreHostHarness;
  readonly files: NodeAttachmentFiles;
  receive(mail: Omit<GreenMailMessage, 'from'>): Promise<AttachmentMeta>;
  open(
    attachmentId: AttachmentId,
    folder: string,
    maxBytes?: number,
  ): Promise<IpcResult<AttachmentFileResult>>;
  dropConnections(): number;
  bytesAt(relativePath: string): Buffer;
  filesUnderRoot(): string[];
  close(): Promise<void>;
}

const findMessage = async (client: MailClient, subject: string): Promise<Message | undefined> => {
  const { items } = await client.listThreads({ view: 'inbox' });
  const thread = items.find((item) => item.subject === subject);
  if (thread === undefined) {
    return undefined;
  }
  const detail = await client.getThread(thread.id);
  return detail.messages.find((message) => message.subject === subject);
};

const firstAttachment = (client: MailClient, subject: string): Promise<AttachmentMeta> =>
  vi.waitFor(
    async () => {
      const attachment = (await findMessage(client, subject))?.attachments[0];
      assert(attachment !== undefined, `the attachment of "${subject}" was not synced`);
      return attachment;
    },
    { timeout: 60_000, interval: 250 },
  );

const filesUnder = (root: string, directory: string = root): string[] =>
  readdirSync(directory, { withFileTypes: true }).flatMap((entry) => {
    const path = join(directory, entry.name);
    return entry.isDirectory() ? filesUnder(root, path) : [relative(root, path)];
  });

interface Connected {
  readonly client: MailClient;
  readonly syncNow: () => Promise<void>;
}

const connect = async (mailbox: GreenMailAccount, harness: CoreHostHarness): Promise<Connected> => {
  const client = createLocalMailClient(harness.connection.bridge);
  await harness.connection.ready;
  const account = await client.createAccount(secureAccountBody(mailbox));
  return {
    client,
    syncNow: async () => {
      await client.syncNow(account.id);
    },
  };
};

const connectOrClose = async (
  mailbox: GreenMailAccount,
  harness: CoreHostHarness,
  close: () => Promise<void>,
): Promise<Connected> => {
  let ready = false;
  try {
    const connected = await connect(mailbox, harness);
    ready = true;
    return connected;
  } finally {
    if (!ready) {
      await close().catch(() => undefined);
    }
  }
};

export const startAttachmentFileFixture = async (): Promise<AttachmentFileFixture> => {
  const base = mkdtempSync(join(tmpdir(), 'relay-attachment-file-'));
  const files = nodeAttachmentFiles(join(base, 'attachments'));
  const sockets = droppableSockets();
  const mailbox = await createGreenMailAccount();
  const harness = startCoreHostHarness({ files, socketFactory: sockets.factory });
  const close = async (): Promise<void> => {
    await harness.close();
    await mailbox.remove();
    rmSync(base, { recursive: true, force: true });
  };
  const { client, syncNow } = await connectOrClose(mailbox, harness, close);
  return {
    harness,
    files,
    receive: async (mail) => {
      await deliverMail(mailbox, { from: mailbox.email, ...mail });
      await syncNow();
      return firstAttachment(client, mail.subject);
    },
    open: (attachmentId, folder, maxBytes = OPEN_LIMIT) =>
      harness.connection.request({ kind: 'attachment.file', attachmentId, maxBytes, folder }),
    dropConnections: () => sockets.dropAll(),
    bytesAt: (relativePath) => readFileSync(join(files.root, relativePath)),
    filesUnderRoot: () => filesUnder(files.root).sort(),
    close: async () => {
      client.dispose();
      await close();
    },
  };
};
