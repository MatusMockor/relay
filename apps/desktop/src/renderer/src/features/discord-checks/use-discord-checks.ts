import type { DiscordCheck } from '@relay/shared';
import { skipToken, useQuery, useQueryClient } from '@tanstack/react-query';
import { useEffect, useMemo } from 'react';
import { useAppContext } from '../../data/hooks/services-context';
import { useSourceVisible } from '../../data/hooks/use-source-visibility';
import { createSharedLease } from '../../lib/shared-lease';
import { createDiscordCheckClient, type DiscordCheckClient } from './discord-check-client';

export const DISCORD_CHECKS_QUERY = ['discord-checks'] as const;

const holdChanges = createSharedLease();

const NO_CHECKS: readonly DiscordCheck[] = [];

export interface DiscordCheckList {
  readonly checks: readonly DiscordCheck[];
  readonly error: Error | null;
  readonly retry: () => void;
}

const useVisibleCheckClient = (): DiscordCheckClient | null => {
  const { bridge } = useAppContext().platform;
  const visible = useSourceVisible('discord');
  return useMemo(
    () => (bridge === null || !visible ? null : createDiscordCheckClient(bridge)),
    [bridge, visible],
  );
};

const useCheckQuery = (client: DiscordCheckClient | null) =>
  useQuery({
    queryKey: DISCORD_CHECKS_QUERY,
    queryFn: client === null ? skipToken : () => client.list(),
    staleTime: 0,
    networkMode: 'always',
  });

export const useStoredDiscordChecks = () => {
  const client = useVisibleCheckClient();
  return { asked: client !== null, answer: useCheckQuery(client) };
};

export const useDiscordCheckList = (): DiscordCheckList => {
  const client = useVisibleCheckClient();
  const queryClient = useQueryClient();
  useEffect(() => {
    if (client === null) {
      return undefined;
    }
    const refresh = (): void => {
      void queryClient.invalidateQueries({ queryKey: DISCORD_CHECKS_QUERY });
    };
    return holdChanges(queryClient, (onClosed) => client.follow(refresh, onClosed));
  }, [client, queryClient]);
  const { data, error, refetch } = useCheckQuery(client);
  return {
    checks: client === null ? NO_CHECKS : (data ?? NO_CHECKS),
    error: client === null ? null : error,
    retry: () => {
      void refetch();
    },
  };
};

export const useDiscordChecks = (): readonly DiscordCheck[] => useDiscordCheckList().checks;
