import type { AiRunnerRegistry } from '@relay/engine';
import {
  createLocalCore,
  type GoogleClientValues,
  type HistoryProgressSource,
  type LocalBackground,
  NamespacedSecretStore,
  SingleFlightOAuth,
  type SyncTrigger,
} from '@relay/local-runtime';
import { engineMailToolBackend } from '@relay/mcp-mail';
import { LOCAL_USER_ID } from '@relay/store-sqlite';
import type { UserSettings } from '@relay/shared/domain';
import { chatAwareMailTools } from '../ai/chat-aware-mail-tools';
import { DeferredMailToolBackend } from '../ai/deferred-mail-tool-backend';
import { deviceTimeZone } from '../ai/device-time-zone';
import { EngineLocalAiRuns } from '../ai/engine-local-ai-runs';
import { ServerSessions } from '../ai/remote/server-sessions';
import {
  chooseSocketPath,
  LocalMailToolsServer,
  type MailToolsEndpoint,
} from '../ai/local-mail-tools-server';
import { createGoogleClientConfigSource } from '../oauth/create-google-client-config-source';
import { GoogleLoopbackFlow } from '../oauth/google-loopback-flow';
import { GoogleCalendarOAuthCoordinator } from '../oauth/google-calendar-oauth-coordinator';
import { createLauncher } from '../launcher/create-launcher';
import { ForgettingChatConnections } from '../launcher/forgetting-chat-connections';
import { ChatFileReader } from '../launcher/source/chat-file-reader';
import { MailFileReader } from '../launcher/source/mail-file-reader';
import { type AgentOverviewModule, createAgentOverview } from './agent-overview';
import { createAiRuntime } from './ai-runtime';
import type { MainProcessContext } from './compose-ipc';
import { createDesktopChat, type DesktopChat } from './desktop-chat';
import { createDiscordLaunch } from './discord-launch';
import { createDesktopCoreInput } from './desktop-core-input';
import { EngineGoogleCalendarConnector } from './google-calendar-connector';
import { createLocalEngine, type LocalEngine, openLocalDatabase } from './local-engine';
import type { LocalRuntimeInput } from './local-runtime-input';
import {
  createMainInfrastructure,
  createPlatformInfrastructure,
  type MainInfrastructure,
} from './main-infrastructure';

export interface LocalRuntime {
  readonly infrastructure: MainInfrastructure;
  readonly engine: LocalEngine;
  readonly aiRunners: AiRunnerRegistry;
  readonly serverSessions: ServerSessions;
  readonly background: LocalBackground;
  readonly ipc: Omit<MainProcessContext, 'app'>;
  readonly userSettings: () => Promise<UserSettings>;
  readonly sync: SyncTrigger;
  readonly history: HistoryProgressSource;
  readonly mailToolsEndpoint: MailToolsEndpoint | null;
  readonly chat: DesktopChat;
  readonly agents: Pick<AgentOverviewModule, 'changes' | 'isOpen'>;
  start(): Promise<void>;
  close(): Promise<void>;
}

const NO_BAKED_GOOGLE_CLIENT: GoogleClientValues = { clientId: undefined, clientSecret: undefined };

