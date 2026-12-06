import type { AttachmentMeta } from '@relay/shared/domain';
import { AttachmentAmbiguousError } from '../../errors';
import type { AttachmentContent } from '../../model/attachment';
import type { RemoteAttachmentPart } from '../../model/remote-mail';

type AttachmentIdentity = Pick<AttachmentContent, 'filename' | 'contentType'>;

export const sameAttachment = (candidate: AttachmentIdentity, meta: AttachmentIdentity): boolean =>
  candidate.filename === meta.filename &&
  candidate.contentType.toLowerCase() === meta.contentType.toLowerCase();

export const contentIdKey = (contentId: string | null): string | null => {
  const key = contentId?.trim().replace(/^<|>$/g, '').trim().toLowerCase() ?? '';
  return key === '' ? null : key;
};

const unique = (parts: readonly RemoteAttachmentPart[]): RemoteAttachmentPart | null =>
  parts.length === 1 ? (parts[0] ?? null) : null;

const byContentId = (
  parts: readonly RemoteAttachmentPart[],
  meta: AttachmentMeta,
): RemoteAttachmentPart | null => {
  const key = contentIdKey(meta.contentId);
  if (key === null) {
    return null;
  }
  return unique(parts.filter((part) => contentIdKey(part.contentId) === key));
};

export const conflictingContentId = (
  candidate: { readonly contentId: string | null },
  meta: AttachmentMeta,
): boolean => {
  const candidateKey = contentIdKey(candidate.contentId);
  const storedKey = contentIdKey(meta.contentId);
  return candidateKey !== null && storedKey !== null && candidateKey !== storedKey;
};

export const pickAttachmentPart = (
  parts: readonly RemoteAttachmentPart[],
  meta: AttachmentMeta,
  index: number,
): RemoteAttachmentPart | null => {
  const readable = parts.filter((part) => !part.inlineText);
  const identified = byContentId(readable, meta);
  if (identified !== null) {
    return identified;
  }
  return unique(
    readable.filter(
      (part) =>
        part.position === index && sameAttachment(part, meta) && !conflictingContentId(part, meta),
    ),
  );
};

export const requireUnambiguous = (
  attachments: readonly AttachmentMeta[],
  meta: AttachmentMeta,
): void => {
  const namesakes = attachments.filter((attachment) => sameAttachment(attachment, meta));
  const identified = namesakes.some((attachment) => contentIdKey(attachment.contentId) !== null);
  if (namesakes.length <= 1 || identified) {
    return;
  }
  throw new AttachmentAmbiguousError(meta.filename, meta.contentType);
};
