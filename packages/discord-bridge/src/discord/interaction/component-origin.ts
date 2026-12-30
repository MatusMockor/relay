import type { LaunchDraft } from '../draft/launch-draft';
import type { ComponentClick } from './interaction-schema';

export type OriginRefusal = 'public-message' | 'foreign-channel';

export const refuseOrigin = (
  { isPrivate, channelId }: ComponentClick,
  draft: LaunchDraft | null,
): OriginRefusal | null => {
  if (!isPrivate) {
    return 'public-message';
  }
  if (draft !== null && draft.container.containerId !== channelId) {
    return 'foreign-channel';
  }
  return null;
};
