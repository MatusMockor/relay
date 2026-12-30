import { useAppContext } from '../../data/hooks/services-context';
import { useUiStore } from '../../state/ui-store';
import { AgentConnections } from './AgentConnections';
import { AgentRunSummary } from './AgentRunSummary';
import { useAgentOverviewQuery, useVisibleAgentClient } from './use-agent-overview';
import { useAgentsScreen } from './use-agents-screen';
import { useOpenRun } from './use-open-run';
import { snapshotsOf, useVisibleAgentSources } from './use-visible-overview';

export function AgentRunDetail() {
  const now = useAppContext().now?.() ?? new Date();
  const folder = useUiStore((state) => state.folder);
  const client = useVisibleAgentClient();
  const { data, isError } = useAgentOverviewQuery(client);
  const sources = useVisibleAgentSources() ?? [];
  const openRun = useOpenRun();
  const source = folder.kind === 'agents' ? folder.source : null;
  const overview = snapshotsOf(data ?? [], sources);
  const { selected } = useAgentsScreen(data, sources, source);
  return (
    <div className="ag-detail">
      {selected === null ? (
        <p className="ag-none">Keď tu bude úloha, uvidíš jej detail.</p>
      ) : (
        <AgentRunSummary run={selected} now={now} onOpen={openRun} />
      )}
      {client === null ? null : (
        <AgentConnections sources={sources} overview={overview} failed={isError} />
      )}
    </div>
  );
}
