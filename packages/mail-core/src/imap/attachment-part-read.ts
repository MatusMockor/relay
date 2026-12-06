import {
  type AttachmentChunkSink,
  type AttachmentPartRead,
  type AttachmentPartRequest,
  ProviderError,
} from '@relay/engine';
import type { ImapFlow } from 'imapflow';
import { sameUidValidity } from './attachment-part-list';
import { SOURCE_SLACK_BYTES } from './budgeted-fetch';
import type { ImapConnection } from './imap-connection';
import { partEncoding } from './part-encoding';
import type { ReceiveCap } from './receive-cap-strategy';
import { SinkGuard } from './sink-guard';
import { transferDecoder } from './transfer-decoders';

export const PART_CHUNK_BYTES = 65_536;
const PART_RECEIVE_BYTES = PART_CHUNK_BYTES + SOURCE_SLACK_BYTES;

interface PartStream {
  readonly client: ImapFlow;
  readonly uid: number;
  readonly request: AttachmentPartRequest;
  readonly sink: AttachmentChunkSink;
}

const fetchChunk = async (part: PartStream, offset: number): Promise<Buffer | null> => {
  const { client, uid, request } = part;
  const key = request.section;
  const query = { uid: true, bodyParts: [{ key, start: offset, maxLength: PART_CHUNK_BYTES }] };
  const fetched = await client.fetchOne(String(uid), query, { uid: true });
  if (fetched === false || fetched.uid !== uid) {
    return null;
  }
  const chunk: unknown = fetched.bodyParts?.get(key.toLowerCase());
  if (Buffer.isBuffer(chunk) && chunk.length <= PART_CHUNK_BYTES) {
    return chunk;
  }
  if (!Buffer.isBuffer(chunk) && offset > 0) {
    return Buffer.alloc(0);
  }
  throw new ProviderError(`IMAP section ${key} of UID ${String(uid)} came back out of range`);
};

const streamChunks = async (
  part: PartStream,
  encoding: string,
): Promise<AttachmentPartRead | null> => {
  const decoder = transferDecoder(encoding);
  let offset = 0;
  let bytes = 0;
  let last = false;
  while (!last) {
    const raw = await fetchChunk(part, offset);
    if (raw === null && offset > 0) {
      throw new ProviderError(`IMAP UID ${String(part.uid)} disappeared while its part was read`);
    }
    if (raw === null) {
      return null;
    }
    offset += raw.length;
    last = raw.length < PART_CHUNK_BYTES;
    const decoded = last ? Buffer.concat([decoder.write(raw), decoder.end()]) : decoder.write(raw);
    bytes += decoded.length;
    if (bytes > part.request.maxBytes) {
      return { kind: 'too_large' };
    }
    if (decoded.length > 0) {
      await part.sink(decoded);
    }
  }
  return { kind: 'read', bytes };
};

export const readAttachmentPart = async (
  connection: ImapConnection,
  path: string,
  uid: number,
  request: AttachmentPartRequest,
  sink: AttachmentChunkSink,
  cap: ReceiveCap,
): Promise<AttachmentPartRead | null> => {
  const guard = new SinkGuard(sink);
  return connection
    .withMailbox(
      path,
      { operation: 'read attachment part', retryOnDisconnect: false },
      async (client, mailbox) => {
        if (!sameUidValidity(mailbox, request) || mailbox.exists === 0) {
          return null;
        }
        const encoding = await partEncoding(client, uid, request.section, cap);
        if (encoding === null) {
          return null;
        }
        const part = { client, uid, request, sink: guard.deliver };
        return cap.run(client, PART_RECEIVE_BYTES, () => streamChunks(part, encoding));
      },
    )
    .catch((error: unknown) => guard.rethrow(error));
};
