import type { AttachmentMeta } from '@relay/shared/domain';
import { AttachmentAmbiguousError } from '../../errors';
import type { SourceAttachment } from '../../model/attachment';
import { conflictingContentId, contentIdKey, sameAttachment } from './remote-attachment-pick';

export interface SourcePick {
  readonly candidates: readonly SourceAttachment[];
  readonly attachments: readonly AttachmentMeta[];
  readonly meta: AttachmentMeta;
  readonly index: number;
  readonly bodyLocal: boolean;
}

const ambiguous = (meta: AttachmentMeta): AttachmentAmbiguousError =>
  new AttachmentAmbiguousError(meta.filename, meta.contentType);

const byContentId = ({ candidates, meta }: SourcePick): SourceAttachment | null => {
  const key = contentIdKey(meta.contentId);
  if (key === null) {
    return null;
  }
  const matches = candidates.filter((candidate) => contentIdKey(candidate.contentId) === key);
  if (matches.length > 1) {
    throw ambiguous(meta);
  }
  return matches[0] ?? null;
};

const sameLayout = ({ candidates, attachments }: SourcePick): boolean =>
  candidates.length === attachments.length &&
  candidates.every((candidate, position) => {
    const stored = attachments[position];
    return stored !== undefined && sameAttachment(candidate, stored);
  });

const positional = (pick: SourcePick): SourceAttachment | null => {
  const candidate = pick.candidates[pick.index];
  if (candidate === undefined || conflictingContentId(candidate, pick.meta)) {
    return null;
  }
  return candidate;
};

const renamedInPlace = (pick: SourcePick): SourceAttachment | null => {
  const aligned = pick.candidates.length === pick.attachments.length;
  return pick.bodyLocal && aligned ? positional(pick) : null;
};

export const pickSourceAttachment = (pick: SourcePick): SourceAttachment | null => {
  const identified = byContentId(pick);
  if (identified !== null) {
    return identified;
  }
  const { candidates, attachments, meta } = pick;
  const namesakes = candidates.filter(
    (candidate) => sameAttachment(candidate, meta) && !conflictingContentId(candidate, meta),
  );
  const storedNamesakes = attachments.filter((attachment) => sameAttachment(attachment, meta));
  const [only] = namesakes;
  if (only !== undefined && namesakes.length === 1 && storedNamesakes.length === 1) {
    return only;
  }
  if (sameLayout(pick) && positional(pick) !== null) {
    return positional(pick);
  }
  if (namesakes.length > 0) {
    throw ambiguous(meta);
  }
  return renamedInPlace(pick);
};
