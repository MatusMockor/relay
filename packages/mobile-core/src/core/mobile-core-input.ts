import { attachmentReadLimit, type Clock, type Logger, type SourceFetchLimit } from '@relay/engine';
import {
  DeviceSettingsStore,
  disabledExtensions,
  type HistoryCadence,
  type ImapResponseLimits,
  type LocalCoreInput,
  type LocalStore,
  noUploadAttachments,
  type PowerEvents,
  RandomIdGenerator,
  refusingGoogleAuthorizer,
  type Timers,
  unavailableUnsubscribeSender,
  unconfiguredGoogleClient,
} from '@relay/local-runtime';
import {
  DEFAULT_DEVICE_SETTINGS,
  type DeviceSettings,
  DeviceSettingsSchema,
  MAX_ATTACHMENT_BYTES,
} from '@relay/shared/domain';
import { LOCAL_USER_ID } from '@relay/store-sqlite/expo';
import { RemoteJsonDocument, RemoteSecretStore } from './core-ports';
import type { PlatformCalls } from './platform-calls';

export const MOBILE_DEVICE_SETTINGS: DeviceSettings = {
  ...DEFAULT_DEVICE_SETTINGS,
  offlineWindow: '3m',
};

export const MOBILE_REMOTE_BODY_MAX_BYTES = 4_000_000;

export const MOBILE_SYNC_SOURCE_LIMIT: SourceFetchLimit = {
  maxSourceBytes: 500_000,
  maxBatchBytes: 4_000_000,
};

export const MOBILE_SOURCE_FALLBACK_MAX_BYTES = 4_000_000;

const MOBILE_MAX_LITERAL_BYTES = attachmentReadLimit(MAX_ATTACHMENT_BYTES).maxSourceBytes;

export const MOBILE_IMAP_LIMITS: ImapResponseLimits = {
  maxLiteralBytes: MOBILE_MAX_LITERAL_BYTES,
  maxResponseBytes: MOBILE_MAX_LITERAL_BYTES + 1_048_576,
};

export interface MobileCoreDeps {
  readonly store: LocalStore;
  readonly calls: PlatformCalls;
  readonly power: PowerEvents;
  readonly logger: Logger;
  readonly clock: Clock;
  readonly timers: Timers;
}

export interface MobileCoreOptions {
  readonly historyCadence?: Partial<HistoryCadence>;
}

export const mobileCoreInput = (
  deps: MobileCoreDeps,
  options: MobileCoreOptions = {},
): LocalCoreInput => ({
  userId: LOCAL_USER_ID,
  store: deps.store,
  secrets: new RemoteSecretStore(deps.calls),
  deviceSettings: new DeviceSettingsStore(
    new RemoteJsonDocument(deps.calls, 'device-settings', DeviceSettingsSchema),
    MOBILE_DEVICE_SETTINGS,
  ),
  attachments: noUploadAttachments,
  ids: new RandomIdGenerator(),
  clock: deps.clock,
  logger: deps.logger,
  timers: deps.timers,
  remoteBodyMaxBytes: MOBILE_REMOTE_BODY_MAX_BYTES,
  imapLimits: MOBILE_IMAP_LIMITS,
  syncSourceLimit: MOBILE_SYNC_SOURCE_LIMIT,
  sourceFallbackMaxBytes: MOBILE_SOURCE_FALLBACK_MAX_BYTES,
  power: deps.power,
  googleClient: unconfiguredGoogleClient,
  googleAuthorizer: refusingGoogleAuthorizer,
  unsubscribeSender: unavailableUnsubscribeSender,
  extensions: disabledExtensions(),
  ...(options.historyCadence === undefined ? {} : { historyCadence: options.historyCadence }),
});
