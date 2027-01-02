import { useState } from 'react';
import type { AgentOverviewClient } from '../../agents/agent-overview-client';
import { T3PairingGuide } from '../../connect/guides/AgentGuides';
import { ConnectInput } from '../task-systems/ConnectInput';
import { AgentForm } from './AgentForm';
import { useSetupAction } from './use-agent-setup';

export interface T3SignInFormProps {
  readonly client: AgentOverviewClient;
  readonly expired: boolean;
  readonly focusFirst: boolean;
  readonly onSignedIn?: () => void;
}

export function T3SignInForm({ client, expired, focusFirst, onSignedIn }: T3SignInFormProps) {
  const action = useSetupAction();
  const [code, setCode] = useState('');
  const [error, setError] = useState<{ readonly text: string } | null>(null);
  const submit = () => {
    const pairingCode = code.trim();
    if (pairingCode === '') {
      setError({ text: 'Zadaj párovací kód.' });
      return;
    }
    setError(null);
    setCode('');
    void action
      .run(() => client.signIn({ source: 't3', pairingCode }))
      .then((isSignedIn) => {
        if (isSignedIn) {
          onSignedIn?.();
        }
      });
  };
  return (
    <>
      <AgentForm
        label="Prihlásiť T3 Code"
        submitLabel="Prihlásiť"
        pendingLabel="Prihlasujem…"
        action={action}
        errors={error}
        focusFirst={focusFirst}
        onSubmit={submit}
      >
        {expired ? <p className="ts-err">Prihlásenie už neplatí. Prihlás sa znova.</p> : null}
        <ConnectInput
          label="Párovací kód"
          type="password"
          maxLength={200}
          value={code}
          error={error?.text}
          onChange={(event) => {
            setCode(event.target.value);
          }}
        />
      </AgentForm>
      <div className="cn-guide">
        <T3PairingGuide />
      </div>
    </>
  );
}
