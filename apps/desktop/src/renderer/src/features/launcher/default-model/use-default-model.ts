import type { LaunchAgentOption, LauncherModelReference } from '@relay/shared';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type { LauncherAccountClient } from '../launcher-client';

export interface DefaultModel {
  readonly value: LauncherModelReference | null;
  readonly loaded: boolean;
  readonly saving: boolean;
  readonly unsaved: boolean;
  readonly save: (agent: LaunchAgentOption) => void;
}

export const useDefaultModel = (
  client: Pick<LauncherAccountClient, 'defaultModel' | 'setDefaultModel'>,
  scope = 'launcher',
): DefaultModel => {
  const queryKey = [scope, 'default-model'];
  const queryClient = useQueryClient();
  const query = useQuery({
    queryKey,
    queryFn: () => client.defaultModel(),
    staleTime: 0,
    networkMode: 'always',
  });
  const save = useMutation({
    networkMode: 'always',
    mutationFn: ({ instanceId, driverKind, model }: LaunchAgentOption) =>
      client.setDefaultModel({ instanceId, driverKind, model }),
    onMutate: () => queryClient.cancelQueries({ queryKey }),
    onSuccess: (model) => {
      queryClient.setQueryData(queryKey, model);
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
