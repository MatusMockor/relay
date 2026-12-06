import type { SourceAttachment } from '../model/attachment';

export interface AttachmentExtractor {
  extractAll(source: Uint8Array): Promise<SourceAttachment[]>;
}
