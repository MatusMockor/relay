import { Button } from '@relay/ui';
import type { AgentOverviewClient } from '../../agents/agent-overview-client';
import { SettingRow } from '../SettingRow';
import { useSetupAction } from './use-agent-setup';

export function HermesSignInRow({ client }: { readonly client: AgentOverviewClient }) {
  const { pending, failure, run } = useSetupAction();
  const waiting = pending ? 'Dokonči prihlásenie v prehliadači.' : 'Prihlásiš sa v prehliadači.';
  return (
    <SettingRow title="Prihlásenie" description={failure ?? waiting}>
      <Button
        variant="primary"
        aria-label="Prihlásiť Hermes"
        onClick={() => {
          void run(() => client.signIn({ source: 'hermes' }));
        }}
      >
        {pending ? 'Otvoriť znova' : 'Prihlásiť'}
      </Button>
    </SettingRow>
  );
}
