import { z } from 'zod';
import { DiscordCheckSchema } from '../domain/discord-check';
import { invokeChannel, streamChannel } from './define';

export const discordCheckInvokeChannels = {
  'local.discordChecks.list': invokeChannel(z.undefined(), z.array(DiscordCheckSchema)),
};

export const discordCheckStreamChannels = {
  'local.discordChecks.changes': streamChannel(
    z.undefined(),
    z.object({ type: z.literal('changed') }),
  ),
};
