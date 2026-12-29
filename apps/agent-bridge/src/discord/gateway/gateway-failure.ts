import { GatewayCloseCodes } from '@discordjs/core';
import { DiscordAPIError } from '@discordjs/rest';

export type GatewayFatalReason = 'invalid-token' | 'invalid-intents' | 'rejected';

export class GatewayFatalError extends Error {
  override readonly name = 'GatewayFatalError';

  constructor(readonly reason: GatewayFatalReason) {
    super(`Discord Gateway refused the connection: ${reason}`);
  }
}

const FATAL_CLOSE_CODES: ReadonlyMap<number, GatewayFatalReason> = new Map([
  [GatewayCloseCodes.AuthenticationFailed, 'invalid-token'],
  [GatewayCloseCodes.InvalidIntents, 'invalid-intents'],
  [GatewayCloseCodes.DisallowedIntents, 'invalid-intents'],
  [GatewayCloseCodes.InvalidShard, 'rejected'],
  [GatewayCloseCodes.ShardingRequired, 'rejected'],
  [GatewayCloseCodes.InvalidAPIVersion, 'rejected'],
]);

export const fatalCloseReason = (code: number): GatewayFatalReason | null =>
  FATAL_CLOSE_CODES.get(code) ?? null;

export const isInvalidToken = (error: unknown): boolean =>
  error instanceof DiscordAPIError && error.status === 401;
