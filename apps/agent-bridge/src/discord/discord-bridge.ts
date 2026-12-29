import type {
  AgentDirectory,
  AgentLauncher,
  Clock,
  LaunchPreferenceRepository,
  MessageArchiveRepository,
} from '@relay/agent-launch';
import { DraftStore } from './draft/draft-store';
import type { BackoffPolicy } from './gateway/backoff';
import type { GatewayFatalReason } from './gateway/gateway-failure';
import { GatewaySession } from './gateway/gateway-session';
import { CommandRouter } from './interaction/command-router';
import { ComponentRouter } from './interaction/component-router';
import { InteractionHandler } from './interaction/interaction-handler';
import { DEFER_AFTER_MS, TimedResponse } from './interaction/timed-response';
import { LaunchJournal } from './launch/launch-journal';
import { LaunchRunner } from './launch/launch-runner';
import type { DiscordLog } from './log';
import { CatalogLoader } from './picker/catalog';
import { PickerService } from './picker/picker-service';
import { DISCORD_API_URL, createGuardedRest } from './rest/guarded-rest';
import { InteractionApi } from './rest/interaction-api';
import { interactionRoutes } from './rest/route-policy';
import { MessageSelection } from './selection/message-selection';

export interface DiscordBridgeOptions {
  token: string;
  applicationId: string;
  ownerId: string;
  directory: AgentDirectory;
  launcher: AgentLauncher;
  preferences: LaunchPreferenceRepository;
  archive: MessageArchiveRepository;
  clock: Clock;
  log: DiscordLog;
  onFatal: (reason: GatewayFatalReason) => void;
  apiUrl?: string;
  backoff?: BackoffPolicy;
  deferAfterMs?: number;
}

export interface DiscordBridge {
  start(): Promise<void>;
  stop(): Promise<void>;
}

const createInteractionHandler = (
  options: DiscordBridgeOptions,
  apiUrl: string,
): InteractionHandler => {
  const { token, applicationId, ownerId, preferences, archive, clock, log } = options;
  const rest = createGuardedRest({ token, apiUrl, policy: interactionRoutes(applicationId) });
  const api = new InteractionApi(rest, applicationId);
  const responses = new TimedResponse(api, options.deferAfterMs ?? DEFER_AFTER_MS);
  const drafts = new DraftStore(clock);
  const selection = new MessageSelection(clock);
  const catalogs = new CatalogLoader(options.directory, log);
  const picker = new PickerService({ drafts, catalogs, preferences, log });
  const journal = new LaunchJournal({ preferences, archive, clock, log });
  const runner = new LaunchRunner({
    api,
    drafts,
    selection,
    launcher: options.launcher,
    journal,
    log,
  });
  return new InteractionHandler({
    access: { applicationId, ownerId },
    api,
    commands: new CommandRouter({ api, responses, drafts, selection, picker }),
    components: new ComponentRouter({ api, responses, drafts, selection, picker, runner }),
    log,
  });
};

export const createDiscordBridge = (options: DiscordBridgeOptions): DiscordBridge => {
  const apiUrl = options.apiUrl ?? DISCORD_API_URL;
  const handler = createInteractionHandler(options, apiUrl);
  return new GatewaySession({
    token: options.token,
    apiUrl,
    log: options.log,
    onInteraction: (payload) => void handler.handle(payload),
    onFatal: options.onFatal,
    ...(options.backoff && { backoff: options.backoff }),
  });
};
