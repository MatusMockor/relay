import type { RemoteBodyText, RemoteBodyTextOptions } from '@relay/engine';
import type { ImapFlow } from 'imapflow';
import { firstMessageId } from '../parser/message-ids';
import { type BodyHead, BodyHeadSchema, SourceSchema } from './body-text-responses';
import { readDisplayParts } from './display-part-reads';
import { requireSameUidValidity } from './fetch-batch';
import type { ImapConnection } from './imap-connection';

const HEAD_QUERY = { uid: true, size: true, bodyStructure: true, envelope: true };

const readWhole = async (
  client: ImapFlow,
  head: BodyHead,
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
    return { kind: 'too_large', messageIdHeader: firstMessageId(head.envelope?.messageId), bytes };
  }
  if (bytes < head.size) {
    return { kind: 'parts', source: new Uint8Array(source), complete: false, bytes };
  }
  return { kind: 'source', source: new Uint8Array(source), bytes };
};

const readBody = async (
  client: ImapFlow,
  uid: number,
  maxBytes: number,
): Promise<RemoteBodyText | null> => {
  const fetched = await client.fetchOne(String(uid), HEAD_QUERY, { uid: true });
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
  if (head.data.size <= maxBytes) {
    return readWhole(client, head.data, maxBytes);
  }
  return readDisplayParts(client, head.data, maxBytes);
};

export const fetchBodyText = (
  connection: ImapConnection,
  path: string,
  uid: number,
  { uidValidity, maxBytes }: RemoteBodyTextOptions,
): Promise<RemoteBodyText | null> =>
  connection.withMailbox(
    path,
    { operation: 'fetch body text', retryOnDisconnect: true },
    async (client, mailbox) => {
      requireSameUidValidity(path, BigInt(uidValidity), mailbox);
      if (mailbox.exists === 0) {
        return null;
      }
      return readBody(client, uid, maxBytes);
    },
  );
