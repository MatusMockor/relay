import type { AttachmentId, UserId } from '@relay/shared/domain';
import { NotFoundError } from '../../errors';
import type { AttachmentContent, StreamedAttachment } from '../../model/attachment';
import type { AttachmentReadLimit } from '../../model/attachment-read-limit';
import type { AttachmentChunkSink } from '../../model/remote-mail';
import type { AttachmentStore } from '../../ports/attachment-store';
import { sendInSlices } from './attachment-chunks';
import { requireContentWithin } from './attachment-size-check';
import type { ReceivedAttachmentReader } from './received-attachment-reader';

export class AttachmentContentService {
  constructor(
    private readonly store: AttachmentStore,
    private readonly received: ReceivedAttachmentReader | null,
  ) {}

  async content(
    userId: UserId,
    attachmentId: AttachmentId,
    limit?: AttachmentReadLimit,
  ): Promise<AttachmentContent> {
    const uploaded = await this.store.get(userId, attachmentId);
    if (uploaded !== null) {
      requireContentWithin(uploaded.content, limit);
      return {
        filename: uploaded.attachment.filename,
        contentType: uploaded.attachment.contentType,
        content: uploaded.content,
      };
    }
    const received = (await this.received?.read(userId, attachmentId, limit)) ?? null;
    if (received === null) {
      throw new NotFoundError('Attachment', attachmentId);
    }
    return received;
  }

  async stream(
    userId: UserId,
    attachmentId: AttachmentId,
    limit: AttachmentReadLimit,
    sink: AttachmentChunkSink,
  ): Promise<StreamedAttachment> {
    const uploaded = await this.store.get(userId, attachmentId);
    if (uploaded !== null) {
      requireContentWithin(uploaded.content, limit);
      await sendInSlices(uploaded.content, sink);
      const { filename, contentType } = uploaded.attachment;
      return { filename, contentType, bytes: uploaded.content.byteLength };
    }
    const streamed = (await this.received?.stream(userId, attachmentId, limit, sink)) ?? null;
    if (streamed === null) {
      throw new NotFoundError('Attachment', attachmentId);
    }
    return streamed;
  }
}
