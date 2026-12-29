import { z } from 'zod';
import { OkResponseSchema } from '../api/common';
import { invokeChannel } from './define';

const DISCORD_ORIGIN = 'https://discord.com';
const MAX_BOUND = 32_767;

export const DiscordSnowflakeSchema = z.string().regex(/^\d{17,20}$/);

export const DiscordWebTargetSchema = z.object({
  serverId: DiscordSnowflakeSchema,
  channelId: DiscordSnowflakeSchema.nullable(),
});
export type DiscordWebTarget = z.infer<typeof DiscordWebTargetSchema>;

const boundSchema = z.number().min(0).max(MAX_BOUND);

export const DiscordWebBoundsSchema = z.object({
  x: boundSchema,
  y: boundSchema,
  width: boundSchema,
  height: boundSchema,
});
export type DiscordWebBounds = z.infer<typeof DiscordWebBoundsSchema>;

export const DiscordWebShowRequestSchema = z.object({
  target: DiscordWebTargetSchema,
  bounds: DiscordWebBoundsSchema,
  reload: z.boolean(),
});
export type DiscordWebShowRequest = z.infer<typeof DiscordWebShowRequestSchema>;

export const DiscordWebStatusSchema = z.enum(['ready', 'failed', 'inactive']);
export type DiscordWebStatus = z.infer<typeof DiscordWebStatusSchema>;

export const DiscordWebPreferencesSchema = z.object({ notifications: z.boolean() });
export type DiscordWebPreferences = z.infer<typeof DiscordWebPreferencesSchema>;

export const discordWebUrl = (target: DiscordWebTarget): string => {
  const server = `${DISCORD_ORIGIN}/channels/${target.serverId}`;
  return target.channelId === null ? server : `${server}/${target.channelId}`;
};

export const isDiscordWebOrigin = (url: string): boolean =>
  URL.canParse(url) && new URL(url).origin === DISCORD_ORIGIN;

export const discordWebInvokeChannels = {
  'app.discordWeb.show': invokeChannel(
    DiscordWebShowRequestSchema,
    z.object({ status: DiscordWebStatusSchema }),
  ),
  'app.discordWeb.setBounds': invokeChannel(DiscordWebBoundsSchema, OkResponseSchema),
  'app.discordWeb.hide': invokeChannel(z.undefined(), OkResponseSchema),
  'app.discordWeb.forget': invokeChannel(z.undefined(), OkResponseSchema),
  'app.discordWeb.preferences': invokeChannel(z.undefined(), DiscordWebPreferencesSchema),
  'app.discordWeb.setPreferences': invokeChannel(
    DiscordWebPreferencesSchema,
    DiscordWebPreferencesSchema,
  ),
};