export const createLocalRuntime = (input: LocalRuntimeInput): LocalRuntime => {
  const platform = createPlatformInfrastructure(input);
  const serverSessions = new ServerSessions({
    secrets: platform.rendererSecrets,
    clock: input.clock,
    fetch: input.serverFetch,
  });
  const googleClient = createGoogleClientConfigSource({
    env: input.env,
    baked: input.bakedGoogleClient ?? NO_BAKED_GOOGLE_CLIENT,
    filePath: input.paths.googleClient,
  });
  const { runners: aiRunners, models: aiModels } = createAiRuntime(input);
  const local = openLocalDatabase(input.paths);
  const chat = createDesktopChat({
    runtime: input,
    platform,
    repositories: local.store.chat,
  });
  const mailToolsBackend = new DeferredMailToolBackend();
  const mailTools =
    input.mcpEntry === undefined || input.mcpEntry === null
      ? null
      : new LocalMailToolsServer(
          chooseSocketPath(input.paths.userData),
          mailToolsBackend,
          input.mcpEntry,
          chat.tools,
        );
  const flow = new GoogleLoopbackFlow(googleClient, input.opener, input.oauthTimeoutMs);
  const flights = new SingleFlightOAuth();
  const core = createLocalCore(
    createDesktopCoreInput({
      runtime: input,
      platform,
      store: local.store,
      googleClient,
      googleAuthorizer: flow,
      oauthFlights: flights,
      aiRunners,
      mailTools: mailTools === null ? null : chatAwareMailTools(mailTools, chat.offersTools),
    }),
  );
  const { services } = core;
  mailToolsBackend.bind(engineMailToolBackend(services, LOCAL_USER_ID, deviceTimeZone));
  const infrastructure = createMainInfrastructure(platform, core);
  const engine = createLocalEngine(local, core);
  const calendarOAuth = new GoogleCalendarOAuthCoordinator(
    flow,
    new EngineGoogleCalendarConnector(services, LOCAL_USER_ID),
    flights,
  );
  const agentOverview = createAgentOverview({
    configFile: input.paths.agentOverview,
    secrets: platform.agentOverviewSecrets,
    deviceSettings: platform.deviceSettings,
    opener: input.opener,
    timers: input.timers,
    clock: input.clock,
    logger: input.logger,
    ...(input.agentWork === undefined ? {} : { workFactories: input.agentWork }),
  });
  const launcher = createLauncher({
    directory: input.paths.userData,
    secrets: new NamespacedSecretStore(platform.secrets, 'launcher'),
    deviceSettings: platform.deviceSettings,
    files: {
      mail: new MailFileReader(services.attachments, LOCAL_USER_ID),
      slack: new ChatFileReader(chat.runtime.services.files),
    },
    clock: input.clock,
    logger: input.logger,
  });
  const discordLaunch =
    input.discordService === undefined
      ? null
      : createDiscordLaunch({
          userData: input.paths.userData,
          secrets: new NamespacedSecretStore(platform.secrets, 'discord-launch'),
          deviceSettings: platform.deviceSettings,
          service: input.discordService,
          env: input.env,
          timers: input.timers,
          clock: input.clock,
          logger: input.logger,
        });
  return {
    infrastructure,
    engine,
    aiRunners,
    serverSessions,
    background: core.background,
    userSettings: () => services.settings.get(LOCAL_USER_ID),
    sync: core.sync,
    history: core.history,
    mailToolsEndpoint: mailTools?.endpoint ?? null,
    chat,
    agents: agentOverview,
    ipc: {
      logger: input.logger.child({ component: 'ipc' }),
      deviceSettings: platform.deviceSettings,
      secrets: platform.rendererSecrets,
      sessions: serverSessions,
      oauth: core.oauth,
      calendarOAuth,
      agentOverview: agentOverview.handlers,
      agentWork: agentOverview.work,
      ai: {
        registry: aiRunners,
        models: aiModels,
        gate: core.aiGate,
        runs: new EngineLocalAiRuns(services, LOCAL_USER_ID),
      },
      local: {
        userId: LOCAL_USER_ID,
        services,
        sync: core.sync,
        history: core.history,
        hub: core.hub,
      },
      launcher: launcher.handlers,
      ...(discordLaunch === null ? {} : { discordLaunch: discordLaunch.handlers }),
      chat: {
        gate: chat.runtime.gate,
        hub: chat.runtime.hub,
        services: {
          ...chat.runtime.services,
          connections: new ForgettingChatConnections(
            chat.runtime.services.connections,
            launcher.slackHistory,
          ),
        },
      },
    },
    start: async () => {
      await core.start();
      await chat.runtime.start();
      await mailTools?.listen();
      await agentOverview.start();
      discordLaunch?.start();
    },
    close: async () => {
      const discordStopped = discordLaunch?.close();
      await agentOverview.close();
      await chat.runtime.close();
      await core.close();
      await mailTools?.close();
      engine.close();
      await discordStopped;
    },
  };
};
