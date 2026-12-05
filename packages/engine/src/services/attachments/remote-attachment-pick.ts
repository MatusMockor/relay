import type { AttachmentMeta } from '@relay/shared/domain';
import type { AttachmentContent } from '../../model/attachment';

export const sameAttachment = (candidate: AttachmentContent, meta: AttachmentMeta): boolean =>
  candidate.filename === meta.filename &&
  candidate.contentType.toLowerCase() === meta.contentType.toLowerCase();

export const findAttachment = (
  candidates: readonly AttachmentContent[],
  meta: AttachmentMeta,
): AttachmentContent | null =>
  candidates.find((candidate) => sameAttachment(candidate, meta)) ?? null;
