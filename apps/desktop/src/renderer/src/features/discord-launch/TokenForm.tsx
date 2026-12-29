import { DiscordBotTokenSchema } from '@relay/shared';
import { Button } from '@relay/ui';
import { useState } from 'react';
import { ConnectInput } from '../settings/task-systems/ConnectInput';
import { PortalLink } from './PortalLink';

export interface TokenFormProps {
  readonly pending: boolean;
  readonly onVerify: (token: string) => void;
  readonly onCancel: (() => void) | null;
}

export function TokenForm({ pending, onVerify, onCancel }: TokenFormProps) {
  const [token, setToken] = useState('');
  const [error, setError] = useState<string | undefined>(undefined);
  const submit = () => {
    const parsed = DiscordBotTokenSchema.safeParse(token);
    setError(parsed.error?.issues[0]?.message);
    if (!parsed.success) {
      return;
    }
    setToken('');
    onVerify(parsed.data);
  };
  return (
    <form
      className="ts-form dl-form"
      aria-label="Token Discord bota"
      noValidate
      onSubmit={(event) => {
        event.preventDefault();
        submit();
      }}
    >
      <ConnectInput
        label="Token bota"
        type="password"
        autoComplete="off"
        spellCheck={false}
        value={token}
        error={error}
        disabled={pending}
        onChange={(event) => {
          setToken(event.target.value);
        }}
      />
      <p className="ts-hint">
        V <PortalLink>Developer Portáli</PortalLink> vytvor aplikáciu iba pre túto službu a v časti
        Bot &gt; Reset Token jej token. Relay ho uloží zašifrovaný v tomto zariadení a už ho
        nezobrazí.
      </p>
      <div className="ts-form-acts">
        <Button type="submit" variant="primary" disabled={pending}>
          {pending ? 'Overujem…' : 'Overiť'}
        </Button>
        {onCancel === null ? null : <Button onClick={onCancel}>Zrušiť</Button>}
      </div>
    </form>
  );
}
