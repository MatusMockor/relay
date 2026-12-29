import { type AttachmentContentService, attachmentReadLimit } from '@relay/engine';
import { AttachmentIdSchema, type UserId } from '@relay/shared/domain';
import type { LauncherFileReader } from './launcher-file-reader';

export class MailFileReader implements LauncherFileReader {
  constructor(
    private readonly attachments: Pick<AttachmentContentService, 'content'>,
    private readonly userId: UserId,
  ) {}

  async read(reference: string, maxBytes: number): Promise<Uint8Array> {
    const { content } = await this.attachments.content(
      this.userId,
      AttachmentIdSchema.parse(reference),
      attachmentReadLimit(maxBytes),
    );
    return content;
  }
}
