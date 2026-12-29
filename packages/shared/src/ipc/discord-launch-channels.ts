import { z } from 'zod';
import {
  DiscordLaunchCheckSchema,
  DiscordLaunchRegistrationSchema,
  DiscordLaunchSaveInputSchema,
  DiscordLaunchSaveResultSchema,
  DiscordLaunchSignInInputSchema,
  DiscordLaunchStateSchema,
  DiscordLaunchVerificationSchema,
  DiscordLaunchVerifyInputSchema,
} from '../domain/discord-launch';
import {
  LauncherModelsSchema,
  LauncherSignInResultSchema,
  LauncherSignOutResultSchema,
} from '../domain/launcher';
import { LauncherModelReferenceSchema } from '../domain/launcher-catalog';
import { invokeChannel, streamChannel } from './define';

export const discordLaunchInvokeChannels = {
  'local.discordLaunch.state': invokeChannel(z.undefined(), DiscordLaunchStateSchema),
  'local.discordLaunch.verify': invokeChannel(
    DiscordLaunchVerifyInputSchema,
    DiscordLaunchVerificationSchema,
  ),
  'local.discordLaunch.save': invokeChannel(
    DiscordLaunchSaveInputSchema,
    DiscordLaunchSaveResultSchema,
  ),
  'local.discordLaunch.registerCommands': invokeChannel(
    z.undefined(),
    DiscordLaunchRegistrationSchema,
  ),
  'local.discordLaunch.signIn': invokeChannel(
    DiscordLaunchSignInInputSchema,
    LauncherSignInResultSchema,
  ),
  'local.discordLaunch.signOut': invokeChannel(z.undefined(), LauncherSignOutResultSchema),
  'local.discordLaunch.setEnabled': invokeChannel(
    z.object({ enabled: z.boolean() }),
    DiscordLaunchStateSchema,
  ),
  'local.discordLaunch.restart': invokeChannel(z.undefined(), DiscordLaunchStateSchema),
  'local.discordLaunch.doctor': invokeChannel(z.undefined(), z.array(DiscordLaunchCheckSchema)),
  'local.discordLaunch.models': invokeChannel(z.undefined(), LauncherModelsSchema),
  'local.discordLaunch.defaultModel': invokeChannel(
    z.undefined(),
    LauncherModelReferenceSchema.nullable(),
  ),
  'local.discordLaunch.setDefaultModel': invokeChannel(
    LauncherModelReferenceSchema,
    LauncherModelReferenceSchema,
  ),
};

export const discordLaunchStreamChannels = {
  'local.discordLaunch.changes': streamChannel(
    z.undefined(),
    z.object({ type: z.literal('changed') }),
  ),
};
