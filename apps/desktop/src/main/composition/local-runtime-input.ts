import type { CliDetector } from '@relay/ai';
import type {
  AiRunnerRegistry,
  ChatProviderRegistry,
  Clock,
  HistoryOptions,
  Logger,
  TaskSystemAdapterRegistry,
} from '@relay/engine';
import type {
  ChatCadence,
  GoogleClientValues,
  HistoryCadence,
  PowerEvents,
  Timers,
  UrlOpener,
} from '@relay/local-runtime';
import type { AgentWorkFactories } from '../agent-work/agent-work-sources';
import type { FetchLike } from '../ai/remote/server-session';
import type { McpEntryCommand } from '../ai/local-mail-tools-server';
import type { SecretCipher } from '../platform/secret-cipher';
import type { DiscordServiceInput } from './discord-launch';
import type { LocalPaths } from './local-paths';

export interface LocalRuntimeInput {
  readonly paths: LocalPaths;
  readonly cipher: SecretCipher;
  readonly power: PowerEvents;
  readonly opener: UrlOpener;
  readonly timers: Timers;
  readonly clock: Clock;
  readonly logger: Logger;
  readonly env: Readonly<Record<string, string | undefined>>;
  readonly bakedGoogleClient?: GoogleClientValues;
  readonly aiRunners?: AiRunnerRegistry;
  readonly aiDetector?: CliDetector;
  readonly taskSystems?: TaskSystemAdapterRegistry;
  readonly chatProviders?: ChatProviderRegistry;
  readonly chatCadence?: Partial<ChatCadence>;
  readonly agentWork?: AgentWorkFactories;
  readonly mcpEntry?: McpEntryCommand | null;
  readonly discordService?: DiscordServiceInput;
  readonly oauthTimeoutMs?: number;
  readonly allowPlaintextMail?: boolean;
  readonly verifyGoogleAccounts?: boolean;
  readonly serverFetch?: FetchLike;
  readonly historyCadence?: Partial<HistoryCadence>;
  readonly historyOptions?: Partial<HistoryOptions>;
}
