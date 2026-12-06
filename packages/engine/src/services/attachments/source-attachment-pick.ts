import type { AttachmentMeta } from '@relay/shared/domain';
import { AttachmentAmbiguousError } from '../../errors';
import type { SourceAttachmentMeta } from '../../model/attachment';
import { conflictingContentId, contentIdKey, sameAttachment } from './remote-attachment-pick';

export interface SourcePick {
  readonly candidates: readonly SourceAttachmentMeta[];
  readonly attachments: readonly AttachmentMeta[];
  readonly meta: AttachmentMeta;
  readonly index: number;
  readonly bodyLocal: boolean;
}

const ambiguous = (meta: AttachmentMeta): AttachmentAmbiguousError =>
  new AttachmentAmbiguousError(meta.filename, meta.contentType);

const positionsWhere = (
  candidates: readonly SourceAttachmentMeta[],
  matches: (candidate: SourceAttachmentMeta) => boolean,
): number[] => candidates.flatMap((candidate, position) => (matches(candidate) ? [position] : []));

const byContentId = ({ candidates, meta }: SourcePick): number | null => {
  const key = contentIdKey(meta.contentId);
  if (key === null) {
    return null;
  }
  const matches = positionsWhere(
    candidates,
    (candidate) => contentIdKey(candidate.contentId) === key,
  );
  if (matches.length > 1) {
    throw ambiguous(meta);
  }
  return matches[0] ?? null;
};

const sameLayout = ({ candidates, attachments, bodyLocal }: SourcePick): boolean =>
  bodyLocal &&
  candidates.length === attachments.length &&
  candidates.every((candidate, position) => {
    const stored = attachments[position];
    return stored !== undefined && sameAttachment(candidate, stored);
  });

const positional = (pick: SourcePick): number | null => {
  const candidate = pick.candidates[pick.index];
  if (candidate === undefined || conflictingContentId(candidate, pick.meta)) {
    return null;
  }
  return pick.index;
};

const renamedInPlace = (pick: SourcePick): number | null => {
  const aligned = pick.candidates.length === pick.attachments.length;
  return pick.bodyLocal && aligned ? positional(pick) : null;
};

export const pickSourcePosition = (pick: SourcePick): number | null => {
  const identified = byContentId(pick);
  if (identified !== null) {
    return identified;
  }
  const { candidates, attachments, meta } = pick;
  const namesakes = positionsWhere(
    candidates,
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
