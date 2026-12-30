import type { Clock, IdGenerator, Logger } from '@relay/engine';
import {
  DeviceSettingsStore,
  type EventHub,
  type LocalCore,
  NamespacedSecretStore,
  RandomIdGenerator,
  type SecretStore,
  type SecretStoreCredentialVault,
} from '@relay/local-runtime';
import { DeviceSettingsSchema } from '@relay/shared/domain';
import type { RealtimeEvent } from '@relay/shared/realtime';
import type { SecretCipher } from '../platform/secret-cipher';
import { EncryptedFileSecretStore } from '../secure/encrypted-file-secret-store';
import { SecretStoreCalendarFeedSecrets } from '../secure/secret-store-calendar-feed-secrets';
import { SecretStoreChatSecrets } from '../secure/secret-store-chat-secrets';
import { SecretStoreGoogleCalendarCredentials } from '../secure/secret-store-google-calendar-credentials';
import { SecretStoreTaskSystemSecrets } from '../secure/secret-store-task-system-secrets';
import { JsonFile } from '../storage/json-file';
import type { LocalPaths } from './local-paths';

export interface MainInfrastructureInput {
  readonly paths: LocalPaths;
  readonly cipher: SecretCipher;
  readonly clock: Clock;
  readonly logger: Logger;
}

export interface PlatformInfrastructure {
  readonly paths: LocalPaths;
  readonly clock: Clock;
  readonly logger: Logger;
  readonly ids: IdGenerator;
  readonly secrets: SecretStore;
  readonly rendererSecrets: SecretStore;
  readonly calendarFeeds: SecretStoreCalendarFeedSecrets;
  readonly googleCalendarCredentials: SecretStoreGoogleCalendarCredentials;
  readonly taskSystemSecrets: SecretStoreTaskSystemSecrets;
  readonly agentOverviewSecrets: SecretStore;
  readonly chatSecrets: SecretStoreChatSecrets;
  readonly deviceSettings: DeviceSettingsStore;
}

export interface MainInfrastructure
  extends Omit<PlatformInfrastructure, 'secrets' | 'chatSecrets'> {
  readonly hub: EventHub<RealtimeEvent>;
  readonly vault: SecretStoreCredentialVault;
}

export const createPlatformInfrastructure = (
  input: MainInfrastructureInput,
): PlatformInfrastructure => {
  const secrets = new EncryptedFileSecretStore(input.paths.secrets, input.cipher);
  return {
    paths: input.paths,
    clock: input.clock,
    logger: input.logger,
    ids: new RandomIdGenerator(),
    secrets,
    rendererSecrets: new NamespacedSecretStore(secrets, 'renderer'),
    calendarFeeds: new SecretStoreCalendarFeedSecrets(
      new NamespacedSecretStore(secrets, 'calendar-feeds'),
    ),
    googleCalendarCredentials: new SecretStoreGoogleCalendarCredentials(
      new NamespacedSecretStore(secrets, 'google-calendar'),
    ),
    taskSystemSecrets: new SecretStoreTaskSystemSecrets(
      new NamespacedSecretStore(secrets, 'task-systems'),
    ),
    agentOverviewSecrets: new NamespacedSecretStore(secrets, 'agent-overview'),
    chatSecrets: new SecretStoreChatSecrets(new NamespacedSecretStore(secrets, 'chat')),
    deviceSettings: new DeviceSettingsStore(
      new JsonFile(input.paths.deviceSettings, DeviceSettingsSchema),
    ),
  };
};

export const createMainInfrastructure = (
  platform: PlatformInfrastructure,
  core: Pick<LocalCore, 'hub' | 'vault'>,
): MainInfrastructure => ({
  paths: platform.paths,
  clock: platform.clock,
  logger: platform.logger,
  ids: platform.ids,
  hub: core.hub,
  rendererSecrets: platform.rendererSecrets,
  vault: core.vault,
  calendarFeeds: platform.calendarFeeds,
  googleCalendarCredentials: platform.googleCalendarCredentials,
  taskSystemSecrets: platform.taskSystemSecrets,
  agentOverviewSecrets: platform.agentOverviewSecrets,
  deviceSettings: platform.deviceSettings,
});
