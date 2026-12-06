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
import { type PartShape, partShape } from './part-encoding';
import type { ReceiveCap } from './receive-cap-strategy';
import { SinkGuard } from './sink-guard';
import { transferDecoder } from './transfer-decoders';

export const PART_CHUNK_BYTES = 65_536;
const PART_RECEIVE_BYTES = PART_CHUNK_BYTES + SOURCE_SLACK_BYTES;
const NO_BYTES = Buffer.alloc(0);

interface PartStream {
  readonly client: ImapFlow;
  readonly uid: number;
  readonly request: AttachmentPartRequest;
  readonly sink: AttachmentChunkSink;
  readonly cap: ReceiveCap;
  readonly shape: PartShape;
}

const fetchChunk = async (part: PartStream, offset: number): Promise<Buffer | null> => {
  const { client, uid, request, cap } = part;
  const key = request.section;
  const query = { uid: true, bodyParts: [{ key, start: offset, maxLength: PART_CHUNK_BYTES }] };
  const fetched = await cap.single(client, { uid, query }, PART_RECEIVE_BYTES);
  if (fetched === null) {
    return null;
  }
  const chunk: unknown = fetched.bodyParts?.get(key.toLowerCase());
  if (!Buffer.isBuffer(chunk) || chunk.length === 0) {
    return NO_BYTES;
  }
  if (chunk.length > PART_CHUNK_BYTES) {
    throw new ProviderError(`IMAP section ${key} of UID ${String(uid)} came back out of range`);
  }
  return chunk;
};

const nextChunk = async (part: PartStream, offset: number): Promise<Buffer | null> => {
  const raw = await fetchChunk(part, offset);
  if (raw === null && offset > 0) {
    throw new ProviderError(`IMAP UID ${String(part.uid)} disappeared while its part was read`);
  }
  if (raw !== null && raw.length === 0 && offset < part.shape.encodedBytes) {
    const at = `${String(offset)} of ${String(part.shape.encodedBytes)} bytes`;
    throw new ProviderError(`IMAP section ${part.request.section} ended early at ${at}`);
  }
  return raw;
};

const streamChunks = async (part: PartStream): Promise<AttachmentPartRead | null> => {
  const decoder = transferDecoder(part.shape.encoding);
  let offset = 0;
  let bytes = 0;
  let last = false;
  while (!last) {
    const raw = await nextChunk(part, offset);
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
        const shape = await partShape(client, uid, request.section, cap);
        if (shape === null) {
          return null;
        }
        return streamChunks({ client, uid, request, sink: guard.deliver, cap, shape });
      },
    )
    .catch((error: unknown) => guard.rethrow(error));
};
