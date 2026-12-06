import type {
  AttachmentChunkSink,
  AttachmentPartRead,
  AttachmentPartRequest,
  RemoteAttachmentPart,
  RemoteAttachmentParts,
} from '../../../src';
import { headerAttachments } from './header-attachment-extractor';
import { type FakeMessageRead, messageIdOf } from './fake-message-reads';

const FAKE_CHUNK_BYTES = 256;

interface FakePart {
  readonly part: RemoteAttachmentPart;
  readonly content: Uint8Array;
}

export interface FakePartRead {
  readonly path: string;
  readonly uid: number;
  readonly section: string;
  readonly maxBytes: number;
}

export class FakeAttachmentPartControls {
  readonly listings: { path: string; uid: number }[] = [];
  readonly reads: FakePartRead[] = [];
  arrange: ((parts: readonly RemoteAttachmentPart[]) => RemoteAttachmentPart[]) | null = null;
  private deliveredBytes = 0;

  delivered(): number {
    return this.deliveredBytes;
  }

  deliver(bytes: number): void {
    this.deliveredBytes += bytes;
  }
}

const fakeParts = (source: Uint8Array): FakePart[] =>
  headerAttachments(source).map((attachment, index) => ({
    part: {
      filename: attachment.filename,
      contentType: attachment.contentType,
      size: attachment.content.byteLength,
      contentId: attachment.contentId,
      inline: false,
      section: String(index + 1),
      encoding: 'binary',
      position: index,
      inlineText: false,
    },
    content: attachment.content,
  }));

const sourceOf = (read: FakeMessageRead, uidValidity: number): Uint8Array | null => {
  if (read.mailbox.uidValidity !== uidValidity) {
    return null;
  }
  return read.mailbox.messages.get(read.uid)?.source ?? null;
};

export const listFakeParts = (
  read: FakeMessageRead,
  uidValidity: number,
): Promise<RemoteAttachmentParts | null> => {
  const controls = read.server.parts;
  controls.listings.push({ path: read.path, uid: read.uid });
  const source = sourceOf(read, uidValidity);
  if (source === null) {
    return Promise.resolve(null);
  }
  const parts = fakeParts(source).map((entry) => entry.part);
  return Promise.resolve({
    messageIdHeader: messageIdOf(new TextDecoder().decode(source)),
    parts: controls.arrange?.(parts) ?? parts,
  });
};

export const readFakePart = async (
  read: FakeMessageRead,
  request: AttachmentPartRequest,
  sink: AttachmentChunkSink,
): Promise<AttachmentPartRead | null> => {
  const controls = read.server.parts;
  const { section, maxBytes } = request;
  controls.reads.push({ path: read.path, uid: read.uid, section, maxBytes });
  const source = sourceOf(read, request.uidValidity);
  const found = source === null ? undefined : fakeParts(source)[Number(section) - 1];
  if (found === undefined) {
    return null;
  }
  const allowed = found.content.subarray(0, maxBytes + 1);
  for (let offset = 0; offset < allowed.byteLength; offset += FAKE_CHUNK_BYTES) {
    const chunk = allowed.subarray(offset, offset + FAKE_CHUNK_BYTES);
    controls.deliver(chunk.byteLength);
    await sink(chunk);
  }
  if (allowed.byteLength > maxBytes) {
    return { kind: 'too_large' };
  }
  return { kind: 'read', bytes: allowed.byteLength };
};
