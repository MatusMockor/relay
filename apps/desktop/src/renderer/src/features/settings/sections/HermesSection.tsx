import { HermesGuide } from '../../connect/guides/AgentGuides';
import { AgentSourceSection } from '../agents/AgentSourceSection';
import { AgentSourceSettings } from '../agents/AgentSourceSettings';
import { HermesConfigForm } from '../agents/HermesConfigForm';
import { HermesSignInRow } from '../agents/HermesSignInRow';
import { SignedInRow } from '../agents/SignedInRow';

export function HermesSection({ adding }: { readonly adding: boolean }) {
  return (
    <AgentSourceSection
      source="hermes"
      lead="Relácie z Hermesa a to, či čakajú na teba. Relay ich len číta."
    >
      {(client, { config, signIn }) => (
        <AgentSourceSettings
          client={client}
          source="hermes"
          config={config.hermes}
          address={({ baseUrl }) => baseUrl}
          Form={HermesConfigForm}
          guide={<HermesGuide />}
          focusFirst={adding}
        >
          {signIn.hermes.status === 'signedIn' ? (
            <SignedInRow client={client} source="hermes" state={signIn.hermes} />
          ) : (
            <HermesSignInRow
              client={client}
              expired={signIn.hermes.status === 'expired'}
              focusFirst={adding}
            />
          )}
        </AgentSourceSettings>
      )}
    </AgentSourceSection>
  );
}
