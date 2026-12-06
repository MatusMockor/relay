import type { AttachmentExtractor, SourceAttachment } from '@relay/engine';
import { MailparserAttachmentExtractor } from '@relay/mail-core';

export class CountingAttachmentExtractor implements AttachmentExtractor {
  calls = 0;
  private readonly inner = new MailparserAttachmentExtractor();

  extractAll(source: Uint8Array): Promise<SourceAttachment[]> {
    this.calls += 1;
    return this.inner.extractAll(source);
  }
}
