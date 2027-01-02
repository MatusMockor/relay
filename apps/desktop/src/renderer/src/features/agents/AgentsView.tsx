import { describeError } from '@relay/client';
import type { AgentRun, AgentSourceKind } from '@relay/shared';
import { useAppContext } from '../../data/hooks/services-context';
import { showToast } from '../../state/toast-store';
import { setUi } from '../../state/ui-store';
import type { AgentOverviewClient } from './agent-overview-client';
import { AgentRunList } from './AgentRunList';
import { AgentsBar } from './AgentsBar';
import { AgentsEmpty } from './AgentsEmpty';
import { AgentsFailure, AgentsHidden, AgentsLoading, AgentsNotice } from './AgentsNotice';
import { AgentNote } from './AgentNote';
import { AgentTrouble, notedSources, troubledSources } from './AgentTrouble';
import { runKeyOf } from './run-key';
import { lastReadLabel } from './run-time';
import { useAgentKeys } from './use-agent-keys';
import { useAgentOverview, useAgentOverviewClient, useRefreshAgents } from './use-agent-overview';
import { useAgentsScreen, useKeepShownRun } from './use-agents-screen';
import { useOpenRun } from './use-open-run';
import { isFirstReadDone, useVisibleAgentSources } from './use-visible-overview';

export interface AgentsViewProps {
  readonly source: AgentSourceKind | null;
}

interface AgentOverviewPaneProps extends AgentsViewProps {
  readonly client: AgentOverviewClient;
  readonly sources: readonly AgentSourceKind[];
}

const selectRun = (run: AgentRun): void => {
  setUi({ agentRunKey: runKeyOf(run) });
};

function AgentOverviewPane({ client, source, sources }: AgentOverviewPaneProps) {
  const now = useAppContext().now?.() ?? new Date();
  const { data, error, refetch } = useAgentOverview(client);
  const refresh = useRefreshAgents(client);
  const openRun = useOpenRun();
  const expected = sources.filter((kind) => source === null || kind === source);
  const screen = useAgentsScreen(data, sources, source);
  const { overview, groups, runs, selected, postponed } = screen;
  useKeepShownRun(screen, source, isFirstReadDone(overview, expected));
  useAgentKeys({ runs, selected, onOpen: openRun });

  const refreshAll = () => {
    refresh.mutate(undefined, {
      onError: (failure) => {
        showToast(describeError(failure));
      },
    });
  };
  const body = () => {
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
    if (expected.length === 0) {
      return <AgentsHidden source={source} />;
    }
    if (runs.length === 0 && postponed.length === 0) {
      return (
        <AgentsEmpty source={source} expected={expected} overview={overview} onRetry={refreshAll} />
      );
    }
    return (
      <AgentRunList
        groups={groups}
        selected={selected}
        postponed={postponed.length}
        now={now}
        onSelect={selectRun}
        onOpen={openRun}
      />
    );
  };

  return (
    <>
      <AgentsBar
        source={source}
        sources={sources}
        lastRead={lastReadLabel(overview, now)}
        refreshing={refresh.isPending}
        onRefresh={refreshAll}
      />
      {troubledSources(overview).map((snapshot) => (
        <AgentTrouble key={snapshot.source} snapshot={snapshot} now={now} />
      ))}
      {notedSources(overview).map((snapshot) => (
        <AgentNote key={snapshot.source} snapshot={snapshot} now={now} client={client} />
      ))}
      {body()}
    </>
  );
}

function AgentsContent({ source }: AgentsViewProps) {
  const client = useAgentOverviewClient();
  const sources = useVisibleAgentSources();
  if (client === null) {
    return (
      <AgentsNotice
        title="Len v aplikácii pre počítač"
        text="Prehľad agentov v prehliadači nefunguje."
      />
    );
  }
  if (sources === null) {
    return <AgentsLoading />;
  }
  if (sources.length === 0) {
    return <AgentsHidden source={null} />;
  }
  return <AgentOverviewPane client={client} source={source} sources={sources} />;
}

export function AgentsView({ source }: AgentsViewProps) {
  return (
    <div className="ag-view" role="region" aria-label="Agenti">
      <AgentsContent source={source} />
    </div>
  );
}
