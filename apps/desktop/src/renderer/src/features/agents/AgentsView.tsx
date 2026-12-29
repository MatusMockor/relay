import { describeError } from '@relay/client';
import { Button, Icon } from '@relay/ui';
import { useAppContext } from '../../data/hooks/services-context';
import { showToast } from '../../state/toast-store';
import type { AgentOverviewClient } from './agent-overview-client';
import { AgentRunGroups } from './AgentRunGroups';
import { AgentsFailure, AgentsNotice } from './AgentsNotice';
import { AgentSourceStrip } from './AgentSourceStrip';
import { useAgentOverview, useAgentOverviewClient, useRefreshAgents } from './use-agent-overview';

function AgentOverviewPane({ client }: { readonly client: AgentOverviewClient }) {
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
  return (
    <>
      <div className="ag-head">
        <AgentSourceStrip overview={data} />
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
      <AgentRunGroups overview={data} now={now?.() ?? new Date()} />
    </>
  );
}

export function AgentsView() {
  const client = useAgentOverviewClient();
  return (
    <div className="a-list ag-view" role="region" aria-label="Agenti">
      {client === null ? (
        <AgentsNotice
          title="Len v aplikácii pre počítač"
          text="Prehľad agentov v prehliadači nefunguje."
        />
      ) : (
        <AgentOverviewPane client={client} />
      )}
    </div>
  );
}
