import { describeError } from '@relay/client';
import type { AgentSourceKind } from '@relay/shared';
import { Button, Icon } from '@relay/ui';
import { useAppContext } from '../../data/hooks/services-context';
import { showToast } from '../../state/toast-store';
import type { AgentOverviewClient } from './agent-overview-client';
import { AgentRunGroups } from './AgentRunGroups';
import { AgentsFailure, AgentsNotice } from './AgentsNotice';
import { AgentSourceStrip } from './AgentSourceStrip';
import { useAgentOverview, useAgentOverviewClient, useRefreshAgents } from './use-agent-overview';

export interface AgentsViewProps {
  readonly source: AgentSourceKind | null;
}

interface AgentOverviewPaneProps extends AgentsViewProps {
  readonly client: AgentOverviewClient;
}

function AgentOverviewPane({ client, source }: AgentOverviewPaneProps) {
  const { now } = useAppContext();
  const { data, error, refetch } = useAgentOverview(client);
  const refresh = useRefreshAgents(client);
  if (data === undefined && error !== null) {
    return (
      <AgentsFailure
        message={describeError(error)}
        onRetry={() => {
          void refetch();
        }}
      />
    );
  }
  if (data === undefined || data.length === 0) {
    return <AgentsNotice title="Načítavam agentov" text="Zisťujem, čo práve beží." />;
  }
  const overview = data.filter((snapshot) => source === null || snapshot.source === source);
  return (
    <>
      <div className="ag-head">
        <AgentSourceStrip overview={overview} />
        <Button
          disabled={refresh.isPending}
          onClick={() => {
            refresh.mutate(undefined, {
              onError: (failure) => {
                showToast(describeError(failure));
              },
            });
          }}
        >
          <Icon name="refresh" size={14} />
          {refresh.isPending ? 'Obnovujem…' : 'Obnoviť'}
        </Button>
      </div>
      <AgentRunGroups overview={overview} now={now?.() ?? new Date()} />
    </>
  );
}

export function AgentsView({ source }: AgentsViewProps) {
  const client = useAgentOverviewClient();
  return (
    <div className="a-list ag-view" role="region" aria-label="Agenti">
      {client === null ? (
        <AgentsNotice
          title="Len v aplikácii pre počítač"
          text="Prehľad agentov v prehliadači nefunguje."
        />
      ) : (
        <AgentOverviewPane client={client} source={source} />
      )}
    </div>
  );
}
