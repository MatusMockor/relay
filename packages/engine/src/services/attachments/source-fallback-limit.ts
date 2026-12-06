import { type AttachmentMeta, mayFitWhenDecoded } from '@relay/shared/domain';
import { AttachmentTooLargeError } from '../../errors';
import { type AttachmentReadLimit, attachmentReadLimit } from '../../model/attachment-read-limit';

export interface SourceFallbackLimit {
  limitFor(meta: AttachmentMeta, limit: AttachmentReadLimit): AttachmentReadLimit;
}

export const UNCAPPED_SOURCE_FALLBACK: SourceFallbackLimit = {
  limitFor: (_meta, limit) => limit,
};

export const cappedSourceFallback = (maxBytes: number): SourceFallbackLimit => ({
  limitFor: (meta, limit) => {
    const capped = limit.maxContentBytes <= maxBytes ? limit : attachmentReadLimit(maxBytes);
    if (!mayFitWhenDecoded(meta.size, capped.maxContentBytes)) {
      throw new AttachmentTooLargeError(capped.maxContentBytes, 'content');
    }
    return capped;
  },
});

export const sourceFallbackLimitOf = (maxBytes: number | null): SourceFallbackLimit =>
  maxBytes === null ? UNCAPPED_SOURCE_FALLBACK : cappedSourceFallback(maxBytes);
