import type { AttachmentFileFactory } from '@relay/client/local';
import { createLocalMailClient } from '@relay/client/local';
import type { CoreConnection, CoreLogLevel } from '@relay/mobile-core';
import Constants from 'expo-constants';
import { CORE_RUNTIME, type CoreRuntime } from '../core/core-runtime-setting';
import type { MobilePlatform } from '../core/mobile-platform';
import { startInProcessCore } from '../core/start-in-process-core';
import { startWorkerCore } from '../core/start-worker-core';
import { AppStatePower } from '../platform/app-state-power';
import { devTrust } from '../platform/dev-trust';
import { FileJsonDocuments } from '../platform/file-json-documents';
import { KeychainSecretStore } from '../platform/keychain-secret-store';
import { LinkingUrlOpener } from '../platform/linking-url-opener';
import { TcpRawSocketFactory } from '../platform/tcp-raw-socket-factory';
import type { MobileSession } from './mobile-session';

const ATTACHMENTS_UNSUPPORTED = 'Prílohy zatiaľ mobilná aplikácia neotvára.';

const refusingAttachmentFile: AttachmentFileFactory = () => {
  throw new Error(ATTACHMENTS_UNSUPPORTED);
};

const logToConsole = (level: CoreLogLevel, line: string): void => {
  console.log(`[relay-core:${level}] ${line}`);
};

const TRANSPORTS: Record<CoreRuntime, (platform: MobilePlatform) => CoreConnection> = {
  worker: startWorkerCore,
  'in-process': startInProcessCore,
};

const mobilePlatform = (): MobilePlatform => ({
  services: {
    secrets: new KeychainSecretStore(),
    documents: new FileJsonDocuments(),
    urls: new LinkingUrlOpener(),
  },
  sockets: new TcpRawSocketFactory(),
  trust: devTrust(Constants.expoConfig?.extra),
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
  const connection = TRANSPORTS[CORE_RUNTIME](mobilePlatform());
  reportBoot(connection);
  const stopPower = new AppStatePower(connection).start();
  return {
    client: createLocalMailClient(connection.bridge, refusingAttachmentFile),
    connection: {
      ...connection,
      shutdown: () => {
        stopPower();
        return connection.shutdown();
      },
    },
  };
};
