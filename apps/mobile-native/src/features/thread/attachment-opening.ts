import type { AttachmentMeta } from '@relay/shared';

export type OpenableAttachment = Pick<AttachmentMeta, 'id' | 'filename' | 'contentType' | 'size'>;

export interface AttachmentOpener {
  open(attachment: OpenableAttachment): Promise<void>;
}
