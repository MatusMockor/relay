import { DeferredQueue, type MailClient } from '@relay/client';
import { ClientProvider } from '@relay/client/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { cleanup, render } from '@testing-library/react-native';
import type { ReactElement } from 'react';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { App } from '../../src/app/App';
import { type AppServices, AppServicesProvider } from '../../src/app/app-services';
import { demoMailPages } from './demo-mail-pages';
import { RecordingAttachmentOpener } from './recording-attachment-opener';
import { RecordingUrlOpener } from './recording-url-opener';

const queryClients: QueryClient[] = [];

const testQueryClient = (): QueryClient => {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  queryClients.push(queryClient);
  return queryClient;
};

export const testServices = (client: MailClient): AppServices => ({
  pages: demoMailPages(client),
  urls: new RecordingUrlOpener(),
  attachments: new RecordingAttachmentOpener(),
  now: () => new Date(),
  undoSendMs: 60_000,
  sendQueue: new DeferredQueue(),
});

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
