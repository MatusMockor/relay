import { useChatConnections } from '@relay/client/react';
import { isSourceVisible, type SourceKey, visibleAgentSources } from '@relay/shared';
import { useSourceVisibility } from '../../data/hooks/use-source-visibility';
import { useSourceConnections } from '../connect/source-connection';
import { useDiscordChecks } from '../discord-checks/use-discord-checks';
import type { SearchSources } from './search-sources';

export const useSearchSources = (): SearchSources => {
  const visibility = useSourceVisibility();
  const states = useSourceConnections();
  const workspaces = useChatConnections().data ?? [];
  const checks = useDiscordChecks();
  const ready = (key: SourceKey): boolean =>
    isSourceVisible(visibility, key) && states[key] === 'connected';
  return {
    mail: ready('mail'),
    chat: workspaces.length > 0,
    discord: ready('discord') || (isSourceVisible(visibility, 'discord') && checks.length > 0),
    agents: visibleAgentSources(visibility).filter(ready),
  };
};
