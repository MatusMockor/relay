import { useState } from 'react';
import type { AgentOverviewClient } from '../../agents/agent-overview-client';
import { ConnectInput } from '../task-systems/ConnectInput';
import { AgentForm } from './AgentForm';
import { useSetupAction } from './use-agent-setup';

export interface T3SignInFormProps {
  readonly client: AgentOverviewClient;
  readonly expired: boolean;
}

export function T3SignInForm({ client, expired }: T3SignInFormProps) {
  const action = useSetupAction();
  const [code, setCode] = useState('');
  const [error, setError] = useState<string | undefined>(undefined);
  const submit = () => {
    const pairingCode = code.trim();
    if (pairingCode === '') {
      setError('Zadaj párovací kód.');
      return;
    }
    setError(undefined);
    setCode('');
    void action.run(() => client.signIn({ source: 't3', pairingCode }));
  };
  return (
    <AgentForm
      label="Prihlásiť T3 Code"
      submitLabel="Prihlásiť"
      pendingLabel="Prihlasujem…"
      action={action}
      onSubmit={submit}
    >
      {expired ? <p className="ts-err">Prihlásenie už neplatí. Prihlás sa znova.</p> : null}
      <ConnectInput
        label="Párovací kód"
        type="password"
        maxLength={200}
        value={code}
        error={error}
        onChange={(event) => {
          setCode(event.target.value);
        }}
      />
      <p className="ts-hint">
        Kód len na čítanie vytvoríš na serveri s T3 Code príkazom{' '}
        <code>t3 auth pairing create --scope orchestration:read</code>.
      </p>
    </AgentForm>
  );
}
