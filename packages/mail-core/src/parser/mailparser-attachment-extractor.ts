import type { AttachmentContent, AttachmentExtractor, SourceAttachmentMeta } from '@relay/engine';
import { describeAttachments, extractAttachment } from './extract-attachment';
import { messageIdOf } from './header-message-id';

export class MailparserAttachmentExtractor implements AttachmentExtractor {
  describe(source: Uint8Array): Promise<SourceAttachmentMeta[]> {
    return describeAttachments(source);
  }

  extract(source: Uint8Array, index: number): Promise<AttachmentContent | null> {
    return extractAttachment(source, index);
  }

  messageIdOf(source: Uint8Array): Promise<string | null> {
    return messageIdOf(source);
  }
}
