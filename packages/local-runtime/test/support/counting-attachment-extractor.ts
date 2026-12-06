import type { AttachmentContent, AttachmentExtractor, SourceAttachmentMeta } from '@relay/engine';
import { MailparserAttachmentExtractor } from '@relay/mail-core';

export class CountingAttachmentExtractor implements AttachmentExtractor {
  calls = 0;
  private readonly inner = new MailparserAttachmentExtractor();

  describe(source: Uint8Array): Promise<SourceAttachmentMeta[]> {
    return this.inner.describe(source);
  }

  extract(source: Uint8Array, index: number): Promise<AttachmentContent | null> {
    this.calls += 1;
    return this.inner.extract(source, index);
  }

  messageIdOf(source: Uint8Array): Promise<string | null> {
    return this.inner.messageIdOf(source);
  }
}
