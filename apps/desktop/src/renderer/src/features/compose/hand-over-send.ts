import type { DraftId } from '@relay/shared';
import { holdUnsavedWork, type UnsavedText } from '../../state/unsaved-work';
import type { ComposeDraft } from './use-compose-draft';

export const handOverSend = (
  draft: ComposeDraft,
  text: () => UnsavedText,
  queue: (draftId: DraftId | null) => void,
): void => {
  const release = holdUnsavedWork({
    id: crypto.randomUUID(),
    text,
    save: ({ content }) => draft.save(content),
  });
  draft.whenSettled((draftId) => {
    queue(draftId);
    release();
  });
};
