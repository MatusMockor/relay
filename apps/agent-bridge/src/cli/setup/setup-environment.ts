import { BRIDGE_ENV_NAMES } from '../../config/bridge-env';
import { type Environment, loadEnvironment } from '../../config/env-file';
import type { SetupPaths } from '../../setup';

const WRITTEN_BY_SETUP = new Set([
  'DISCORD_APPLICATION_ID',
  'DISCORD_OWNER_ID',
  'DISCORD_BOT_TOKEN',
  'DISCORD_BOT_TOKEN_FILE',
  'AGENT_BRIDGE_DATA_DIR',
]);

export const overridingNames = (env: Environment): string[] =>
  [...BRIDGE_ENV_NAMES].filter((name) => (env[name] ?? '') !== '');

export const savedEnvironment = (env: Environment, { envFile }: SetupPaths): Promise<Environment> =>
  loadEnvironment({
    ...Object.fromEntries(Object.entries(env).filter(([name]) => !WRITTEN_BY_SETUP.has(name))),
    AGENT_BRIDGE_ENV_FILE: envFile,
  });
