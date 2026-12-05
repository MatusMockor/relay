import type { UrlOpener } from '@relay/local-runtime';
import type { CoreConnection, CoreLogLevel } from '@relay/mobile-core';
import Constants from 'expo-constants';
import { nativeBundleIdentifier } from '../../modules/relay-worker-glue';
import { CORE_RUNTIME } from '../core/core-runtime-setting';
import type { MobilePlatform } from '../core/mobile-platform';
import { AppStatePower } from '../platform/app-state-power';
import { ExpoAttachmentCache } from '../platform/attachment-cache';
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

export const composeMobileClient = (): MobileSession => {
  const urls = new LinkingUrlOpener();
  const connection = CORE_TRANSPORTS[CORE_RUNTIME](mobilePlatform(urls));
  reportBoot(connection);
  const stopPower = new AppStatePower(connection).start();
  const client = mobileMailClient(connection.bridge);
  const cache = new ExpoAttachmentCache();
  void cache.sweep();
  const attachments = createAttachmentOpener({
    bridge: connection.bridge,
    cache,
    share: shareFile,
  });
  return {
    client,
    services: { pages: coreMailPages(connection), urls, attachments },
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
