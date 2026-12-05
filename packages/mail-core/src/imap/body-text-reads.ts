import type { RemoteBodyText, RemoteBodyTextOptions } from '@relay/engine';
import type { ImapFlow } from 'imapflow';
import { BodyHeadSchema, SourceSchema } from './body-text-responses';
import { SUMMARY_BYTES_PER_MESSAGE } from './budgeted-fetch';
import { readDisplayParts, tooLarge } from './display-part-reads';
import type { PartRead } from './display-section-fetch';
import { requireSameUidValidity } from './fetch-batch';
import type { ImapConnection } from './imap-connection';
import { whenCapExceeded } from './receive-cap-errors';
import type { ReceiveCap } from './receive-cap-strategy';

const HEAD_QUERY = { uid: true, size: true, bodyStructure: true, envelope: true };

const readSource = async (
  { client, head }: PartRead,
  maxBytes: number,
): Promise<RemoteBodyText | null> => {
  const query = { uid: true, source: { start: 0, maxLength: maxBytes + 1 } };
  const fetched = await client.fetchOne(String(head.uid), query, { uid: true });
  if (fetched === false) {
    return null;
  }
  const parsed = SourceSchema.safeParse(fetched);
  if (!parsed.success || parsed.data.uid !== head.uid) {
    return { kind: 'incomplete', bytes: 0 };
  }
  const { source } = parsed.data;
  const bytes = source.length;
  if (bytes > maxBytes) {
    return tooLarge(head, bytes);
  }
  if (bytes < head.size) {
    return { kind: 'parts', source: new Uint8Array(source), complete: false, bytes };
  }
  return { kind: 'source', source: new Uint8Array(source), bytes };
};

const readWhole = (read: PartRead, maxBytes: number): Promise<RemoteBodyText | null> =>
  whenCapExceeded(
    read.cap.run(read.client, maxBytes + 1, () => readSource(read, maxBytes)),
    () => tooLarge(read.head, 0),
  );

const readHead = (client: ImapFlow, uid: number, cap: ReceiveCap) =>
  cap.run(client, SUMMARY_BYTES_PER_MESSAGE, () =>
    client.fetchOne(String(uid), HEAD_QUERY, { uid: true }),
  );

const readBody = async (
  client: ImapFlow,
  uid: number,
  maxBytes: number,
  cap: ReceiveCap,
): Promise<RemoteBodyText | null> => {
  const fetched = await readHead(client, uid, cap);
  if (fetched === false) {
    return null;
  }
  const head = BodyHeadSchema.safeParse(fetched);
  if (!head.success) {
    return { kind: 'incomplete', bytes: 0 };
  }
  if (head.data.uid !== uid) {
    return null;
  }
  const read = { client, head: head.data, cap };
  if (head.data.size <= maxBytes) {
    return readWhole(read, maxBytes);
  }
  return readDisplayParts(read, maxBytes);
};

export const fetchBodyText = (
  connection: ImapConnection,
  path: string,
  uid: number,
  { uidValidity, maxBytes }: RemoteBodyTextOptions,
  cap: ReceiveCap,
): Promise<RemoteBodyText | null> =>
  connection.withMailbox(
    path,
    { operation: 'fetch body text', retryOnDisconnect: true },
    async (client, mailbox) => {
      requireSameUidValidity(path, BigInt(uidValidity), mailbox);
      if (mailbox.exists === 0) {
        return null;
      }
      return readBody(client, uid, maxBytes, cap);
    },
  );
