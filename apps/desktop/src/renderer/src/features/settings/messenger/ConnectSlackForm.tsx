import { describeError } from '@relay/client';
import { useConnectChat } from '@relay/client/react';
import { Button } from '@relay/ui';
import { type ChangeEvent, useState } from 'react';
import { showToast } from '../../../state/toast-store';
import { ConnectInput } from '../task-systems/ConnectInput';
import {
  EMPTY_TOKENS,
  parseChatConnectForm,
  type TokenErrors,
  type TokenField,
} from './chat-connect-form';

export interface ConnectSlackFormProps {
  readonly onDone: () => void;
  readonly onCancel?: () => void;
}

export function ConnectSlackForm({ onDone, onCancel }: ConnectSlackFormProps) {
  const connector = useConnectChat();
  const [values, setValues] = useState(EMPTY_TOKENS);
  const [errors, setErrors] = useState<TokenErrors>({});
  const [failure, setFailure] = useState<string | null>(null);
  const bind = (field: TokenField) => ({
    type: 'password',
    autoComplete: 'off',
    spellCheck: false,
    value: values[field],
    error: errors[field],
    onChange: (event: ChangeEvent<HTMLInputElement>) => {
      const { value } = event.target;
      setValues((current) => ({ ...current, [field]: value }));
    },
  });
  const submit = () => {
    const result = parseChatConnectForm(values);
    setFailure(null);
    setErrors(result.ok ? {} : result.errors);
    if (!result.ok) {
      return;
    }
    connector.connect(result.input).then(
      (connection) => {
        setValues(EMPTY_TOKENS);
        showToast(`Pripojené: ${connection.workspaceName}`);
        onDone();
      },
      (error: unknown) => {
        setValues(EMPTY_TOKENS);
        setFailure(describeError(error));
      },
    );
  };
  return (
    <form
      className="ts-form"
      aria-label="Pripojiť Slack"
      noValidate
      onSubmit={(event) => {
        event.preventDefault();
        submit();
      }}
    >
      <ConnectInput label="Používateľský token" placeholder="xoxp-…" {...bind('userToken')} />
      <ConnectInput label="Token aplikácie" placeholder="xapp-…" {...bind('appToken')} />
      <p className="src-note">
        Tokeny nájdeš v nastaveniach vlastnej Slack aplikácie. Relay ich uloží zašifrované v tomto
        zariadení a nikam inam ich neposiela, len do Slacku.
      </p>
      {failure === null ? null : (
        <p className="ts-err" role="alert">
          {failure}
        </p>
      )}
      <div className="ts-form-acts">
        <Button type="submit" variant="primary" disabled={connector.isPending}>
          {connector.isPending ? 'Overuje sa…' : 'Pripojiť'}
        </Button>
        {onCancel === undefined ? null : <Button onClick={onCancel}>Zrušiť</Button>}
      </div>
    </form>
  );
}
