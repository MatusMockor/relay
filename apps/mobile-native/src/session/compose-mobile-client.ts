import { DEFAULT_UNDO_SEND_MS, sendQueue } from '@relay/client';
import type { UrlOpener } from '@relay/local-runtime';
import type { CoreConnection, CoreLogLevel } from '@relay/mobile-core';
import Constants from 'expo-constants';
import { nativeBundleIdentifier } from '../../modules/relay-worker-glue';
import { CORE_RUNTIME } from '../core/core-runtime-setting';
import type { MobilePlatform } from '../core/mobile-platform';
import { nativeAttachmentFiles } from '../core/native-attachment-files';
import { AppStatePower } from '../platform/app-state-power';
import { attachmentNonce } from '../platform/attachment-nonce';
import { createAttachmentOpener } from '../platform/attachment-opener';
import { devTrust } from '../platform/dev-trust';
import { FileJsonDocuments } from '../platform/file-json-documents';
import { KeychainSecretStore } from '../platform/keychain-secret-store';
import { LinkingUrlOpener } from '../platform/linking-url-opener';
import { shareFile } from '../platform/share-file';
import { TcpRawSocketFactory } from '../platform/tcp-raw-socket-factory';
import { CORE_TRANSPORTS } from './core-transports';
import { coreMailPages } from './core-mail-pages';
import { mobileMailClient } from './mobile-mail-client';
import type { MobileSession } from './mobile-session';

const logToConsole = (level: CoreLogLevel, line: string): void => {
  console.log(`[relay-core:${level}] ${line}`);
};

const mobilePlatform = (urls: UrlOpener): MobilePlatform => ({
  services: {
    secrets: new KeychainSecretStore(),
    documents: new FileJsonDocuments(),
    urls,
  },
  sockets: new TcpRawSocketFactory(),
  trust: devTrust(Constants.expoConfig?.extra, nativeBundleIdentifier()),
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

export const composeMobileClient = (): MobileSession => {
  const urls = new LinkingUrlOpener();
  const connection = CORE_TRANSPORTS[CORE_RUNTIME](mobilePlatform(urls));
  reportBoot(connection);
  const stopPower = new AppStatePower(connection).start();
  const client = mobileMailClient(connection.bridge);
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
    },
    connection: {
      ...connection,
      shutdown: () => {
        stopPower();
        client.dispose();
        return connection.shutdown();
      },
    },
  };
};
