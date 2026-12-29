import { queryKeys } from '@relay/client/react';
import type { Draft, DraftContent, DraftId } from '@relay/shared';
import type { QueryClient } from '@tanstack/react-query';
import type { UnsavedText } from './unsaved-work';

export const writtenText = (
  queryClient: QueryClient,
  content: DraftContent,
  draftId: string | null,
): UnsavedText => ({
  content,
  draftId: draftId as DraftId | null,
  draftUpdatedAt:
    queryClient.getQueryData<Draft[]>(queryKeys.drafts())?.find(({ id }) => id === draftId)
      ?.updatedAt ?? null,
  stage: 'writing',
  messageIdHeader: null,
});

export const rememberDraft = (queryClient: QueryClient, draft: Draft): DraftId => {
  queryClient.setQueryData<Draft[]>(queryKeys.drafts(), (list) =>
    list === undefined ? list : [draft, ...list.filter(({ id }) => id !== draft.id)],
  );
  return draft.id;
};
