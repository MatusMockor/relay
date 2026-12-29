import { describeError } from '@relay/client';
import { Switch } from '@relay/ui';
import { showToast } from '../../../state/toast-store';
import { useAgentFeature } from '../../agents/use-agent-feature';
import { useAgentOverviewClient } from '../../agents/use-agent-overview';
import { AgentSourcesSettings } from '../agents/AgentSourcesSettings';
import { LauncherSettings } from '../../launcher/settings/LauncherSettings';
import { SectionHeader } from '../SectionHeader';
import { SettingRow } from '../SettingRow';

export function AgentsSection() {
  const client = useAgentOverviewClient();
  const { enabled, loaded, save } = useAgentFeature();
  if (client === null) {
    return (
      <SectionHeader title="Agenti">
        Prehľad agentov funguje len v aplikácii Relay pre počítač.
      </SectionHeader>
    );
  }
  return (
    <>
      <SectionHeader title="Agenti">
        Čo práve robia agenti v T3 Code, Hermese a Paperclipe. Prehľad z nich len číta, nič v nich
        nespúšťa ani nemení.
      </SectionHeader>
      <SettingRow title="Prehľad agentov" description="Platí len pre toto zariadenie.">
        <Switch
          label="Prehľad agentov"
          checked={enabled}
          disabled={!loaded || save.isPending}
          onChange={(next) => {
            save.mutate(next, {
              onError: (error) => {
                showToast(describeError(error));
              },
            });
          }}
        />
      </SettingRow>
      {enabled ? <AgentSourcesSettings client={client} /> : null}
      <LauncherSettings />
    </>
  );
}
