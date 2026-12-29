import { Routes } from '@discordjs/core';
import { createGuardedRest, DISCORD_API_URL } from '../rest/guarded-rest';
import { gatewayDiscoveryRoute } from '../rest/route-policy';
import { isInvalidToken } from './gateway-failure';
import { type GatewayInformation, GatewayInformationSchema } from './gateway-information';

export type DiscordLogin =
  | { status: 'ok'; information: GatewayInformation }
  | { status: 'invalid-token' | 'unreachable' };

export const checkDiscordLogin = async (
  token: string,
  apiUrl: string = DISCORD_API_URL,
): Promise<DiscordLogin> => {
  const rest = createGuardedRest({ token, apiUrl, policy: gatewayDiscoveryRoute });
  try {
    const information = GatewayInformationSchema.parse(await rest.get(Routes.gatewayBot()));
    return { status: 'ok', information };
  } catch (error) {
    if (isInvalidToken(error)) {
      return { status: 'invalid-token' };
    }
    return { status: 'unreachable' };
  }
};
