import type { DiscordShortcut } from '@relay/shared';
import { Button } from '@relay/ui';
import { type ChangeEvent, useState } from 'react';
import { useFormFocus } from '../../connect/use-form-focus';
import { ConnectInput } from '../task-systems/ConnectInput';
import {
  type DiscordField,
  type DiscordFormErrors,
  EMPTY_DISCORD_FORM,
  parseDiscordForm,
  withDiscordValue,
} from './discord-form';

export interface DiscordShortcutFormProps {
  readonly shortcuts: readonly DiscordShortcut[];
  readonly focusFirst: boolean;
  readonly onAdd: (shortcut: DiscordShortcut) => Promise<boolean>;
}

export function DiscordShortcutForm({ shortcuts, focusFirst, onAdd }: DiscordShortcutFormProps) {
  const [values, setValues] = useState(EMPTY_DISCORD_FORM);
  const [errors, setErrors] = useState<DiscordFormErrors>({});
  const [saving, setSaving] = useState(false);
  const form = useFormFocus({ errors, focusFirst });
  const bind = (field: DiscordField) => ({
    value: values[field],
    error: errors[field],
    onChange: (event: ChangeEvent<HTMLInputElement>) => {
      const { value } = event.target;
      setValues((current) => withDiscordValue(current, field, value));
    },
  });
  const submit = async () => {
    const result = parseDiscordForm(values, shortcuts, crypto.randomUUID());
    setErrors(result.ok ? {} : result.errors);
    if (!result.ok) {
      return;
    }
    setSaving(true);
    const saved = await onAdd(result.shortcut);
    setSaving(false);
    if (saved) {
      setValues(EMPTY_DISCORD_FORM);
    }
  };
  return (
    <form
      ref={form}
      className="ts-form"
      aria-label="Pridať skratku na Discord"
      noValidate
      onSubmit={(event) => {
        event.preventDefault();
        void submit();
      }}
    >
      <ConnectInput
        label="Odkaz alebo ID servera"
        placeholder="https://discord.com/channels/…"
        {...bind('serverId')}
      />
      <ConnectInput label="ID kanála (nepovinné)" {...bind('channelId')} />
      <ConnectInput label="Názov" placeholder="Komunita" maxLength={100} {...bind('label')} />
      <div className="ts-form-acts">
        <Button type="submit" variant="primary" disabled={saving}>
          Pridať skratku
        </Button>
      </div>
    </form>
  );
}
