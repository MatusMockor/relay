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
import { type ChunkAnswer, answerOf, explicitlyEmpty } from './part-chunk-answer';
import { type PartShape, partShape } from './part-encoding';
import type { ReceiveCap } from './receive-cap-strategy';
import { SinkGuard } from './sink-guard';
import { transferDecoder } from './transfer-decoders';

export const PART_CHUNK_BYTES = 65_536;
const UNCAPPED_CHUNK_BYTES = 1_048_576;

interface PartStream {
  readonly client: ImapFlow;
  readonly uid: number;
  readonly request: AttachmentPartRequest;
  readonly sink: AttachmentChunkSink;
  readonly cap: ReceiveCap;
  readonly shape: PartShape;
  readonly chunkBytes: number;
}

const fetchAnswer = async (part: PartStream, offset: number): Promise<ChunkAnswer | null> => {
  const { client, uid, request, cap, chunkBytes } = part;
  const key = request.section;
  const query = { uid: true, bodyParts: [{ key, start: offset, maxLength: chunkBytes }] };
  const fetched = await cap.single(client, { uid, query }, chunkBytes + SOURCE_SLACK_BYTES);
  if (fetched === null) {
    return null;
  }
  const answer = answerOf(fetched.bodyParts, key.toLowerCase());
  if (answer.raw.length > chunkBytes) {
    throw new ProviderError(`IMAP section ${key} of UID ${String(uid)} came back out of range`);
  }
  return answer;
};

const fetchChunk = async (part: PartStream, offset: number): Promise<Buffer | null> =>
  fetchAnswer(part, offset).then((answer) => answer?.raw ?? null);

const presentChunk = async (part: PartStream, offset: number): Promise<Buffer> => {
  const raw = await fetchChunk(part, offset);
  if (raw === null) {
    throw new ProviderError(`IMAP UID ${String(part.uid)} disappeared while its part was read`);
  }
  return raw;
};

const confirmedChunk = async (part: PartStream, offset: number): Promise<Buffer> => {
  const raw = await presentChunk(part, offset);
  if (raw.length > 0 || offset >= part.shape.encodedBytes) {
    return raw;
  }
  return presentChunk(part, offset);
};

const firstChunk = async (part: PartStream): Promise<Buffer | null> => {
  const answer = await fetchAnswer(part, 0);
  if (
    answer === null ||
    answer.raw.length > 0 ||
    explicitlyEmpty(answer, part.shape.encodedBytes)
  ) {
    return answer?.raw ?? null;
  }
  throw new ProviderError(`IMAP section ${part.request.section} came back without content`);
};

class DecodedOutput {
  private bytes = 0;

  constructor(private readonly part: PartStream) {}

  async deliver(decoded: Buffer): Promise<boolean> {
    this.bytes += decoded.length;
    if (this.bytes > this.part.request.maxBytes) {
      return false;
    }
    if (decoded.length > 0) {
      await this.part.sink(decoded);
    }
    return true;
  }

  result(): AttachmentPartRead {
    return { kind: 'read', bytes: this.bytes };
  }
}

const TOO_LARGE: AttachmentPartRead = { kind: 'too_large' };

const resolveShape = (
  client: ImapFlow,
  uid: number,
  request: AttachmentPartRequest,
  cap: ReceiveCap,
): Promise<PartShape | null> => {
  if (request.encoding !== undefined && request.encodedBytes !== undefined) {
    return Promise.resolve({
      encoding: request.encoding.toLowerCase(),
      encodedBytes: request.encodedBytes,
    });
  }
  return partShape(client, uid, request.section, cap);
};

const fetchWholePart = async (part: PartStream): Promise<AttachmentPartRead | null> => {
  const { client, uid, request, cap } = part;
  const key = request.section;
  const query = { uid: true, bodyParts: [key] };
  const fetched = await cap.single(client, { uid, query }, Number.POSITIVE_INFINITY);
  if (fetched === null) {
    return null;
  }
  const answer = answerOf(fetched.bodyParts, key.toLowerCase());
  if (answer.raw.length === 0 && !explicitlyEmpty(answer, part.shape.encodedBytes)) {
    throw new ProviderError(`IMAP section ${key} came back without content`);
  }
  const decoder = transferDecoder(part.shape.encoding);
  const output = new DecodedOutput(part);
  if (answer.raw.length > 0 && !(await output.deliver(decoder.write(answer.raw)))) {
    return TOO_LARGE;
  }
  if (!(await output.deliver(decoder.end()))) {
    return TOO_LARGE;
  }
  return output.result();
};

const streamChunks = async (part: PartStream): Promise<AttachmentPartRead | null> => {
  const decoder = transferDecoder(part.shape.encoding);
  const output = new DecodedOutput(part);
  let raw = await firstChunk(part);
  if (raw === null) {
    return null;
  }
  let offset = 0;
  while (raw.length > 0) {
    if (!(await output.deliver(decoder.write(raw)))) {
      return TOO_LARGE;
    }
    offset += raw.length;
    raw = await confirmedChunk(part, offset);
  }
  if (!(await output.deliver(decoder.end()))) {
    return TOO_LARGE;
  }
  return output.result();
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
        const shape = await resolveShape(client, uid, request, cap);
        if (shape === null) {
          return null;
        }
        const chunkBytes = cap.bounded ? PART_CHUNK_BYTES : UNCAPPED_CHUNK_BYTES;
        const part: PartStream = {
          client,
          uid,
          request,
          sink: guard.deliver,
          cap,
          shape,
          chunkBytes,
        };
        if (!cap.bounded && !Number.isFinite(request.maxBytes)) {
          return fetchWholePart(part);
        }
        return streamChunks(part);
      },
    )
    .catch((error: unknown) => guard.rethrow(error));
};
