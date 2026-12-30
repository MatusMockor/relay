import type { AgentOverview, AgentOverviewEvent } from '@relay/shared';
import { useQueryClient } from '@tanstack/react-query';
import { useEffect } from 'react';
import { createSharedLease } from '../../lib/shared-lease';
import {
  AGENT_OVERVIEW_QUERY,
  AGENT_SETUP_QUERY,
  applyOverviewEvent,
} from './agent-overview-cache';
import type { AgentOverviewClient } from './agent-overview-client';
import { usePageVisible } from './use-page-visible';

const holdView = createSharedLease();
const holdEvents = createSharedLease();

export const useAgentStream = (client: AgentOverviewClient | null): void => {
  const queryClient = useQueryClient();
  const visible = usePageVisible();
  useEffect(() => {
    if (client === null) {
      return undefined;
    }
    const apply = (event: AgentOverviewEvent): void => {
      queryClient.setQueryData<AgentOverview>(AGENT_OVERVIEW_QUERY, (current) =>
        applyOverviewEvent(current, event),
      );
      void queryClient.invalidateQueries({ queryKey: AGENT_SETUP_QUERY });
    };
    return visible
      ? holdView(queryClient, (onClosed) => client.watch(apply, onClosed))
      : holdEvents(queryClient, (onClosed) => client.follow(apply, onClosed));
  }, [client, queryClient, visible]);
};
