import type { AgentWorkRef } from '@relay/shared';
import { AgentsHidden, AgentsNotice } from '../agents/AgentsNotice';
import { useVisibleAgentSources } from '../agents/use-visible-overview';
import { MessengerLoading } from '../messenger/MessengerState';
import { OpenedWorkView } from './OpenedWorkView';
import { useAgentWorkClient } from './use-agent-work-client';

export interface AgentWorkViewProps {
  readonly work: AgentWorkRef;
}

export function AgentWorkView({ work }: AgentWorkViewProps) {
  const client = useAgentWorkClient();
  const sources = useVisibleAgentSources();
  if (client === null) {
    return (
      <AgentsNotice
        title="Len v aplikácii pre počítač"
        text="Práca s agentmi v prehliadači nefunguje."
      />
    );
  }
  if (sources === null) {
    return <MessengerLoading label="Načítavam…" />;
  }
  return sources.includes(work.source) ? (
    <OpenedWorkView work={work} client={client} />
  ) : (
    <AgentsHidden source={work.source} />
  );
}
