import {
  KeyedTurns,
  type AgentDirectory,
  type AgentLauncher,
  type Clock,
  type DefaultModelRepository,
  type LaunchPreferenceRepository,
  type LaunchReconciler,
  type MachineReporter,
  type MessageArchiveRepository,
  type ProjectAccess,
  type ProjectRegistry,
} from '@relay/agent-launch';
import { DraftStore } from './draft/draft-store';
import type { BackoffPolicy } from './gateway/backoff';
import type { GatewayFatalReason } from './gateway/gateway-failure';
import { GatewaySession } from './gateway/gateway-session';
import type { IdentifyWindowRepository } from './gateway/identify-window';
import { AddProjectControls } from './interaction/add-project-controls';
import { CommandRouter } from './interaction/command-router';
import { ComponentRouter } from './interaction/component-router';
import { DraftCancellation } from './interaction/draft-cancellation';
import { DraftPresenter } from './interaction/draft-presenter';
import { InteractionHandler } from './interaction/interaction-handler';
import { SelectionCommands } from './interaction/selection-commands';
import { DEFER_AFTER_MS, TimedResponse } from './interaction/timed-response';
import { EarlierLaunch } from './launch/earlier-launch';
import type { LaunchDetailsRepository } from './launch/launch-details';
import { LaunchDetailsKeeper } from './launch/launch-details-keeper';
import { LaunchJournal } from './launch/launch-journal';
import { LaunchRunner } from './launch/launch-runner';
import type { DiscordLog } from './log';
import { CatalogLoader } from './picker/catalog';
import { PickerPreferences } from './picker/picker-preferences';
import { PickerService } from './picker/picker-service';
import { AddProjectService } from './projects/add-project-service';
import { FolderAccess } from './projects/folder-access';
import type { FolderBrowser } from './projects/folder-browser';
import { DISCORD_API_URL, createGuardedRest } from './rest/guarded-rest';
import { InteractionApi } from './rest/interaction-api';
import { interactionRoutes } from './rest/route-policy';
import { MessageSelection } from './selection/message-selection';
import { UsedMessages } from './selection/used-messages';
import { TERMINAL_SIGN_IN } from './view/sign-in-advice';
import { PendingWork } from '../runtime/pending-work';
import { STOP_GRACE_MS } from '../runtime/stop-grace';

export interface DiscordBridgeOptions {
  token: string;
  applicationId: string;
  ownerId: string;
  directory: AgentDirectory & MachineReporter & ProjectAccess;
  registry: ProjectRegistry;
  localFolders: FolderBrowser | null;
  launcher: AgentLauncher & LaunchReconciler;
  preferences: LaunchPreferenceRepository;
  defaultModels: DefaultModelRepository;
  archive: MessageArchiveRepository;
  details: LaunchDetailsRepository;
  identifyWindows: IdentifyWindowRepository;
  clock: Clock;
  log: DiscordLog;
  onFatal: (reason: GatewayFatalReason) => void;
  apiUrl?: string;
  signInAdvice?: string;
  backoff?: Partial<BackoffPolicy>;
  deferAfterMs?: number;
  stopGraceMs?: number;
  closeGraceMs?: number;
  pruneEveryMs?: number;
}

export interface DiscordBridge {
  start(): Promise<void>;
  stop(): Promise<void>;
}

const createInteractionHandler = (
  options: DiscordBridgeOptions,
  apiUrl: string,
  details: LaunchDetailsKeeper,
): InteractionHandler => {
  const { token, applicationId, ownerId, launcher, archive, clock, log } = options;
  const { preferences, defaultModels, registry, localFolders } = options;
  const rest = createGuardedRest({ token, apiUrl, policy: interactionRoutes(applicationId) });
  const api = new InteractionApi(rest, applicationId);
  const responses = new TimedResponse(api, options.deferAfterMs ?? DEFER_AFTER_MS);
  const drafts = new DraftStore(clock, options.signInAdvice ?? TERMINAL_SIGN_IN);
  const turns = new KeyedTurns();
  const channels = new KeyedTurns();
  const selection = new MessageSelection(clock);
  const catalogs = new CatalogLoader(options.directory, log);
  const selecting = new SelectionCommands({ responses, selection, channels });
  const used = new UsedMessages(selection, channels);
  const journal = new LaunchJournal({
    launches: launcher,
    preferences,
    archive,
    clock,
    log,
  });
  const earlier = new EarlierLaunch({ launcher, journal, used, log });
  const picker = new PickerService({
    drafts,
    catalogs,
    preferences: new PickerPreferences({ preferences, defaultModels, log }),
    earlier,
    log,
  });
  const presenter = new DraftPresenter(drafts, turns);
  const runner = new LaunchRunner({
    drafts,
    turns,
    used,
    launcher,
    journal,
    details,
    earlier,
    log,
  });
  return new InteractionHandler({
    access: { applicationId, ownerId },
    api,
    commands: new CommandRouter({ api, responses, drafts, selection, selecting, channels, picker }),
    components: new ComponentRouter({
      api,
      responses,
      drafts,
      turns,
      selecting,
      picker,
      runner,
      presenter,
      adding: new AddProjectControls(
        new AddProjectService({
          drafts,
          registry,
          folders: new FolderAccess(localFolders),
          log,
        }),
        presenter,
      ),
      cancellation: new DraftCancellation(drafts, used),
      log,
    }),
    log,
  });
};

export const createDiscordBridge = (options: DiscordBridgeOptions): DiscordBridge => {
  const apiUrl = options.apiUrl ?? DISCORD_API_URL;
  const details = new LaunchDetailsKeeper(options);
  const handler = createInteractionHandler(options, apiUrl, details);
  const pending = new PendingWork();
  const gateway = new GatewaySession({
    token: options.token,
    applicationId: options.applicationId,
    identifyWindows: options.identifyWindows,
    clock: options.clock,
    apiUrl,
    log: options.log,
    onInteraction: (payload) => {
      pending.track(handler.handle(payload));
    },
    onFatal: options.onFatal,
    ...(options.backoff && { backoff: options.backoff }),
    ...(options.closeGraceMs !== undefined && { closeGraceMs: options.closeGraceMs }),
  });
  return {
    start: async () => {
      await details.start();
      await gateway.start();
    },
    stop: async () => {
      details.stop();
      await gateway.stop();
      const count = await pending.settle(options.stopGraceMs ?? STOP_GRACE_MS);
      if (count > 0) {
        options.log.write({ event: 'work-abandoned', count });
      }
    },
  };
};
