import type { LauncherEarlier, LauncherOutcome } from '@relay/shared';
import { skipToken, useQuery, useQueryClient } from '@tanstack/react-query';
import type { LauncherClient } from '../launcher-client';
import { ONCE } from '../source/use-launcher-draft';

export interface EarlierLaunch {
  readonly checking: boolean;
  readonly checked: boolean;
  readonly error: unknown;
  readonly unsettled: boolean;
  readonly runningUrl: string | null;
  readonly verify: () => void;
  readonly markUnsettled: (draftId: string, outcome: LauncherOutcome) => void;
}

const earlierKey = (draftId: string | null) => ['launcher', 'earlier', draftId] as const;

export const useEarlierLaunch = (client: LauncherClient, draftId: string | null): EarlierLaunch => {
  const queryClient = useQueryClient();
  const query = useQuery({
    ...ONCE,
    queryKey: earlierKey(draftId),
    queryFn: draftId === null ? skipToken : () => client.reconcile(draftId),
  });
  const outcome = query.data?.outcome ?? null;
  return {
    checking: query.isFetching,
    checked: query.isSuccess,
    error: query.error,
    unsettled: outcome?.status === 'failed',
    runningUrl: outcome?.status === 'started' ? outcome.url : null,
    verify: () => {
      void query.refetch();
    },
    markUnsettled: (id, unsettled) => {
      queryClient.setQueryData<LauncherEarlier>(earlierKey(id), { outcome: unsettled });
    },
  };
};
