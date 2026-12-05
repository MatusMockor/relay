import type { AttachmentFileFactory } from '@relay/client/local';
import { createLocalMailClient } from '@relay/client/local';
import type { UrlOpener } from '@relay/local-runtime';
import type { CoreConnection, CoreLogLevel } from '@relay/mobile-core';
import Constants from 'expo-constants';
import { nativeBundleIdentifier } from '../../modules/relay-worker-glue';
import { CORE_RUNTIME } from '../core/core-runtime-setting';
import type { MobilePlatform } from '../core/mobile-platform';
import { AppStatePower } from '../platform/app-state-power';
import { devTrust } from '../platform/dev-trust';
import { FileJsonDocuments } from '../platform/file-json-documents';
import { KeychainSecretStore } from '../platform/keychain-secret-store';
import { LinkingUrlOpener } from '../platform/linking-url-opener';
import { TcpRawSocketFactory } from '../platform/tcp-raw-socket-factory';
import { CORE_TRANSPORTS } from './core-transports';
import { coreMailPages } from './core-mail-pages';
import type { MobileSession } from './mobile-session';

const ATTACHMENTS_UNSUPPORTED = 'Prílohy zatiaľ mobilná aplikácia neotvára.';

const refusingAttachmentFile: AttachmentFileFactory = () => {
  throw new Error(ATTACHMENTS_UNSUPPORTED);
};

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
  const client = createLocalMailClient(connection.bridge, refusingAttachmentFile);
  return {
    client,
    services: { pages: coreMailPages(connection), urls },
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
