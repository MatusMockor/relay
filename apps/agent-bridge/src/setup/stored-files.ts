import { dirname, isAbsolute } from 'node:path';
import { parseEnv } from 'node:util';
import { parseBotToken } from '../config/bot-token';
import { BRIDGE_ENV_NAMES } from '../config/bridge-env';
import { ConfigurationError } from '../config/configuration-error';
import { isSameFile } from '../secrets/file-access';
import { checkPrivateDirectory } from '../secrets/private-directory';
import { readPrivateFile } from '../secrets/private-file';
import type { SetupPaths } from './setup-paths';

export type StoredValues = Readonly<Record<string, string | undefined>>;

export interface StoredFiles {
  readonly exists: boolean;
  readonly envText: string;
  readonly values: StoredValues;
  readonly tokenFile: string;
  readonly fileToken: string | null;
  readonly inlineToken: string | null;
}

const supportedValues = (envText: string): StoredValues =>
  Object.fromEntries(
    Object.entries(parseEnv(envText)).filter(([name]) => BRIDGE_ENV_NAMES.has(name)),
  );

export const readStoredFiles = async (paths: SetupPaths): Promise<StoredFiles> => {
  await checkPrivateDirectory(dirname(paths.envFile));
  const envText = await readPrivateFile(paths.envFile);
  const values = supportedValues(envText ?? '');
  const configured = values['DISCORD_BOT_TOKEN_FILE'] ?? '';
  const tokenFile = isAbsolute(configured) ? configured : paths.tokenFile;
  if (await isSameFile(tokenFile, paths.envFile)) {
    throw new ConfigurationError(
      `Token a nastavenie nemôžu byť v tom istom súbore: ${paths.envFile}`,
    );
  }
  const tokenText = (await readPrivateFile(tokenFile)) ?? '';
  const inlineText = configured === '' ? (values['DISCORD_BOT_TOKEN'] ?? '') : '';
  return {
    exists: envText !== null || tokenText.trim() !== '',
    envText: envText ?? '',
    values,
    tokenFile,
    fileToken: parseBotToken(tokenText),
    inlineToken: parseBotToken(inlineText),
  };
};
