import type { MailClient } from '@relay/client';
import { ClientProvider } from '@relay/client/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { cleanup, render } from '@testing-library/react-native';
import type { ReactElement } from 'react';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { App } from '../../src/app/App';

const queryClients: QueryClient[] = [];

const testQueryClient = (): QueryClient => {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  queryClients.push(queryClient);
  return queryClient;
};

export const renderApp = async (client: MailClient): Promise<QueryClient> => {
  const queryClient = testQueryClient();
  await render(<App client={client} queryClient={queryClient} />);
  return queryClient;
};

export const renderWithClient = async (
  client: MailClient,
  element: ReactElement,
): Promise<QueryClient> => {
  const queryClient = testQueryClient();
  await render(
    <ClientProvider client={client}>
      <QueryClientProvider client={queryClient}>
        <SafeAreaProvider>{element}</SafeAreaProvider>
      </QueryClientProvider>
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
