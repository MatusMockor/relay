import { useAppContext } from '../../data/hooks/services-context';
import { useUiStore } from '../../state/ui-store';
import { AgentConnections } from './AgentConnections';
import { AgentRunSummary } from './AgentRunSummary';
import { agentsScreen } from './agents-screen';
import { outdatedSince } from './outdated-runs';
import { useAgentOverviewQuery, useVisibleAgentClient } from './use-agent-overview';
import { useOpenRun } from './use-open-run';
import { shownSnapshots, useVisibleAgentSources } from './use-visible-overview';

export function AgentRunDetail() {
  const now = useAppContext().now?.() ?? new Date();
  const folder = useUiStore((state) => state.folder);
  const selectedKey = useUiStore((state) => state.agentRunKey);
  const client = useVisibleAgentClient();
  const { data, isError } = useAgentOverviewQuery(client);
  const sources = useVisibleAgentSources() ?? [];
  const openRun = useOpenRun();
  const source = folder.kind === 'agents' ? folder.source : null;
  const overview = shownSnapshots(data ?? [], sources, null);
  const { selected } = agentsScreen(shownSnapshots(overview, sources, source), selectedKey);
  return (
    <div className="ag-detail">
      {selected === null ? (
        <p className="ag-none">Keď tu bude úloha, uvidíš jej detail.</p>
      ) : (
        <AgentRunSummary
          run={selected}
          outdatedSince={outdatedSince(overview, selected.source)}
          now={now}
          onOpen={openRun}
        />
      )}
      {client === null ? null : (
        <AgentConnections sources={sources} overview={overview} failed={isError} />
      )}
    </div>
  );
}
