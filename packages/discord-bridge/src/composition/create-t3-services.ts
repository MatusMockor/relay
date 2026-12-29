import {
  CachedAgentDirectory,
  type Clock,
  type T3Client,
  type T3SessionStore,
  T3McpClient,
  T3SessionService,
} from '@relay/agent-launch';
import type { BridgeConfig } from '../config/bridge-config';
import { LAUNCH_TIMEOUT_MS } from '../runtime/stop-grace';
import { FileT3SessionStore } from '../secrets/file-t3-session-store';

export interface T3Services {
  readonly sessions: T3SessionService;
  readonly client: T3Client;
  readonly directory: CachedAgentDirectory;
}

export interface T3ServicesOptions {
  readonly config: Pick<BridgeConfig, 'dataDir' | 't3McpUrl'>;
  readonly clock: Clock;
  readonly t3Sessions?: T3SessionStore | undefined;
  readonly answerWithinMs?: number;
}

export const createT3Services = ({
  config,
  clock,
  t3Sessions,
  answerWithinMs,
}: T3ServicesOptions): T3Services => {
  const sessions = new T3SessionService({
    mcpUrl: config.t3McpUrl,
    store: t3Sessions ?? new FileT3SessionStore(config.dataDir),
    clock,
  });
  const client = new T3McpClient({
    mcpUrl: config.t3McpUrl,
    tokens: sessions,
    launchTimeoutMs: LAUNCH_TIMEOUT_MS,
  });
  const directory = new CachedAgentDirectory({
    client,
    sessions,
    clock,
    ...(answerWithinMs !== undefined && { answerWithinMs }),
  });
  return { sessions, client, directory };
};
