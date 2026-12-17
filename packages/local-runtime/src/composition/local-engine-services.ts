import {
  createEngineServices,
  type EngineServices,
  type EventPublisher,
  type Repositories,
} from '@relay/engine';
import {
  HttpsUnsubscribeSender,
  isUnsafeRegex,
  MailparserAttachmentExtractor,
  type TokenTransport,
} from '@relay/mail-core';
import type { SecretStoreCredentialVault } from '../secrets/secret-store-credential-vault';
import { DeviceOfflineWindow } from '../settings/device-offline-window';
import type { LocalCoreInput } from './local-core-input';
import { localSyncOptions } from './local-sync-options';
import { createMailAdapters, type MailAdapters } from './mail-adapters';

export interface LocalEngineShared {
  readonly vault: SecretStoreCredentialVault;
  readonly publisher: EventPublisher;
  readonly tokenTransport: TokenTransport;
}

export interface LocalEngineServices {
  readonly services: EngineServices;
  readonly repositories: Repositories;
  readonly mail: MailAdapters;
}

export const createLocalEngineServices = (
  input: LocalCoreInput,
  shared: LocalEngineShared,
): LocalEngineServices => {
  const { store, extensions } = input;
  const mail = createMailAdapters({
    vault: shared.vault,
    clock: input.clock,
    ids: input.ids,
    messages: store.repositories.messages,
    googleClient: input.googleClient,
    tokenTransport: shared.tokenTransport,
    allowPlaintext: input.allowPlaintextMail ?? false,
    ...(input.openTcp === undefined ? {} : { openTcp: input.openTcp }),
    ...(input.imapLimits === undefined ? {} : { imapLimits: input.imapLimits }),
    ...(input.imapCompression === undefined ? {} : { imapCompression: input.imapCompression }),
  });
  const attachments = input.attachments(store.attachmentReferences);
  const services = createEngineServices({
    repositories: store.repositories,
    unitOfWork: store.unitOfWork,
    ...mail,
    splitPatternPolicy: { isUnsafe: isUnsafeRegex },
    messageAttachmentLookup: store.messageAttachmentLookup,
    messageBodyRepairs: store.messageBodyRepairs,
    historyBackfills: store.historyBackfills,
    messageUids: store.messageUids,
    messageBodies: store.messageBodies,
    offlineWindow: new DeviceOfflineWindow(input.deviceSettings, input.clock),
    attachmentExtractor: input.attachmentExtractor ?? new MailparserAttachmentExtractor(),
    unsubscribeSender: input.unsubscribeSender ?? new HttpsUnsubscribeSender(),
    credentialVault: shared.vault,
    attachmentStore: attachments.store,
    attachmentBlobs: attachments.blobs,
    aiRunnerRegistry: extensions.aiRunnerRegistry,
    calendar: extensions.calendar,
    ...(extensions.googleCalendar === undefined
      ? {}
      : { googleCalendar: extensions.googleCalendar }),
    ...(extensions.taskSystems === undefined ? {} : { taskSystems: extensions.taskSystems }),
    eventPublisher: shared.publisher,
    clock: input.clock,
    idGenerator: input.ids,
    ...(input.intervalTimer === undefined ? {} : { intervalTimer: input.intervalTimer }),
    ...(input.scheduler === undefined ? {} : { scheduler: input.scheduler }),
    logger: input.logger.child({ component: 'engine' }),
    options: {
      aiRunnerLocation: 'local',
      settings: { pinnedAiLocation: 'local' },
      ai: { mailTools: extensions.mailTools },
      sync: localSyncOptions(input.historyOptions, input.syncSourceLimit),
      ...(input.remoteBodyMaxBytes === undefined
        ? {}
        : { bodies: { remoteReadMaxBytes: input.remoteBodyMaxBytes } }),
      ...(input.sourceFallbackMaxBytes === undefined && input.attachmentCacheBytes === undefined
        ? {}
        : {
            attachmentReads: {
              ...(input.sourceFallbackMaxBytes === undefined
                ? {}
                : { sourceFallbackMaxBytes: input.sourceFallbackMaxBytes }),
              ...(input.attachmentCacheBytes === undefined
                ? {}
                : { cacheBytes: input.attachmentCacheBytes }),
            },
          }),
      ...(extensions.googleSyncSeconds === undefined
        ? {}
        : { calendar: { googleSyncSeconds: extensions.googleSyncSeconds } }),
    },
  });
  return { services, repositories: store.repositories, mail };
};
