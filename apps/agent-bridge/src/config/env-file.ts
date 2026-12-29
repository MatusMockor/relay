import { isAbsolute } from 'node:path';
import { parseEnv } from 'node:util';
import { readPrivateFile } from '../secrets/private-file';
import { BRIDGE_ENV_NAMES } from './bridge-env';
import { ConfigurationError } from './configuration-error';

export type Environment = Readonly<Record<string, string | undefined>>;

const isSupported = ([name]: [string, unknown]): boolean => BRIDGE_ENV_NAMES.has(name);

const readEnvFile = async (path: string): Promise<Environment> => {
  if (!isAbsolute(path)) {
    throw new ConfigurationError('AGENT_BRIDGE_ENV_FILE: musí byť absolútna cesta.');
  }
  const content = await readPrivateFile(path);
  if (content === null) {
    throw new ConfigurationError(`Chýba súbor s nastavením: ${path}`);
  }
  return Object.fromEntries(Object.entries(parseEnv(content)).filter(isSupported));
};

export const loadEnvironment = async (env: Environment): Promise<Environment> => {
  const path = env['AGENT_BRIDGE_ENV_FILE'];
  if (path === undefined || path === '') {
    return env;
  }
  return { ...(await readEnvFile(path)), ...env };
};
