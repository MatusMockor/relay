import {
  type DiscordShortcut,
  DiscordShortcutSchema,
  MAX_DISCORD_SHORTCUTS,
  parseDiscordLink,
} from '@relay/shared';

export type DiscordField = 'serverId' | 'channelId' | 'label';

export type DiscordFormValues = Readonly<Record<DiscordField, string>>;

export type DiscordFormErrors = Partial<DiscordFormValues>;

export type DiscordFormResult =
  | { readonly ok: true; readonly shortcut: DiscordShortcut }
  | { readonly ok: false; readonly errors: DiscordFormErrors };

export const EMPTY_DISCORD_FORM: DiscordFormValues = { serverId: '', channelId: '', label: '' };

const MESSAGES: DiscordFormValues = {
  serverId: 'Vlož odkaz z Discordu alebo číselné ID servera',
  channelId: 'ID kanála je číslo so 17 až 20 číslicami',
  label: 'Zadaj názov s najviac 100 znakmi',
};

const FIELDS: readonly DiscordField[] = ['serverId', 'channelId', 'label'];

export const withDiscordValue = (
  values: DiscordFormValues,
  field: DiscordField,
  value: string,
): DiscordFormValues => {
  const target = field === 'label' ? null : parseDiscordLink(value);
  if (target === null) {
    return { ...values, [field]: value };
  }
  return { ...values, serverId: target.serverId, channelId: target.channelId ?? '' };
};

const failed = (errors: DiscordFormErrors): DiscordFormResult => ({ ok: false, errors });

export const parseDiscordForm = (
  values: DiscordFormValues,
  existing: readonly DiscordShortcut[],
  id: string,
): DiscordFormResult => {
  const channelId = values.channelId.trim();
  const parsed = DiscordShortcutSchema.safeParse({
    id,
    serverId: values.serverId.trim(),
    channelId: channelId === '' ? null : channelId,
    label: values.label,
  });
  if (!parsed.success) {
    const wrong = new Set(parsed.error.issues.map((issue) => issue.path[0]));
    return failed(
      Object.fromEntries(
        FIELDS.filter((field) => wrong.has(field)).map((field) => [field, MESSAGES[field]]),
      ),
    );
  }
  const shortcut = parsed.data;
  if (existing.length >= MAX_DISCORD_SHORTCUTS) {
    return failed({ serverId: `Skratiek môže byť najviac ${String(MAX_DISCORD_SHORTCUTS)}` });
  }
  const duplicate = existing.some(
    (item) => item.serverId === shortcut.serverId && item.channelId === shortcut.channelId,
  );
  return duplicate ? failed({ serverId: 'Túto skratku už máš' }) : { ok: true, shortcut };
};
