import type { FieldProps } from '@relay/ui';
import { ConnectInput, type ConnectInputProps } from '../task-systems/ConnectInput';
import type { PaperclipField, PaperclipKind } from './paperclip-form';

export interface PaperclipConnectionFieldsProps {
  readonly kind: PaperclipKind;
  readonly bind: (
    field: PaperclipField,
  ) => Pick<ConnectInputProps, 'error'> & Pick<FieldProps, 'value' | 'onChange'>;
}

export function PaperclipConnectionFields({ kind, bind }: PaperclipConnectionFieldsProps) {
  if (kind === 'direct') {
    return (
      <ConnectInput
        label="Adresa Paperclipu"
        type="url"
        placeholder="http://localhost:3100"
        {...bind('baseUrl')}
      />
    );
  }
  return (
    <>
      <ConnectInput label="SSH server" placeholder="server.example.com" {...bind('host')} />
      <ConnectInput label="SSH používateľ (nepovinné)" {...bind('user')} />
      <ConnectInput
        label="SSH port (nepovinné)"
        inputMode="numeric"
        placeholder="22"
        {...bind('port')}
      />
      <ConnectInput
        label="Port Paperclipu na serveri"
        inputMode="numeric"
        {...bind('servicePort')}
      />
      <p className="ts-hint">
        Použije sa kľúč z tvojho SSH agenta. K serveru sa najprv raz pripoj z terminálu, aby bol
        medzi známymi.
      </p>
    </>
  );
}
