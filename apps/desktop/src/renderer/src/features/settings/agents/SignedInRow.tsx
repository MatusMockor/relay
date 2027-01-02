import { describeWhen } from '@relay/client';
import type { AgentSignInState, SignInAgentSource } from '@relay/shared';
import { Button } from '@relay/ui';
import type { ReactNode } from 'react';
import type { AgentOverviewClient } from '../../agents/agent-overview-client';
import { SOURCE_NAME } from '../../agents/source-meta';
import { useAppContext } from '../../../data/hooks/services-context';
import { SettingRow } from '../SettingRow';
import { useSetupAction } from './use-agent-setup';

export interface SignedInRowProps {
  readonly client: AgentOverviewClient;
  readonly source: SignInAgentSource;
  readonly state: AgentSignInState;
  readonly children?: ReactNode;
}

const describe = ({ expiresAt }: AgentSignInState, now: Date): string =>
  expiresAt === null
    ? 'Prihlásené'
    : `Prihlásené, vyprší ${describeWhen(new Date(expiresAt), now).phrase}`;

export function SignedInRow({ client, source, state, children }: SignedInRowProps) {
  const { now } = useAppContext();
  const action = useSetupAction();
  return (
    <SettingRow
      title="Prihlásenie"
      description={action.failure ?? describe(state, now?.() ?? new Date())}
    >
      {children}
      <Button
        aria-label={`Odhlásiť ${SOURCE_NAME[source]}`}
        disabled={action.pending}
        onClick={() => {
          void action.run(() => client.signOut(source));
        }}
      >
        Odhlásiť
      </Button>
    </SettingRow>
  );
}
