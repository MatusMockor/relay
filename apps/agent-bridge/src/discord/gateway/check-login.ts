import { Routes } from '@discordjs/core';
import { createGuardedRest, DISCORD_API_URL } from '../rest/guarded-rest';
import { gatewayDiscoveryRoute } from '../rest/route-policy';
import { isInvalidToken } from './gateway-failure';

export type DiscordLoginStatus = 'ok' | 'invalid-token' | 'unreachable';

export const checkDiscordLogin = async (
  token: string,
  apiUrl: string = DISCORD_API_URL,
): Promise<DiscordLoginStatus> => {
  const rest = createGuardedRest({ token, apiUrl, policy: gatewayDiscoveryRoute });
  try {
    await rest.get(Routes.gatewayBot());
    return 'ok';
  } catch (error) {
    if (isInvalidToken(error)) {
      return 'invalid-token';
    }
    return 'unreachable';
  }
};
