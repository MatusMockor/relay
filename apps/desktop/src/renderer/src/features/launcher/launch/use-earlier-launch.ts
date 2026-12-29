import type { LauncherEarlier } from '@relay/shared';
import { skipToken, useQuery, useQueryClient } from '@tanstack/react-query';
import type { LauncherClient } from '../launcher-client';
import { ONCE } from '../source/use-launcher-draft';

export interface EarlierLaunch {
  readonly checking: boolean;
  readonly checked: boolean;
  readonly error: unknown;
  readonly unsettled: boolean;
  readonly started: LauncherEarlier['started'];
  readonly verify: () => void;
  readonly learn: (draftId: string, earlier: Partial<LauncherEarlier>) => void;
}

const NOTHING: LauncherEarlier = { started: null, unsettled: null };

const earlierKey = (draftId: string | null) => ['launcher', 'earlier', draftId] as const;

export const useEarlierLaunch = (client: LauncherClient, draftId: string | null): EarlierLaunch => {
  const queryClient = useQueryClient();
  const query = useQuery({
    ...ONCE,
    queryKey: earlierKey(draftId),
    queryFn: draftId === null ? skipToken : () => client.reconcile(draftId),
  });
  const { started, unsettled } = query.data ?? NOTHING;
  return {
    checking: query.isFetching,
    checked: query.isSuccess,
    error: query.error,
    unsettled: unsettled !== null,
    started,
    verify: () => {
      void query.refetch();
    },
    learn: (id, earlier) => {
      queryClient.setQueryData<LauncherEarlier>(earlierKey(id), (known = NOTHING) => ({
        ...known,
        ...earlier,
      }));
    },
  };
};
