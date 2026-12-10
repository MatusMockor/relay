import { deleteForeverFailureOf } from '@relay/client/mobile';
import { type DeleteForever, useDeleteForever } from '@relay/client/react';
import { useQueryClient } from '@tanstack/react-query';
import { useAppServices } from '../../app/app-services';
import { appToasts } from '../../ui/toasts';
import { dropThreadFromSearchSessions } from '../search/search-session-drops';
import { appCompletions } from '../tasks/completions';

export const useAppDeleteForever = (): DeleteForever => {
  const { sends } = useAppServices();
  const queryClient = useQueryClient();
  return useDeleteForever({
    toasts: appToasts,
    busy: appCompletions.isBusy,
    describeFailure: (error) => {
      sends.log(`Deleting forever failed: ${String(error)}`);
      return deleteForeverFailureOf(error);
    },
    gone: (threadId) => {
      dropThreadFromSearchSessions(queryClient, threadId);
    },
  });
};
