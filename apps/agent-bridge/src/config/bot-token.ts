import { readPrivateFile } from '../secrets/private-file';
import type { BridgeEnv } from './bridge-env';
import { ConfigurationError } from './configuration-error';

type BotTokenEnv = Pick<BridgeEnv, 'DISCORD_BOT_TOKEN' | 'DISCORD_BOT_TOKEN_FILE'>;

const readSource = async (env: BotTokenEnv): Promise<string> => {
  if (env.DISCORD_BOT_TOKEN_FILE === undefined) {
    return env.DISCORD_BOT_TOKEN ?? '';
  }
  const content = await readPrivateFile(env.DISCORD_BOT_TOKEN_FILE);
  if (content === null) {
    throw new ConfigurationError(
      `DISCORD_BOT_TOKEN_FILE: súbor ${env.DISCORD_BOT_TOKEN_FILE} neexistuje.`,
    );
  }
  return content;
};

export const loadBotToken = async (env: BotTokenEnv): Promise<string> => {
  const token = (await readSource(env)).trim();
  if (token === '' || /\s/.test(token)) {
    throw new ConfigurationError('Token Discord bota je prázdny alebo obsahuje medzery.');
  }
  return token;
};
