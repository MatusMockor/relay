import { describeError } from '@relay/client';
import { queryKeys, useClient, useUserSettings } from '@relay/client/react';
import type { AiModelCatalogEntries, AiRunnerModels } from '@relay/shared';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useAppContext, useServices } from '../../../data/hooks/services-context';
import { showToast } from '../../../state/toast-store';
import { refreshNote } from './refresh-note';

const STALE_AFTER_MS = 5 * 60_000;
const NO_MODELS: AiModelCatalogEntries = [];

const useModelPlace = () => {
  const client = useClient();
  const { platform } = useAppContext();
  const synced = useServices().mode === 'synced';
  const location = useUserSettings().data?.ai.location;
  const onDevice = synced && location === 'local';
  return {
    known: !synced || location !== undefined,
    queryKey: onDevice ? queryKeys.localAiModels() : queryKeys.aiModels(),
    list: () => (onDevice ? platform.listLocalModels() : client.listAiModels()),
    refresh: () => (onDevice ? platform.refreshLocalModels() : client.refreshAiModels()),
  };
};

export const useAiModels = (): AiModelCatalogEntries => {
  const place = useModelPlace();
  const query = useQuery({
    queryKey: place.queryKey,
    queryFn: place.list,
    enabled: place.known,
    staleTime: STALE_AFTER_MS,
  });
  return query.data ?? NO_MODELS;
};

export const useRefreshAiModels = () => {
  const { queryKey, refresh } = useModelPlace();
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async () => {
      await queryClient.cancelQueries({ queryKey, exact: true });
      return { queryKey, models: await refresh() };
    },
    onSuccess: ({ queryKey, models }) => {
      const previous = queryClient.getQueryData<AiRunnerModels[]>(queryKey) ?? NO_MODELS;
      queryClient.setQueryData(queryKey, models);
      showToast(refreshNote(previous, models));
    },
    onError: (error) => {
      showToast(describeError(error));
    },
  });
};
