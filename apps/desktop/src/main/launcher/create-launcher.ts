import type { Clock, Logger } from '@relay/engine';
import type { DeviceSettingsStore, SecretStore } from '@relay/local-runtime';
import type { LaunchServiceOptions } from '@relay/agent-launch';
import { randomUUID } from 'node:crypto';
import { join } from 'node:path';
import { JsonFile } from '../storage/json-file';
import { VisibilityGuard } from '../visibility/visibility-guard';
import { LaunchDesk } from './launch-desk';
import { LaunchDraftStore } from './launch-draft-store';
import { LauncherCatalogReader } from './launcher-catalog';
import { LauncherConnections } from './launcher-connections';
import type { LauncherHandlerDeps } from './launcher-handlers';
import { LauncherModelDesk } from './launcher-models';
import { LauncherProjectDesk } from './launcher-projects';
import { launcherHidden } from './launcher-visibility';
import {
  JsonLaunchPreferences,
  LaunchPreferencesSchema,
} from './persistence/json-launch-preferences';
import { JsonLaunchRecords, LaunchRecordsSchema } from './persistence/json-launch-records';
import { SignInAttempts } from './sign-in-attempts';
import { SlackLaunchHistory } from './slack-launch-history';
import { type LauncherFileReaders, RelayFileFetcher } from './source/launcher-file-reader';
import { T3ConnectionStore } from './t3/t3-connection-store';
import { T3_CLIENT_NAME, T3Runtimes } from './t3/t3-runtimes';

export interface LauncherInput {
  readonly directory: string;
  readonly secrets: SecretStore;
  readonly deviceSettings: DeviceSettingsStore;
  readonly files: LauncherFileReaders;
  readonly clock: Clock;
  readonly logger: Logger;
  readonly launch?: Pick<LaunchServiceOptions, 'delay' | 'lookupWaitsMs'>;
}

export interface Launcher {
  readonly handlers: LauncherHandlerDeps;
  readonly slackHistory: SlackLaunchHistory;
}

export const createLauncher = (input: LauncherInput): Launcher => {
  const { clock, deviceSettings, directory } = input;
  const logger = input.logger.child({ component: 'launcher' });
  const visibility = new VisibilityGuard(deviceSettings, launcherHidden);
  const connections = new T3ConnectionStore(input.secrets);
  const records = new JsonLaunchRecords(
    new JsonFile(join(directory, 'launcher-records.json'), LaunchRecordsSchema),
  );
  const preferences = new JsonLaunchPreferences(
    new JsonFile(join(directory, 'launcher-preferences.json'), LaunchPreferencesSchema),
  );
  const runtimes = new T3Runtimes({
    connections,
    clock,
    records,
    files: new RelayFileFetcher(input.files),
    ...(input.launch === undefined ? {} : { launch: input.launch }),
  });
  return {
    handlers: {
      visibility,
      connections: new LauncherConnections({
        store: connections,
        attempts: new SignInAttempts(visibility),
        clock,
        logger,
        clientName: T3_CLIENT_NAME,
      }),
      catalog: new LauncherCatalogReader(runtimes),
      projects: new LauncherProjectDesk(runtimes),
      models: new LauncherModelDesk({ runtimes, defaultModels: preferences }),
      desk: new LaunchDesk({
        drafts: new LaunchDraftStore(randomUUID),
        runtimes,
        preferences,
        defaultModels: preferences,
        logger,
      }),
    },
    slackHistory: new SlackLaunchHistory({ records, preferences, clock, logger }),
  };
};
