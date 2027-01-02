import type { AgentSignInState } from '@relay/shared';
import { useState } from 'react';
import { useAppContext } from '../../../data/hooks/services-context';
import type { AgentOverviewClient } from '../../agents/agent-overview-client';
import { RenewSignInButton } from '../../agents/RenewSignInButton';
import { useSignInEndsSoon } from '../../agents/use-sign-in-ends-soon';
import { SignedInRow } from './SignedInRow';
import { T3SignInForm } from './T3SignInForm';

export interface T3SignInSettingsProps {
  readonly client: AgentOverviewClient;
  readonly state: AgentSignInState;
  readonly adding: boolean;
}

export function T3SignInSettings({ client, state, adding }: T3SignInSettingsProps) {
  const { now } = useAppContext();
  const endsSoon = useSignInEndsSoon(client, 't3', now?.() ?? new Date());
  const [renewing, setRenewing] = useState(adding);
  if (state.status !== 'signedIn') {
    return (
      <T3SignInForm client={client} expired={state.status === 'expired'} focusFirst={adding} />
    );
  }
  const isFormOpen = endsSoon && renewing;
  return (
    <>
      <SignedInRow client={client} source="t3" state={state}>
        {endsSoon && !renewing ? (
          <RenewSignInButton
            source="t3"
            onClick={() => {
              setRenewing(true);
            }}
          />
        ) : null}
      </SignedInRow>
      {isFormOpen ? (
        <T3SignInForm
          client={client}
          expired={false}
          focusFirst
          onSignedIn={() => {
            setRenewing(false);
          }}
        />
      ) : null}
    </>
  );
}
