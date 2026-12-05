import { CID_IMAGE_TYPES, cidKey, cidMediaType } from '@relay/client/mail-page';
import type { InlinePart } from '../protocol/mobile-request';

export interface CidCandidate {
  readonly key: string;
  readonly part: InlinePart;
}

export const cidCandidates = (
  parts: readonly InlinePart[],
  referenced: ReadonlySet<string>,
): CidCandidate[] => {
  const seen = new Set<string>();
  return parts.flatMap((part) => {
    const key = cidKey(part.contentId);
    if (
      seen.has(key) ||
      !referenced.has(key) ||
      !CID_IMAGE_TYPES.has(cidMediaType(part.contentType))
    ) {
      return [];
    }
    seen.add(key);
    return [{ key, part }];
  });
};
