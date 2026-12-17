import type {
  AiMailToolsEndpoint,
  AttachmentBlobCatalog,
  AttachmentExtractor,
  AttachmentReferenceRepository,
  AttachmentStore,
  Clock,
  EngineDeps,
  HistoryOptions,
  IdGenerator,
  IntervalTimer,
  Logger,
  Scheduler,
  SourceFetchLimit,
  UnsubscribeSender,
} from '@relay/engine';
import type { ImapResponseLimits, TcpOpener, TokenTransport } from '@relay/mail-core';
import type { UserId } from '@relay/shared/domain';
import type { HistoryCadence } from '../background/history/history-cadence';
import type { GoogleAuthorizer } from '../oauth/google-authorizer';
import type { GoogleClientConfigSource } from '../oauth/google-client-config-source';
import type { SingleFlightOAuth } from '../oauth/single-flight-oauth';
import type { PowerEvents } from '../platform/power-events';
import type { Timers } from '../platform/timers';
import type { SecretStore } from '../secrets/secret-store';
import type { DeviceSettingsStore } from '../settings/device-settings-store';
import type { LocalStore } from '../store/local-store';

export type { ImapResponseLimits } from '@relay/mail-core';

export interface LocalEngineExtensions
  extends Pick<EngineDeps, 'aiRunnerRegistry' | 'calendar' | 'googleCalendar' | 'taskSystems'> {
  readonly mailTools: AiMailToolsEndpoint | null;
  readonly googleSyncSeconds?: number;
}

export interface LocalAttachments {
  readonly store: AttachmentStore;
  readonly blobs: AttachmentBlobCatalog;
}

export interface LocalCoreInput {
  readonly userId: UserId;
  readonly store: LocalStore;
  readonly secrets: SecretStore;
  readonly deviceSettings: DeviceSettingsStore;
  readonly attachments: (references: AttachmentReferenceRepository) => LocalAttachments;
  readonly ids: IdGenerator;
  readonly clock: Clock;
  readonly logger: Logger;
  readonly timers: Timers;
  readonly power: PowerEvents;
  readonly googleClient: GoogleClientConfigSource;
  readonly googleAuthorizer: GoogleAuthorizer;
  readonly tokenTransport?: TokenTransport;
  readonly oauthFlights?: SingleFlightOAuth;
  readonly openTcp?: TcpOpener;
  readonly scheduler?: Scheduler;
  readonly intervalTimer?: IntervalTimer;
  readonly unsubscribeSender?: UnsubscribeSender;
  readonly attachmentExtractor?: AttachmentExtractor;
  readonly allowPlaintextMail?: boolean;
  readonly remoteBodyMaxBytes?: number;
  readonly imapLimits?: ImapResponseLimits;
  readonly imapCompression?: boolean;
  readonly verifyGoogleAccounts?: boolean;
  readonly requireVerifiedGoogleIdentity?: boolean;
  readonly googleReconnect?: boolean;
  readonly historyCadence?: Partial<HistoryCadence>;
  readonly historyOptions?: Partial<HistoryOptions>;
  readonly syncSourceLimit?: SourceFetchLimit;
  readonly sourceFallbackMaxBytes?: number;
  readonly attachmentCacheBytes?: number;
  readonly extensions: LocalEngineExtensions;
}
