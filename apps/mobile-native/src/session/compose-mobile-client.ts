import { sendQueue } from '@relay/client';
import type { UrlOpener } from '@relay/local-runtime';
import type { CoreConnection, CoreLogLevel, MobileCoreOptions } from '@relay/mobile-core';
import Constants from 'expo-constants';
import { nativeBundleIdentifier } from '../../modules/relay-worker-glue';
import { nativeBackgroundTasks } from '../../modules/relay-worker-glue/background-tasks';
import { nativeRefreshTasks } from '../../modules/relay-worker-glue/refresh-tasks';
import type { BackgroundTime } from '../platform/background-time';
import { mobileCoreOptions } from '../core/core-options';
import { CORE_RUNTIME } from '../core/core-runtime-setting';
import type { MobilePlatform } from '../core/mobile-platform';
import { nativeAttachmentFiles } from '../core/native-attachment-files';
import { nativeRandomOf } from '../core/native-globals';
import { VersionedJournalFiles } from '../features/compose/journal-files';
import { createSendServices, type SendServices } from '../features/compose/send-services';
import { attachmentNonce } from '../platform/attachment-nonce';
import { devRoutes } from '../platform/dev-routes';
import { devTrust } from '../platform/dev-trust';
import { ExpoJournalFolder } from '../platform/expo-journal-folder';
import { FileJsonDocuments } from '../platform/file-json-documents';
import { googlePlatformServices } from '../platform/google-platform-services';
import { KeychainSecretStore } from '../platform/keychain-secret-store';
import { LinkingUrlOpener } from '../platform/linking-url-opener';
import { shareFile } from '../platform/share-file';
import { TcpRawSocketFactory } from '../platform/tcp-raw-socket-factory';
import { composeSession, type SessionParts } from './compose-session';
import { CORE_TRANSPORTS } from './core-transports';
import type { MobileSession } from './mobile-session';
import type { SessionKind } from './session-owner';

const logToConsole = (level: CoreLogLevel, line: string): void => {
  console.log(`[relay-core:${level}] ${line}`);
};

const mobilePlatform = (
  urls: UrlOpener,
  options: MobileCoreOptions,
  extra: unknown,
  bundleIdentifier: string | undefined,
): MobilePlatform => ({
  services: {
    secrets: new KeychainSecretStore(),
    documents: new FileJsonDocuments(),
    urls,
    ...googlePlatformServices(options.google),
  },
  sockets: new TcpRawSocketFactory(),
  trust: devTrust(extra, bundleIdentifier),
  routes: devRoutes(extra, bundleIdentifier),
  log: logToConsole,
});

const reportBoot = (connection: CoreConnection): CoreConnection => {
  connection.ready.then(
    () => {
      logToConsole('info', `relay-core ready (${CORE_RUNTIME})`);
    },
    (error: unknown) => {
      logToConsole('error', `relay-core boot failed (${CORE_RUNTIME}): ${String(error)}`);
    },
  );
  return connection;
};

const nativeRandomBytes = (bytes: Uint8Array): void => {
  const random = nativeRandomOf(globalThis);
  if (random === undefined) {
    throw new Error('The native random source is not installed');
  }
  const buffer = new ArrayBuffer(bytes.byteLength);
  random(buffer, 0, bytes.byteLength);
  bytes.set(new Uint8Array(buffer));
};

const logSendProblem = (line: string): void => {
  logToConsole('error', line);
};

const composeSendServices = (time: BackgroundTime | null): SendServices =>
  createSendServices({
    files: new VersionedJournalFiles(new ExpoJournalFolder()),
    queue: sendQueue,
    time,
    random: nativeRandomBytes,
    now: () => new Date(),
    log: logSendProblem,
  });

const nativeSessionParts = (): SessionParts => {
  const urls = new LinkingUrlOpener();
  const extra = Constants.expoConfig?.extra;
  const bundleIdentifier = nativeBundleIdentifier();
  const options = mobileCoreOptions(extra, bundleIdentifier);
  const platform = mobilePlatform(urls, options, extra, bundleIdentifier);
  const tasks = nativeBackgroundTasks();
  return {
    startCore: (coreOptions) => reportBoot(CORE_TRANSPORTS[CORE_RUNTIME](platform, coreOptions)),
    options,
    urls,
    composeSends: () => composeSendServices(tasks),
    sendQueue,
    composeOpening: () => ({
      share: shareFile,
      root: nativeAttachmentFiles()?.root ?? '',
      nonce: attachmentNonce,
    }),
    log: logToConsole,
    dispose: () => {
      tasks?.dispose();
    },
    backgroundRefresh: nativeRefreshTasks,
  };
};

export const composeMobileClient = (kind: SessionKind): MobileSession =>
  composeSession(kind, nativeSessionParts());
