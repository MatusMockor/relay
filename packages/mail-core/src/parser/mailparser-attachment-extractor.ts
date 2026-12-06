import type { AttachmentExtractor, SourceAttachment } from '@relay/engine';
import { extractAttachments } from './extract-attachment';

export class MailparserAttachmentExtractor implements AttachmentExtractor {
  extractAll(source: Uint8Array): Promise<SourceAttachment[]> {
    return extractAttachments(source);
  }
}
