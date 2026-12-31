import { z } from 'zod';
import { OkResponseSchema } from '../api/common';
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

const launchChannel = <Input, Parsed, Output>(
  input: z.ZodType<Parsed, Input>,
  output: z.ZodType<Output>,
) => invokeChannel(input, output);

export const discordLaunchInvokeChannels = {
  'local.discordLaunch.state': launchChannel(z.undefined(), DiscordLaunchStateSchema),
  'local.discordLaunch.verify': launchChannel(
    DiscordLaunchVerifyInputSchema,
    DiscordLaunchVerificationSchema,
  ),
  'local.discordLaunch.save': launchChannel(
    DiscordLaunchSaveInputSchema,
    DiscordLaunchSaveResultSchema,
  ),
  'local.discordLaunch.registerCommands': launchChannel(
    z.undefined(),
    DiscordLaunchRegistrationSchema,
  ),
  'local.discordLaunch.signIn': launchChannel(
    DiscordLaunchSignInInputSchema,
    LauncherSignInResultSchema,
  ),
  'local.discordLaunch.cancelSignIn': launchChannel(z.undefined(), OkResponseSchema),
  'local.discordLaunch.signOut': launchChannel(z.undefined(), LauncherSignOutResultSchema),
  'local.discordLaunch.setEnabled': launchChannel(
    z.object({ enabled: z.boolean() }),
    DiscordLaunchStateSchema,
  ),
  'local.discordLaunch.restart': launchChannel(z.undefined(), DiscordLaunchStateSchema),
  'local.discordLaunch.doctor': launchChannel(z.undefined(), z.array(DiscordLaunchCheckSchema)),
  'local.discordLaunch.models': launchChannel(z.undefined(), LauncherModelsSchema),
  'local.discordLaunch.defaultModel': launchChannel(
    z.undefined(),
    LauncherModelReferenceSchema.nullable(),
  ),
  'local.discordLaunch.setDefaultModel': launchChannel(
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
