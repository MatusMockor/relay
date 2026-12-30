import { AGENT_SOURCE_KEYS } from '@relay/shared';
import { useAgentOverviewEnabled } from '../../../data/hooks/use-source-visibility';
import { useAgentOverviewClient } from '../../agents/use-agent-overview';
import { LauncherSettings } from '../../launcher/settings/LauncherSettings';
import { AgentSourcesSettings } from '../agents/AgentSourcesSettings';
import { SectionHeader } from '../SectionHeader';
import { SourceOff } from '../SourceOff';

export function AgentsSection() {
  const client = useAgentOverviewClient();
  const enabled = useAgentOverviewEnabled();
  if (client === null) {
    return (
      <SectionHeader title="Agenti">
        Prehľad agentov funguje len v aplikácii Relay pre počítač.
      </SectionHeader>
    );
  }
  if (!enabled) {
    return <SourceOff title="Agenti" sources={AGENT_SOURCE_KEYS} />;
  }
  return (
    <>
      <SectionHeader title="Agenti">
        Čo práve robia agenti v T3 Code, Hermese a Paperclipe. Prehľad z nich len číta, nič v nich
        nespúšťa ani nemení.
      </SectionHeader>
      <AgentSourcesSettings client={client} />
      <LauncherSettings />
    </>
  );
}
