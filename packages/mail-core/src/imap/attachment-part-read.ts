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
const PART_RECEIVE_BYTES = PART_CHUNK_BYTES + SOURCE_SLACK_BYTES;

interface PartStream {
  readonly client: ImapFlow;
  readonly uid: number;
  readonly request: AttachmentPartRequest;
  readonly sink: AttachmentChunkSink;
  readonly cap: ReceiveCap;
  readonly shape: PartShape;
}

const fetchAnswer = async (part: PartStream, offset: number): Promise<ChunkAnswer | null> => {
  const { client, uid, request, cap } = part;
  const key = request.section;
  const query = { uid: true, bodyParts: [{ key, start: offset, maxLength: PART_CHUNK_BYTES }] };
  const fetched = await cap.single(client, { uid, query }, PART_RECEIVE_BYTES);
  if (fetched === null) {
    return null;
  }
  const answer = answerOf(fetched.bodyParts, key.toLowerCase());
  if (answer.raw.length > PART_CHUNK_BYTES) {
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
        const shape = await partShape(client, uid, request.section, cap);
        if (shape === null) {
          return null;
        }
        return streamChunks({ client, uid, request, sink: guard.deliver, cap, shape });
      },
    )
    .catch((error: unknown) => guard.rethrow(error));
};
