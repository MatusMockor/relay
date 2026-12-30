import type { ChatClient } from '@relay/client';
import { unwrap } from '@relay/client/local';
import type { RelayBridge, SourceKey } from '@relay/shared';
import { skipToken, useQuery } from '@tanstack/react-query';
import { useAppContext, useServices } from '../../data/hooks/services-context';
import { useHiddenSources } from './use-hidden-sources';

const READ_ELSEWHERE: readonly SourceKey[] = ['discord', 'mail'];

const readStored = async (
  bridge: RelayBridge | null,
  chat: ChatClient | undefined,
): Promise<readonly SourceKey[]> => {
  if (bridge !== null) {
    return unwrap(bridge.invoke('local.sources.setUp'));
  }
  const connections = (await chat?.listConnections()) ?? [];
  return connections.length > 0 ? ['slack'] : [];
};

export const useStoredSources = () => {
  const { bridge } = useAppContext().platform;
  const { chat } = useServices();
  const hidden = useHiddenSources().filter((source) => !READ_ELSEWHERE.includes(source));
  return useQuery({
    queryKey: ['stored-sources', hidden],
    queryFn: hidden.length === 0 ? skipToken : () => readStored(bridge, chat),
    networkMode: 'always',
  });
};
