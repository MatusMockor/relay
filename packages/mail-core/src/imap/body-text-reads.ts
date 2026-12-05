import type { RemoteBodyText, RemoteBodyTextOptions } from '@relay/engine';
import type { FetchMessageObject, ImapFlow } from 'imapflow';
import { normalizeBodyParts } from '../parser/body-parts';
import { firstMessageId } from '../parser/message-ids';
import type { ImapConnection } from './imap-connection';
import type { PreviewPart } from './preview-part';
import { decodedText } from './summary-preview';
import { bodyTextParts, type BodyTextParts } from './summary-structure';

const MAX_BODY_PARTS = 20;
const TOO_LARGE: RemoteBodyText = { kind: 'too_large' };
const HEAD_QUERY = { uid: true, bodyStructure: true, envelope: true };

type PartReads = ReadonlyMap<string, Buffer> | null | 'too_large';

const declaredBytes = ({ plain, html }: BodyTextParts): number =>
  [...plain, ...html].reduce((total, part) => total + part.size, 0);

const fitsBudget = (parts: BodyTextParts, maxBytes: number): boolean =>
  parts.plain.length + parts.html.length <= MAX_BODY_PARTS && declaredBytes(parts) <= maxBytes;

const readPart = async (
  client: ImapFlow,
  uid: number,
  part: PreviewPart,
  remaining: number,
): Promise<Buffer | null> => {
  const bodyParts = [{ key: part.part, start: 0, maxLength: remaining + 1 }];
  const fetched = await client.fetchOne(String(uid), { uid: true, bodyParts }, { uid: true });
  if (fetched === false || fetched.uid !== uid) {
    return null;
  }
  return fetched.bodyParts?.get(part.part.toLowerCase()) ?? Buffer.alloc(0);
};

const readParts = async (
  client: ImapFlow,
  uid: number,
  parts: BodyTextParts,
  maxBytes: number,
): Promise<PartReads> => {
  const raws = new Map<string, Buffer>();
  let remaining = maxBytes;
  for (const part of [...parts.plain, ...parts.html]) {
    const raw = await readPart(client, uid, part, remaining);
    if (raw === null) {
      return null;
    }
    if (raw.length > remaining) {
      return 'too_large';
    }
    remaining -= raw.length;
    raws.set(part.part, raw);
  }
  return raws;
};

const joined = (
  parts: readonly PreviewPart[],
  raws: ReadonlyMap<string, Buffer>,
  separator: string,
): string | null => {
  if (parts.length === 0) {
    return null;
  }
  return parts
    .map((part) => decodedText(raws.get(part.part) ?? Buffer.alloc(0), part, false))
    .map((text) => text.replace(/\r?\n/g, '\n'))
    .join(separator);
};

const nonEmpty = (value: string | null): string | null =>
  value === null || value.trim() === '' ? null : value;

const bodyOf = (
  head: FetchMessageObject,
  parts: BodyTextParts,
  raws: ReadonlyMap<string, Buffer>,
): RemoteBodyText => {
  const { textBody, htmlBody } = normalizeBodyParts({
    textBody: nonEmpty(joined(parts.plain, raws, '\n')),
    htmlBody: joined(parts.html, raws, '<br/>\n'),
  });
  return {
    kind: 'body',
    messageIdHeader: firstMessageId(head.envelope?.messageId),
    textBody,
    htmlBody,
  };
};

const readBody = async (
  client: ImapFlow,
  head: FetchMessageObject,
  maxBytes: number,
): Promise<RemoteBodyText | null> => {
  const parts = head.bodyStructure === undefined ? null : bodyTextParts(head.bodyStructure);
  if (parts === null) {
    return null;
  }
  if (!fitsBudget(parts, maxBytes)) {
    return TOO_LARGE;
  }
  const raws = await readParts(client, head.uid, parts, maxBytes);
  if (raws === 'too_large') {
    return TOO_LARGE;
  }
  if (raws === null) {
    return null;
  }
  return bodyOf(head, parts, raws);
};

export const fetchBodyText = (
  connection: ImapConnection,
  path: string,
  uid: number,
  { maxBytes }: RemoteBodyTextOptions,
): Promise<RemoteBodyText | null> =>
  connection.withMailbox(
    path,
    { operation: 'fetch body text', retryOnDisconnect: true },
    async (client, mailbox) => {
      if (mailbox.exists === 0) {
        return null;
      }
      const head = await client.fetchOne(String(uid), HEAD_QUERY, { uid: true });
      if (head === false || head.uid !== uid) {
        return null;
      }
      return readBody(client, head, maxBytes);
    },
  );
