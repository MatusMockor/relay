import { Routes } from '@discordjs/core';
import { z } from 'zod';
import { commandRegistration } from '../commands';
import { DISCORD_API_URL, withGuardedRest } from './guarded-rest';
import { interactionRoutes } from './route-policy';

export interface DiscordCredentials {
  token: string;
  applicationId: string;
  apiUrl?: string;
}

const RegisteredCommandsSchema = z.array(z.object({ id: z.string(), name: z.string() }));
export type RegisteredCommand = z.infer<typeof RegisteredCommandsSchema>[number];

export const registerDiscordCommands = async ({
  token,
  applicationId,
  apiUrl = DISCORD_API_URL,
}: DiscordCredentials): Promise<RegisteredCommand[]> => {
  const registered = await withGuardedRest(
    { token, apiUrl, policy: interactionRoutes(applicationId) },
    (rest) => rest.put(Routes.applicationCommands(applicationId), { body: commandRegistration() }),
  );
  return RegisteredCommandsSchema.parse(registered);
};
