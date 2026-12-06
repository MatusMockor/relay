import type { AttachmentContent, SourceAttachmentMeta } from '../model/attachment';

export interface AttachmentExtractor {
  describe(source: Uint8Array): Promise<SourceAttachmentMeta[]>;
  extract(source: Uint8Array, index: number): Promise<AttachmentContent | null>;
  messageIdOf(source: Uint8Array): Promise<string | null>;
}
