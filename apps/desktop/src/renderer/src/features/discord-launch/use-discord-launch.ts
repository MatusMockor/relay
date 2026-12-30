import { skipToken, useQuery, useQueryClient } from '@tanstack/react-query';
import { useCallback, useEffect, useMemo } from 'react';
import { useAppContext } from '../../data/hooks/services-context';
import { createDiscordLaunchClient, type DiscordLaunchClient } from './discord-launch-client';

export const DISCORD_LAUNCH_SCOPE = 'discord-launch';

const MODELS = 'models';

export const useDiscordLaunchClient = (): DiscordLaunchClient | null => {
  const { bridge } = useAppContext().platform;
  return useMemo(() => (bridge === null ? null : createDiscordLaunchClient(bridge)), [bridge]);
};

export const useDiscordLaunchRefresh = (): (() => void) => {
  const queryClient = useQueryClient();
  return useCallback(() => {
    void queryClient.invalidateQueries({
      queryKey: [DISCORD_LAUNCH_SCOPE],
      predicate: ({ queryKey }) => queryKey[1] !== MODELS,
    });
  }, [queryClient]);
};

export const useDiscordLaunchStateQuery = (client: DiscordLaunchClient | null, staleTime = 0) =>
  useQuery({
    queryKey: [DISCORD_LAUNCH_SCOPE, 'state'],
    queryFn: client === null ? skipToken : () => client.state(),
    staleTime,
    networkMode: 'always',
  });

export const useDiscordLaunchState = (client: DiscordLaunchClient) => {
  const refresh = useDiscordLaunchRefresh();
  useEffect(() => client.follow(refresh), [client, refresh]);
  return useDiscordLaunchStateQuery(client);
};
