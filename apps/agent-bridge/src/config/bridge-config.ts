import type { PromptStyle } from '@relay/agent-launch';
import { loadBotToken } from './bot-token';
import { parseBridgeEnv } from './bridge-env';
import { loadPromptStyle } from './prompt-style';

export interface BridgeConfig {
  readonly applicationId: string;
  readonly ownerId: string;
  readonly botToken: string;
  readonly t3McpUrl: string;
  readonly dataDir: string;
  readonly style: PromptStyle;
}

export const loadBridgeConfig = async (
  raw: Readonly<Record<string, unknown>>,
): Promise<BridgeConfig> => {
  const env = parseBridgeEnv(raw);
  return {
    applicationId: env.DISCORD_APPLICATION_ID,
    ownerId: env.DISCORD_OWNER_ID,
    botToken: await loadBotToken(env),
    t3McpUrl: env.T3_MCP_URL,
    dataDir: env.AGENT_BRIDGE_DATA_DIR,
    style: await loadPromptStyle(env),
  };
};
