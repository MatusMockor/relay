import { type AttachmentReadLimit, attachmentReadLimit } from '../../model/attachment-read-limit';

export interface SourceFallbackLimit {
  limitFor(limit: AttachmentReadLimit): AttachmentReadLimit;
}

export const UNCAPPED_SOURCE_FALLBACK: SourceFallbackLimit = {
  limitFor: (limit) => limit,
};

export const cappedSourceFallback = (maxBytes: number): SourceFallbackLimit => ({
  limitFor: (limit) => (limit.maxContentBytes <= maxBytes ? limit : attachmentReadLimit(maxBytes)),
});

export const sourceFallbackLimitOf = (maxBytes: number | null): SourceFallbackLimit =>
  maxBytes === null ? UNCAPPED_SOURCE_FALLBACK : cappedSourceFallback(maxBytes);
