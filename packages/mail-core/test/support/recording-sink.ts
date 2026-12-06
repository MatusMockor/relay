import type { AttachmentChunkSink } from '@relay/engine';

export interface RecordingSink {
  readonly sink: AttachmentChunkSink;
  readonly chunks: Uint8Array[];
  content(): Uint8Array;
  received(): number;
}

export const recordingSink = (
  onChunk: (index: number) => Promise<void> = () => Promise.resolve(),
): RecordingSink => {
  const chunks: Uint8Array[] = [];
  return {
    chunks,
    sink: async (chunk) => {
      chunks.push(new Uint8Array(chunk));
      await onChunk(chunks.length);
    },
    content: () => new Uint8Array(Buffer.concat(chunks)),
    received: () => chunks.reduce((total, chunk) => total + chunk.byteLength, 0),
  };
};
