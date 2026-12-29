import {
  CachedAgentDirectory,
  type Clock,
  T3McpClient,
  T3SessionService,
} from '@relay/agent-launch';
import { machineLabelOf } from './mcp-address';
import type { T3ConnectionStore } from './t3-connection-store';

const ANSWER_WITHIN_MS = 12_000;

export interface T3AccessOptions {
  readonly mcpUrl: string;
  readonly connections: T3ConnectionStore;
  readonly clock: Clock;
  readonly clientName: string;
}

export interface T3Access {
  readonly sessions: T3SessionService;
  readonly client: T3McpClient;
  readonly directory: CachedAgentDirectory;
}

export const createT3Access = (options: T3AccessOptions): T3Access => {
  const { clientName, clock, connections, mcpUrl } = options;
  const sessions = new T3SessionService({ mcpUrl, store: connections.sessionsOf(mcpUrl), clock });
  const client = new T3McpClient({ mcpUrl, tokens: sessions, clientName });
  const directory = new CachedAgentDirectory({
    client,
    sessions,
    clock,
    localLabel: machineLabelOf(mcpUrl),
    answerWithinMs: ANSWER_WITHIN_MS,
  });
  return { sessions, client, directory };
};
