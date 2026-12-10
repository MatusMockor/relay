import { DeferredQueue, type MailClient } from '@relay/client';
import { ClientProvider } from '@relay/client/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { cleanup, render } from '@testing-library/react-native';
import type { ReactElement } from 'react';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { randomFillSync } from 'node:crypto';
import { App } from '../../src/app/App';
import { type AppServices, AppServicesProvider } from '../../src/app/app-services';
import {
  type JournalFolder,
  VersionedJournalFiles,
} from '../../src/features/compose/journal-files';
import { createSendServices } from '../../src/features/compose/send-services';
import type { GoogleSignIn } from '../../src/features/accounts/google/google-sign-in';
import { RegistrationGate } from '../../src/features/accounts/registration-gate';
import { RemovalLog } from '../../src/features/accounts/removal-log';
import type { BackgroundTime } from '../../src/platform/background-time';
import { demoMailPages } from './demo-mail-pages';
import { MemoryJournalFolder } from './memory-journal-folder';
import { RecordingAttachmentOpener } from './recording-attachment-opener';
import { RecordingUrlOpener } from './recording-url-opener';
import { unconfiguredGoogleSignIn } from './unconfigured-google-sign-in';

const queryClients: QueryClient[] = [];

export const testQueryClient = (): QueryClient => {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  queryClients.push(queryClient);
  return queryClient;
};

export interface SendSetup {
  readonly folder?: JournalFolder;
  readonly time?: BackgroundTime | null;
  readonly log?: (line: string) => void;
  readonly now?: () => Date;
  readonly lookupTimeoutMs?: number;
  readonly deliveredRetryMs?: readonly number[];
  readonly sendWatchdogMs?: number;
  readonly survivorReadMs?: number;
  readonly removals?: RemovalLog;
  readonly google?: GoogleSignIn;
}

const TEST_DELIVERED_RETRY_MS: readonly number[] = [10, 10];

export const testServices = (client: MailClient, setup: SendSetup = {}): AppServices => {
  const sendQueue = new DeferredQueue();
  const now = setup.now ?? (() => new Date());
  const sends = createSendServices({
    files: new VersionedJournalFiles(setup.folder ?? new MemoryJournalFolder()),
    queue: sendQueue,
    time: setup.time ?? null,
    random: (bytes) => {
      randomFillSync(bytes);
    },
    now,
    log: setup.log ?? (() => undefined),
    lookupTimeoutMs: setup.lookupTimeoutMs,
    deliveredRetryMs: setup.deliveredRetryMs ?? TEST_DELIVERED_RETRY_MS,
    sendWatchdogMs: setup.sendWatchdogMs,
    survivorReadMs: setup.survivorReadMs,
  });
  return {
    pages: demoMailPages(client),
    urls: new RecordingUrlOpener(),
    attachments: new RecordingAttachmentOpener(),
    now,
    undoSendMs: 60_000,
    sendQueue,
    sends,
    removals: setup.removals ?? new RemovalLog(),
    google: setup.google ?? unconfiguredGoogleSignIn,
    signIns: new RegistrationGate(),
  };
};

export const renderApp = async (
  client: MailClient,
  services: AppServices = testServices(client),
): Promise<QueryClient> => {
  const queryClient = testQueryClient();
  await render(<App client={client} services={services} queryClient={queryClient} />);
  return queryClient;
};

export const renderWithClient = async (
  client: MailClient,
  element: ReactElement,
  services: AppServices = testServices(client),
): Promise<QueryClient> => {
  const queryClient = testQueryClient();
  await render(
    <ClientProvider client={client}>
      <AppServicesProvider services={services}>
        <QueryClientProvider client={queryClient}>
          <SafeAreaProvider>{element}</SafeAreaProvider>
        </QueryClientProvider>
      </AppServicesProvider>
    </ClientProvider>,
  );
  return queryClient;
};

export const releaseRenderedApps = async (): Promise<void> => {
  await cleanup();
  queryClients.splice(0).forEach((queryClient) => {
    queryClient
      .getMutationCache()
      .getAll()
      .forEach((mutation) => {
        mutation.destroy();
      });
    queryClient.clear();
  });
};
