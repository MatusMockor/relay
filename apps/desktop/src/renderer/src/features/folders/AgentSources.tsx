import { AGENT_SOURCE_KEYS, type AgentOverview, type AgentSourceKind } from '@relay/shared';
import { Icon } from '@relay/ui';
import { AGENTS, agentsFolder } from '../../state/folders';
import type { AgentOverviewClient } from '../agents/agent-overview-client';
import { useWithoutPostponed } from '../agents/postponed/use-postponed';
import { useAgentOverview, useVisibleAgentClient } from '../agents/use-agent-overview';
import { SourceLogo } from '../connect/SourceLogo';
import { selectFolder } from '../mail/navigation';
import { SOURCE_LABEL } from '../sources/source-names';
import { AGENTS_LABEL } from '../sources/use-source-title';
import { agentStatusOf } from './agent-status';
import { SetupRow } from './SetupRow';
import { SidebarRow } from './SidebarRow';
import { SidebarSection } from './SidebarSection';
import { useFolderOn } from './use-folder-on';
import type { SourceMenu } from './use-source-menu';
import type { SourceStates } from './use-source-states';

export interface AgentSourcesProps {
  readonly states: SourceStates;
  readonly menu: SourceMenu;
}

interface AgentRowProps {
  readonly source: AgentSourceKind;
  readonly overview: AgentOverview;
  readonly menu: SourceMenu;
}

const NO_RUNS: AgentOverview = [];

function AllAgentsRow() {
  return (
    <SidebarRow
      icon={<Icon name="robot" size={18} strokeWidth={1.4} />}
      label="Všetci agenti"
      on={useFolderOn(AGENTS)}
      onOpen={() => {
        selectFolder(AGENTS);
      }}
    />
  );
}

function AgentRow({ source, overview, menu }: AgentRowProps) {
  const folder = agentsFolder(source);
  const label = SOURCE_LABEL[source];
  const status = agentStatusOf(overview, source);
  return (
    <SidebarRow
      icon={<SourceLogo source={source} />}
      label={label}
      title={status === null ? label : `${label} - ${status.full}`}
      on={useFolderOn(folder)}
      tail={
        status === null ? null : (
          <span className={`src-state ${status.tone}`}>
            <i aria-hidden="true" />
            {status.short}
          </span>
        )
      }
      onOpen={() => {
        selectFolder(folder);
      }}
      onMenu={menu(source)}
    />
  );
}

function AgentRows({
  states,
  menu,
  overview,
}: AgentSourcesProps & { readonly overview: AgentOverview }) {
  const connected = AGENT_SOURCE_KEYS.some((source) => states[source] === 'connected');
  return (
    <SidebarSection Heading="h5" title={AGENTS_LABEL} collapseKey="sec:agents">
      {connected ? <AllAgentsRow /> : null}
      {AGENT_SOURCE_KEYS.map((source) => {
        const state = states[source];
        if (state === 'hidden') {
          return null;
        }
        return state === 'connected' ? (
          <AgentRow key={source} source={source} overview={overview} menu={menu} />
        ) : (
          <SetupRow key={source} source={source} state={state} menu={menu} />
        );
      })}
    </SidebarSection>
  );
}

function LiveAgentRows({
  client,
  ...rows
}: AgentSourcesProps & { readonly client: AgentOverviewClient }) {
  const { data = NO_RUNS } = useAgentOverview(client);
  return <AgentRows {...rows} overview={useWithoutPostponed(data)} />;
}

export function AgentSources(props: AgentSourcesProps) {
  const client = useVisibleAgentClient();
  if (AGENT_SOURCE_KEYS.every((source) => props.states[source] === 'hidden')) {
    return null;
  }
  return client === null ? (
    <AgentRows {...props} overview={NO_RUNS} />
  ) : (
    <LiveAgentRows {...props} client={client} />
  );
}
