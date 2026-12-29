import { BRIDGE_ENV_NAMES } from '../../config/bridge-env';
import { ConfigurationError } from '../../config/configuration-error';
import type { Environment } from '../../config/env-file';

const WRITTEN_BY_SETUP = [
  'DISCORD_APPLICATION_ID',
  'DISCORD_OWNER_ID',
  'DISCORD_BOT_TOKEN',
  'DISCORD_BOT_TOKEN_FILE',
  'AGENT_BRIDGE_DATA_DIR',
];

export const refuseOverrides = (env: Environment): void => {
  const names = WRITTEN_BY_SETUP.filter((name) => env[name] !== undefined);
  if (names.length === 0) {
    return;
  }
  throw new ConfigurationError(
    `Tieto premenné z prostredia by mali prednosť pred tým, čo setup uloží: ${names.join(', ')}. Zruš ich cez unset a spusti setup znova.`,
  );
};

export const overridingNames = (env: Environment): string[] =>
  [...BRIDGE_ENV_NAMES].filter((name) => (env[name] ?? '') !== '');
