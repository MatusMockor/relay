import type { DiscordShortcut } from '@relay/shared';
import { type ChangeEvent, useState } from 'react';
import {
  type DiscordField,
  type DiscordFormErrors,
  type DiscordFormValues,
  EMPTY_DISCORD_FORM,
  parseDiscordForm,
  withDiscordValue,
} from '../settings/discord/discord-form';
import { useStoreShortcuts } from './use-store-shortcuts';

export interface ShortcutFormInput {
  readonly shortcut: DiscordShortcut | null;
  readonly shortcuts: readonly DiscordShortcut[];
  readonly onClose: () => void;
}

const valuesOf = (shortcut: DiscordShortcut | null): DiscordFormValues => {
  if (shortcut === null) {
    return EMPTY_DISCORD_FORM;
  }
  const { channelId, label, serverId } = shortcut;
  return { serverId, channelId: channelId ?? '', label };
};

export const useShortcutForm = ({ onClose, shortcut, shortcuts }: ShortcutFormInput) => {
  const [values, setValues] = useState(() => valuesOf(shortcut));
  const [errors, setErrors] = useState<DiscordFormErrors>({});
  const [saving, setSaving] = useState(false);
  const store = useStoreShortcuts();
  const others = shortcuts.filter(({ id }) => id !== shortcut?.id);
  const save = async (next: readonly DiscordShortcut[], message: string) => {
    setSaving(true);
    const saved = await store(next, message);
    setSaving(false);
    if (saved) {
      onClose();
    }
  };
  const submit = async () => {
    const result = parseDiscordForm(values, others, shortcut?.id ?? crypto.randomUUID());
    setErrors(result.ok ? {} : result.errors);
    if (!result.ok) {
      return;
    }
    const { shortcut: edited } = result;
    if (shortcut === null) {
      await save([...shortcuts, edited], `Skratka ${edited.label} je pridaná`);
      return;
    }
    await save(
      shortcuts.map((item) => (item.id === edited.id ? edited : item)),
      `Skratka ${edited.label} je upravená`,
    );
  };
  const bind = (field: DiscordField) => ({
    value: values[field],
    error: errors[field],
    onChange: (event: ChangeEvent<HTMLInputElement>) => {
      const { value } = event.target;
      setValues((current) => withDiscordValue(current, field, value));
    },
  });
  const remove = () => save(others, `Skratka ${shortcut?.label ?? ''} je odstránená`);
  return { bind, remove, saving, submit };
};
