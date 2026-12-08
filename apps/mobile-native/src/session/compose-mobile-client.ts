import { DEFAULT_UNDO_SEND_MS, sendQueue } from '@relay/client';
import type { UrlOpener } from '@relay/local-runtime';
import type { CoreConnection, CoreLogLevel, MobileCoreOptions } from '@relay/mobile-core';
import Constants from 'expo-constants';
import { nativeBundleIdentifier } from '../../modules/relay-worker-glue';
import { nativeBackgroundTasks } from '../../modules/relay-worker-glue/background-tasks';
import type { BackgroundTime } from '../platform/background-time';
import { mobileCoreOptions } from '../core/core-options';
import { CORE_RUNTIME } from '../core/core-runtime-setting';
import type { MobilePlatform } from '../core/mobile-platform';
import { nativeAttachmentFiles } from '../core/native-attachment-files';
import { nativeRandomOf } from '../core/native-globals';
import { RegistrationGate } from '../features/accounts/registration-gate';
import { RemovalLog } from '../features/accounts/removal-log';
import { VersionedJournalFiles } from '../features/compose/journal-files';
import { createSendServices, type SendServices } from '../features/compose/send-services';
import { attachmentNonce } from '../platform/attachment-nonce';
import { createAttachmentOpener } from '../platform/attachment-opener';
import { devRoutes } from '../platform/dev-routes';
import { devTrust } from '../platform/dev-trust';
import { ExpoJournalFolder } from '../platform/expo-journal-folder';
import { FileJsonDocuments } from '../platform/file-json-documents';
import { googlePlatformServices } from '../platform/google-platform-services';
import { KeychainSecretStore } from '../platform/keychain-secret-store';
import { LinkingUrlOpener } from '../platform/linking-url-opener';
import { sendAwarePower } from '../platform/send-power';
import { shareFile } from '../platform/share-file';
import { TcpRawSocketFactory } from '../platform/tcp-raw-socket-factory';
import { coreGoogleSignIn } from './core-google-sign-in';
import { CORE_TRANSPORTS } from './core-transports';
import { coreMailPages } from './core-mail-pages';
import { mobileMailClient } from './mobile-mail-client';
import type { MobileSession } from './mobile-session';
import { sessionClient } from './session-client';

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

const reportBoot = (connection: CoreConnection): void => {
  connection.ready.then(
    () => {
      logToConsole('info', `relay-core ready (${CORE_RUNTIME})`);
    },
    (error: unknown) => {
      logToConsole('error', `relay-core boot failed (${CORE_RUNTIME}): ${String(error)}`);
    },
  );
};

const sweepAttachmentsAfterBoot = (connection: CoreConnection): void => {
  connection.ready
    .then(() => connection.request({ kind: 'attachment.sweep' }))
    .then(
      (result) => {
        if (!result.ok) {
          logToConsole('warn', `relay-core attachment sweep failed: ${result.error.code}`);
        }
      },
      () => undefined,
    );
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

export const composeMobileClient = (): MobileSession => {
  const urls = new LinkingUrlOpener();
  const extra = Constants.expoConfig?.extra;
  const bundleIdentifier = nativeBundleIdentifier();
  const options = mobileCoreOptions(extra, bundleIdentifier);
  const connection = CORE_TRANSPORTS[CORE_RUNTIME](
    mobilePlatform(urls, options, extra, bundleIdentifier),
    options,
  );
  reportBoot(connection);
  const tasks = nativeBackgroundTasks();
  const sends = composeSendServices(tasks);
  const stopPower = sendAwarePower(connection, {
    background: sends.background,
    drafts: sends.drafts,
    log: logSendProblem,
  }).start();
  const removals = new RemovalLog();
  const client = sessionClient(mobileMailClient(connection.bridge), sends, removals);
  sweepAttachmentsAfterBoot(connection);
  const attachments = createAttachmentOpener({
    request: connection.request,
    share: shareFile,
    root: nativeAttachmentFiles()?.root ?? '',
    nonce: attachmentNonce,
  });
  return {
    client,
    services: {
      pages: coreMailPages(connection),
      urls,
      attachments,
      now: () => new Date(),
      undoSendMs: DEFAULT_UNDO_SEND_MS,
      sendQueue,
      sends,
      removals,
      google: coreGoogleSignIn(connection.bridge),
      signIns: new RegistrationGate(),
    },
    connection: {
      ...connection,
      shutdown: () => {
        stopPower();
        tasks?.dispose();
        client.dispose();
        return connection.shutdown();
      },
    },
  };
};
