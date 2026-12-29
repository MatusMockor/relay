import { homedir } from 'node:os';
import {
  type Clock,
  HttpsFileFetcher,
  ImageAttacher,
  isLoopbackUrl,
  LaunchService,
  ProjectRegistrar,
} from '@relay/agent-launch';
import type { BridgeConfig } from '../config/bridge-config';
import { DISCORD_ATTACHMENT_HOSTS, type GatewayFatalReason, createDiscordBridge } from '../discord';
import { LocalFolders } from '../folders/local-folders';
import type { BridgeLog } from '../logging';
import {
  SqliteDefaultModelRepository,
  SqliteIdentifyWindowRepository,
  SqliteLaunchPreferenceRepository,
  SqliteLaunchRecordRepository,
  SqliteMessageArchiveRepository,
  openBridgeDatabase,
} from '../persistence';
import { BridgeApp } from '../runtime/bridge-app';
import { SessionWatch } from '../runtime/session-watch';
import { createT3Services } from './create-t3-services';

export interface BridgeAppOptions {
  readonly config: BridgeConfig;
  readonly clock: Clock;
  readonly log: BridgeLog;
  readonly onFatal: (reason: GatewayFatalReason) => void;
  readonly discordApiUrl?: string;
}

export const createBridgeApp = async (options: BridgeAppOptions): Promise<BridgeApp> => {
  const { config, clock, log, onFatal, discordApiUrl } = options;
  const { client, sessions, directory } = createT3Services({ config, clock });
  const database = await openBridgeDatabase(config.dataDir);
  const files = new HttpsFileFetcher({ allowedHosts: { discord: DISCORD_ATTACHMENT_HOSTS } });
  const launcher = new LaunchService({
    client,
    sessions,
    records: new SqliteLaunchRecordRepository(database.db),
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
    identifyWindows: new SqliteIdentifyWindowRepository(database.db),
    clock,
    log,
    onFatal,
    ...(discordApiUrl !== undefined && { apiUrl: discordApiUrl }),
  });
  const sessionWatch = new SessionWatch({ sessions, clock, log });
  return new BridgeApp({ sessionWatch, directory, discord, database, log });
};
