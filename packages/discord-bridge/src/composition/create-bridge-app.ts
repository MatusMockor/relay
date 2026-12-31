import { homedir } from 'node:os';
import {
  type Clock,
  HttpsFileFetcher,
  ImageAttacher,
  isLoopbackUrl,
  LaunchService,
  ProjectRegistrar,
  type T3SessionStore,
} from '@relay/agent-launch';
import type { BridgeConfig } from '../config/bridge-config';
import { DISCORD_ATTACHMENT_HOSTS, type GatewayFatalReason, createDiscordBridge } from '../discord';
import { LocalFolders } from '../folders/local-folders';
import type { BridgeLog } from '../logging';
import {
  SqliteDefaultModelRepository,
  SqliteLaunchDetailsRepository,
  SqliteLaunchPreferenceRepository,
  SqliteLaunchRecordRepository,
  SqliteMessageArchiveRepository,
  createIdentifyWindows,
  openBridgeDatabase,
} from '../persistence';
import { BridgeApp } from '../runtime/bridge-app';
import { SessionWatch } from '../runtime/session-watch';
import { createT3Services } from './create-t3-services';
import { ReportedLaunchRecords } from './reported-launch-records';

export interface BridgeAppOptions {
  readonly config: BridgeConfig;
  readonly clock: Clock;
  readonly log: BridgeLog;
  readonly onFatal: (reason: GatewayFatalReason) => void;
  readonly t3Sessions?: T3SessionStore | undefined;
  readonly discordApiUrl?: string;
  readonly signInAdvice?: string;
}

export const createBridgeApp = async (options: BridgeAppOptions): Promise<BridgeApp> => {
  const { config, clock, log, onFatal, t3Sessions, discordApiUrl, signInAdvice } = options;
  const { client, sessions, directory } = createT3Services({ config, clock, t3Sessions });
  const database = await openBridgeDatabase(config.dataDir, config.migrationsFolder);
  const files = new HttpsFileFetcher({ allowedHosts: { discord: DISCORD_ATTACHMENT_HOSTS } });
  const launcher = new LaunchService({
    client,
    sessions,
    records: new ReportedLaunchRecords(new SqliteLaunchRecordRepository(database.db), log),
    images: new ImageAttacher(client, files),
    clock,
    replyStyles: config.replyStyles,
  });
  const discord = createDiscordBridge({
    token: config.botToken,
    applicationId: config.applicationId,
    ownerId: config.ownerId,
    directory,
    registry: new ProjectRegistrar({ client, sessions, lists: directory }),
    localFolders: isLoopbackUrl(config.t3McpUrl) ? new LocalFolders(homedir()) : null,
    launcher,
    preferences: new SqliteLaunchPreferenceRepository(database.db),
    defaultModels: new SqliteDefaultModelRepository(database.db),
    archive: new SqliteMessageArchiveRepository(database.db),
    details: new SqliteLaunchDetailsRepository(database.db),
    identifyWindows: createIdentifyWindows(config.sharedDir, database.db),
    clock,
    log,
    onFatal,
    ...(discordApiUrl !== undefined && { apiUrl: discordApiUrl }),
    ...(signInAdvice !== undefined && { signInAdvice }),
  });
  const sessionWatch = new SessionWatch({ sessions, clock, log });
  return new BridgeApp({ sessionWatch, directory, discord, database, log });
};
