import { homedir } from 'node:os';
import { dirname, isAbsolute, join } from 'node:path';
import { ConfigurationError } from '../config/configuration-error';
import type { Environment } from '../config/env-file';

export interface SetupPaths {
  readonly envFile: string;
  readonly tokenFile: string;
  readonly dataDir: string;
  readonly isDefaultEnvFile: boolean;
}

const filled = (value: string | undefined, fallback: string): string =>
  value === undefined || value === '' ? fallback : value;

const dataHome = (env: Environment, home: string): string => {
  const configured = env['XDG_DATA_HOME'] ?? '';
  return isAbsolute(configured) ? configured : join(home, '.local', 'share');
};

export const resolveSetupPaths = (env: Environment): SetupPaths => {
  const home = filled(env['HOME'], homedir());
  const defaultEnvFile = join(home, '.config', 'agent-bridge', 'env');
  const envFile = filled(env['AGENT_BRIDGE_ENV_FILE'], defaultEnvFile);
  if (!isAbsolute(envFile)) {
    throw new ConfigurationError('AGENT_BRIDGE_ENV_FILE: musí byť absolútna cesta.');
  }
  return {
    envFile,
    tokenFile: join(dirname(envFile), 'discord-token'),
    dataDir: join(dataHome(env, home), 'agent-bridge'),
    isDefaultEnvFile: envFile === defaultEnvFile,
  };
};
