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

const PRINTABLE = /^[\x21-\x7e]+$/;

export const parseBotToken = (content: string): string | null => {
  const token = content.trim();
  return PRINTABLE.test(token) ? token : null;
};

export const requireBotToken = (content: string): string => {
  const token = parseBotToken(content);
  if (token === null) {
    throw new ConfigurationError(
      'Token Discord bota je prázdny alebo obsahuje medzery či iné nepovolené znaky.',
    );
  }
  return token;
};

export const loadBotToken = async (env: BotTokenEnv): Promise<string> =>
  requireBotToken(await readSource(env));
