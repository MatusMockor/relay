import type { AttachmentContent, AttachmentExtractor } from '@relay/engine';
import { MailparserAttachmentExtractor } from '@relay/mail-core';

export class CountingAttachmentExtractor implements AttachmentExtractor {
  extractCalls = 0;
  private readonly inner = new MailparserAttachmentExtractor();

  extract(source: Uint8Array, index: number): Promise<AttachmentContent | null> {
    this.extractCalls += 1;
    return this.inner.extract(source, index);
  }

  extractAll(source: Uint8Array): Promise<AttachmentContent[]> {
    return this.inner.extractAll(source);
  }
}
