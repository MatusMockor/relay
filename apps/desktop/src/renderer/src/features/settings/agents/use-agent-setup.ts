import { describeError } from '@relay/client';
import type { AgentOverviewSetup } from '@relay/shared';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useCallback, useEffect, useRef, useState } from 'react';
import { AGENT_SETUP_QUERY } from '../../agents/agent-overview-cache';
import type { AgentOverviewClient } from '../../agents/agent-overview-client';

export const useAgentSetup = (client: AgentOverviewClient) => {
  const queryClient = useQueryClient();
  useEffect(
    () =>
      client.follow(() => {
        void queryClient.invalidateQueries({ queryKey: AGENT_SETUP_QUERY });
      }),
    [client, queryClient],
  );
  return useQuery({
    queryKey: AGENT_SETUP_QUERY,
    queryFn: () => client.setup(),
    staleTime: 0,
    networkMode: 'always',
  });
};

export interface SetupAction {
  readonly pending: boolean;
  readonly failure: string | null;
  readonly run: (action: () => Promise<AgentOverviewSetup>) => Promise<boolean>;
}

export const useSetupAction = (): SetupAction => {
  const queryClient = useQueryClient();
  const latest = useRef(0);
  const [pending, setPending] = useState(false);
  const [failure, setFailure] = useState<string | null>(null);
  const run = useCallback(
    async (action: () => Promise<AgentOverviewSetup>): Promise<boolean> => {
      latest.current += 1;
      const turn = latest.current;
      setPending(true);
      setFailure(null);
      try {
        queryClient.setQueryData(AGENT_SETUP_QUERY, await action());
        return true;
      } catch (error) {
        if (turn === latest.current) {
          setFailure(describeError(error));
        }
        return false;
      } finally {
        if (turn === latest.current) {
          setPending(false);
        }
      }
    },
    [queryClient],
  );
  return { pending, failure, run };
};
