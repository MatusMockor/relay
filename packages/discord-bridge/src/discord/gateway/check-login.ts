import { Routes } from '@discordjs/core';
import { DISCORD_API_URL, withGuardedRest } from '../rest/guarded-rest';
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
  try {
    const information = GatewayInformationSchema.parse(
      await withGuardedRest({ token, apiUrl, policy: gatewayDiscoveryRoute }, (rest) =>
        rest.get(Routes.gatewayBot()),
      ),
    );
    return { status: 'ok', information };
  } catch (error) {
    if (isInvalidToken(error)) {
      return { status: 'invalid-token' };
    }
    return { status: 'unreachable' };
  }
};
