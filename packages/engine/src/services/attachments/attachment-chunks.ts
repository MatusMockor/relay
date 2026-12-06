import type { AttachmentChunkSink } from '../../model/remote-mail';

export const ATTACHMENT_SLICE_BYTES = 65_536;

export interface CountingSink {
  readonly sink: AttachmentChunkSink;
  bytes(): number;
}

export const countingSink = (target: AttachmentChunkSink): CountingSink => {
  let bytes = 0;
  return {
    sink: (chunk) => {
      bytes += chunk.byteLength;
      return target(chunk);
    },
    bytes: () => bytes,
  };
};

export const collectingSink =
  (chunks: Uint8Array[]): AttachmentChunkSink =>
  (chunk) => {
    chunks.push(new Uint8Array(chunk));
    return Promise.resolve();
  };

export const joined = (chunks: readonly Uint8Array[]): Uint8Array => {
  const content = new Uint8Array(chunks.reduce((total, chunk) => total + chunk.byteLength, 0));
  chunks.reduce((offset, chunk) => {
    content.set(chunk, offset);
    return offset + chunk.byteLength;
  }, 0);
  return content;
};

export const sendInSlices = async (
  content: Uint8Array,
  sink: AttachmentChunkSink,
): Promise<void> => {
  for (let offset = 0; offset < content.byteLength; offset += ATTACHMENT_SLICE_BYTES) {
    await sink(content.subarray(offset, offset + ATTACHMENT_SLICE_BYTES));
  }
};
