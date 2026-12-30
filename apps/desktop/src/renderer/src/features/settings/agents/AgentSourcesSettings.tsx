import { describeError } from '@relay/client';
import { Button } from '@relay/ui';
import type { AgentOverviewClient } from '../../agents/agent-overview-client';
import { SettingRow } from '../SettingRow';
import { AgentSourceSettings } from './AgentSourceSettings';
import { HermesConfigForm } from './HermesConfigForm';
import { HermesSignInRow } from './HermesSignInRow';
import { describePaperclip } from './paperclip-form';
import { PaperclipConfigForm } from './PaperclipConfigForm';
import { SignedInRow } from './SignedInRow';
import { T3ConfigForm } from './T3ConfigForm';
import { T3SignInForm } from './T3SignInForm';
import { useAgentSetup } from './use-agent-setup';

export function AgentSourcesSettings({ client }: { readonly client: AgentOverviewClient }) {
  const { data, error, refetch } = useAgentSetup(client);
  if (data === undefined) {
    return error === null ? null : (
      <SettingRow title="Nastavenie sa nepodarilo načítať" description={describeError(error)}>
        <Button
          onClick={() => {
            void refetch();
          }}
        >
          Skúsiť znova
        </Button>
      </SettingRow>
    );
  }
  const { config, signIn } = data;
  return (
    <>
      <AgentSourceSettings
        client={client}
        source="t3"
        config={config.t3}
        address={({ mcpUrl }) => mcpUrl}
        Form={T3ConfigForm}
      >
        {signIn.t3.status === 'signedIn' ? (
          <SignedInRow client={client} source="t3" state={signIn.t3} />
        ) : (
          <T3SignInForm client={client} expired={signIn.t3.status === 'expired'} />
        )}
      </AgentSourceSettings>
      <AgentSourceSettings
        client={client}
        source="hermes"
        config={config.hermes}
        address={({ baseUrl }) => baseUrl}
        Form={HermesConfigForm}
      >
        {signIn.hermes.status === 'signedIn' ? (
          <SignedInRow client={client} source="hermes" state={signIn.hermes} />
        ) : (
          <HermesSignInRow client={client} expired={signIn.hermes.status === 'expired'} />
        )}
      </AgentSourceSettings>
      <AgentSourceSettings
        client={client}
        source="paperclip"
        config={config.paperclip}
        address={describePaperclip}
        Form={PaperclipConfigForm}
      />
    </>
  );
}
