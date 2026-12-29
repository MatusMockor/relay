import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useEffect, useMemo } from 'react';
import { useAppContext } from '../../data/hooks/services-context';
import { createDiscordLaunchClient, type DiscordLaunchClient } from './discord-launch-client';

export const DISCORD_LAUNCH_SCOPE = 'discord-launch';

const MODELS = 'models';

export const useDiscordLaunchClient = (): DiscordLaunchClient | null => {
  const { bridge } = useAppContext().platform;
  return useMemo(() => (bridge === null ? null : createDiscordLaunchClient(bridge)), [bridge]);
};

export const useDiscordLaunchState = (client: DiscordLaunchClient) => {
  const queryClient = useQueryClient();
  useEffect(
    () =>
      client.follow(() => {
        void queryClient.invalidateQueries({
          queryKey: [DISCORD_LAUNCH_SCOPE],
          predicate: ({ queryKey }) => queryKey[1] !== MODELS,
        });
      }),
    [client, queryClient],
  );
  return useQuery({
    queryKey: [DISCORD_LAUNCH_SCOPE, 'state'],
    queryFn: () => client.state(),
    staleTime: 0,
    networkMode: 'always',
  });
};
