import { AttachmentTooLargeError } from '../../errors';
import type { AttachmentReadLimit } from '../../model/attachment-read-limit';

export const requireSourceWithin = (
  source: Uint8Array,
  limit: AttachmentReadLimit | undefined,
): void => {
  if (limit !== undefined && source.byteLength > limit.maxSourceBytes) {
    throw new AttachmentTooLargeError(limit.maxContentBytes, 'source');
  }
};

export const requireContentWithin = (
  content: Uint8Array,
  limit: AttachmentReadLimit | undefined,
): void => {
  if (limit !== undefined && content.byteLength > limit.maxContentBytes) {
    throw new AttachmentTooLargeError(limit.maxContentBytes, 'content');
  }
};
