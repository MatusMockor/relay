import { Button } from '@relay/ui';
import type { AgentOverviewClient } from '../../agents/agent-overview-client';
import { SettingRow } from '../SettingRow';
import { useSetupAction } from './use-agent-setup';

export interface HermesSignInRowProps {
  readonly client: AgentOverviewClient;
  readonly expired: boolean;
  readonly focusFirst: boolean;
}

const describe = (isPending: boolean, isExpired: boolean): string => {
  if (isPending) {
    return 'Dokonči prihlásenie v prehliadači.';
  }
  return isExpired
    ? 'Prihlásenie už neplatí. Prihlás sa znova v prehliadači.'
    : 'Prihlásiš sa v prehliadači.';
};

export function HermesSignInRow({ client, expired, focusFirst }: HermesSignInRowProps) {
  const { pending, failure, run } = useSetupAction();
  return (
    <SettingRow title="Prihlásenie" description={failure ?? describe(pending, expired)}>
      <Button
        variant="primary"
        aria-label="Prihlásiť Hermes"
        autoFocus={focusFirst}
        onClick={() => {
          void run(() => client.signIn({ source: 'hermes' }));
        }}
      >
        {pending ? 'Otvoriť znova' : 'Prihlásiť'}
      </Button>
    </SettingRow>
  );
}
