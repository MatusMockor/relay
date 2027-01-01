import type {
  LauncherChoice,
  LauncherFailure,
  LauncherOptions,
  LaunchMachineCertainty,
  LaunchMachineOption,
} from '@relay/shared';
import { skipToken, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type { LauncherClient } from '../launcher-client';
import { ONCE } from '../source/use-launcher-draft';
import type { Wishes } from './wishes';

const NO_WISHES: Wishes = [];

export type OptionsLoader = () => Promise<LauncherOptions>;

export interface Machines {
  readonly list: readonly LaunchMachineOption[];
  readonly certainty: LaunchMachineCertainty | null;
  readonly preferred: LauncherChoice | null;
  readonly wishes: Wishes;
  readonly loading: boolean;
  readonly refreshing: boolean;
  readonly error: unknown;
  readonly failure: LauncherFailure | null;
  readonly refresh: () => void;
  readonly reload: () => void;
}

export const useMachines = (
  client: LauncherClient,
  openingId: number,
  loadOptions: OptionsLoader | null,
): Machines => {
  const queryClient = useQueryClient();
  const queryKey = ['launcher', 'options', openingId] as const;
  const options = useQuery({
    ...ONCE,
    queryKey,
    queryFn: loadOptions ?? skipToken,
  });
  const refresh = useMutation({
    networkMode: 'always',
    mutationFn: () => client.refreshMachines(),
    onSuccess: (report) => {
      if (report.status === 'failed') {
        return;
      }
      queryClient.setQueryData<LauncherOptions>(queryKey, (known) =>
        known?.status === 'ready' ? { ...known, ...report } : known,
      );
    },
  });
  const ready = options.data?.status === 'ready' ? options.data : null;
  const failures = [refresh.data, options.data];
  return {
    list: ready?.machines ?? [],
    certainty: ready?.certainty ?? null,
    preferred: ready?.preferred ?? null,
    wishes: ready?.wishes ?? NO_WISHES,
    loading: options.isPending || options.isFetching,
    refreshing: refresh.isPending,
    error: options.error ?? refresh.error,
    failure: failures.find((answer) => answer?.status === 'failed') ?? null,
    refresh: () => {
      refresh.mutate();
    },
    reload: () => {
      refresh.reset();
      void options.refetch();
    },
  };
};
