import { describeError } from '@relay/client';
import { useConnectChat } from '@relay/client/react';
import { Button } from '@relay/ui';
import type { ChatConnection } from '@relay/shared';
import { type ChangeEvent, useState } from 'react';
import { showToast } from '../../../state/toast-store';
import { SlackGuide } from '../../connect/guides/SlackGuide';
import { useFormFocus } from '../../connect/use-form-focus';
import { ConnectInput } from '../task-systems/ConnectInput';
import {
  EMPTY_TOKENS,
  parseChatConnectForm,
  type TokenErrors,
  type TokenField,
} from './chat-connect-form';

export interface ConnectSlackFormProps {
  readonly focusFirst: boolean;
  readonly reconnecting: ChatConnection | null;
  readonly onDone: () => void;
  readonly onCancel?: () => void;
}

const connectedText = (connected: ChatConnection, expected: ChatConnection | null): string => {
  if (expected === null || expected.id === connected.id) {
    return `Pripojené: ${connected.workspaceName}`;
  }
  return `Tokeny patria inému priestoru alebo účtu. Pripojené: ${connected.workspaceName}`;
};

export function ConnectSlackForm({
  focusFirst,
  reconnecting,
  onDone,
  onCancel,
}: ConnectSlackFormProps) {
  const connector = useConnectChat();
  const [values, setValues] = useState(EMPTY_TOKENS);
  const [errors, setErrors] = useState<TokenErrors>({});
  const [failure, setFailure] = useState<string | null>(null);
  const form = useFormFocus({ errors, focusFirst, failure });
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
    setValues(EMPTY_TOKENS);
    connector.connect(result.input).then(
      (connection) => {
        showToast(connectedText(connection, reconnecting));
        onDone();
      },
      (error: unknown) => {
        setFailure(describeError(error));
      },
    );
  };
  return (
    <>
      <form
        ref={form}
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
          Relay tokeny uloží zašifrované v tomto zariadení, už ich nezobrazí a posiela ich len do
          Slacku.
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
      <SlackGuide />
    </>
  );
}
