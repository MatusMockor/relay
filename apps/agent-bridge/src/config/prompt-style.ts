import { readFile } from 'node:fs/promises';
import { DEFAULT_PROMPT_STYLE, type PromptStyle } from '@relay/agent-launch';
import type { BridgeEnv } from './bridge-env';
import { ConfigurationError } from './configuration-error';

const MAX_STYLE_LENGTH = 4_000;

export const loadPromptStyle = async (
  env: Pick<BridgeEnv, 'AGENT_BRIDGE_STYLE_FILE'>,
): Promise<PromptStyle> => {
  const path = env.AGENT_BRIDGE_STYLE_FILE;
  if (path === undefined) {
    return DEFAULT_PROMPT_STYLE;
  }
  const content = await readFile(path, 'utf8').catch(() => {
    throw new ConfigurationError(`AGENT_BRIDGE_STYLE_FILE: súbor ${path} sa nedá prečítať.`);
  });
  const discord = content.trim();
  if (discord === '' || discord.length > MAX_STYLE_LENGTH) {
    throw new ConfigurationError(
      `AGENT_BRIDGE_STYLE_FILE: text štýlu musí mať 1 až ${MAX_STYLE_LENGTH} znakov.`,
    );
  }
  return { ...DEFAULT_PROMPT_STYLE, discord };
};
