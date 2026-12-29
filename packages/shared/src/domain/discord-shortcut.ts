import { z } from 'zod';

export const MAX_DISCORD_SHORTCUTS = 50;

const SNOWFLAKE = /^\d{17,20}$/;

export const DiscordSnowflakeSchema = z.string().regex(SNOWFLAKE);

export const DiscordShortcutSchema = z.object({
  id: z.string().regex(/^[A-Za-z0-9_-]{1,64}$/),
  serverId: DiscordSnowflakeSchema,
  channelId: DiscordSnowflakeSchema.nullable(),
  label: z.string().trim().min(1).max(100),
});
export type DiscordShortcut = z.infer<typeof DiscordShortcutSchema>;

export const DiscordSettingsSchema = z.object({
  shortcuts: z
    .array(DiscordShortcutSchema)
    .max(MAX_DISCORD_SHORTCUTS)
    .default(() => []),
  notifications: z.boolean().default(false),
});
export type DiscordSettings = z.infer<typeof DiscordSettingsSchema>;

export const DiscordSettingsPatchSchema = z.object({
  shortcuts: z.array(DiscordShortcutSchema).max(MAX_DISCORD_SHORTCUTS).optional(),
  notifications: z.boolean().optional(),
});
export type DiscordSettingsPatch = z.infer<typeof DiscordSettingsPatchSchema>;

export const defaultDiscordSettings = (): DiscordSettings => ({
  shortcuts: [],
  notifications: false,
});

export const mergeDiscordSettings = (
  current: DiscordSettings,
  patch: DiscordSettingsPatch | undefined,
): DiscordSettings => ({
  shortcuts: patch?.shortcuts ?? current.shortcuts,
  notifications: patch?.notifications ?? current.notifications,
});

export type DiscordTarget = Pick<DiscordShortcut, 'serverId' | 'channelId'>;

const DISCORD_LINK =
  /^https:\/\/(?:(?:canary|ptb)\.)?discord\.com\/channels\/(\d{17,20})(?:\/(\d{17,20})(?:\/\d{17,20})?)?\/?(?:[?#].*)?$/;

export const parseDiscordLink = (value: string): DiscordTarget | null => {
  const match = DISCORD_LINK.exec(value.trim());
  const serverId = match?.[1];
  return serverId === undefined ? null : { serverId, channelId: match?.[2] ?? null };
};
