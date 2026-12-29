import type { LaunchAgentOption, LauncherModelReference } from '@relay/shared';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type { LauncherClient } from '../launcher-client';

const DEFAULT_MODEL_QUERY = ['launcher', 'default-model'] as const;

export interface DefaultModel {
  readonly value: LauncherModelReference | null;
  readonly loaded: boolean;
  readonly saving: boolean;
  readonly unsaved: boolean;
  readonly save: (agent: LaunchAgentOption) => void;
}

export const useDefaultModel = (client: LauncherClient): DefaultModel => {
  const queryClient = useQueryClient();
  const query = useQuery({
    queryKey: DEFAULT_MODEL_QUERY,
    queryFn: () => client.defaultModel(),
    staleTime: 0,
    networkMode: 'always',
  });
  const save = useMutation({
    networkMode: 'always',
    mutationFn: ({ instanceId, driverKind, model }: LaunchAgentOption) =>
      client.setDefaultModel({ instanceId, driverKind, model }),
    onMutate: () => queryClient.cancelQueries({ queryKey: DEFAULT_MODEL_QUERY }),
    onSuccess: (model) => {
      queryClient.setQueryData(DEFAULT_MODEL_QUERY, model);
    },
  });
  return {
    value: query.data ?? null,
    loaded: query.isSuccess,
    saving: save.isPending,
    unsaved: save.isError,
    save: (agent) => {
      save.mutate(agent);
    },
  };
};
