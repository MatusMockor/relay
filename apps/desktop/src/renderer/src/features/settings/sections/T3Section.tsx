import { T3AddressGuide } from '../../connect/guides/AgentGuides';
import { LauncherSettings } from '../../launcher/settings/LauncherSettings';
import { AgentSourceSection } from '../agents/AgentSourceSection';
import { AgentSourceSettings } from '../agents/AgentSourceSettings';
import { T3ConfigForm } from '../agents/T3ConfigForm';
import { T3SignInSettings } from '../agents/T3SignInSettings';

export function T3Section({ adding }: { readonly adding: boolean }) {
  return (
    <>
      <AgentSourceSection
        source="t3"
        lead="Vlákna z T3 Code na jednom mieste. Prehľad ich len číta, nič v nich nespúšťa ani nemení."
      >
        {(client, { config, signIn }) => (
          <AgentSourceSettings
            client={client}
            source="t3"
            config={config.t3}
            address={({ mcpUrl }) => mcpUrl}
            Form={T3ConfigForm}
            guide={<T3AddressGuide />}
            focusFirst={adding}
          >
            <T3SignInSettings client={client} state={signIn.t3} adding={adding} />
          </AgentSourceSettings>
        )}
      </AgentSourceSection>
      <LauncherSettings />
    </>
  );
}
