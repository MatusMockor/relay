import type { MailClient } from '@relay/client';
import { QueryClient } from '@tanstack/react-query';
import { cleanup, render } from '@testing-library/react-native';
import { App } from '../../src/app/App';

const queryClients: QueryClient[] = [];

export const renderApp = async (client: MailClient): Promise<QueryClient> => {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  queryClients.push(queryClient);
  await render(<App client={client} queryClient={queryClient} />);
  return queryClient;
};

export const releaseRenderedApps = async (): Promise<void> => {
  await cleanup();
  queryClients.splice(0).forEach((queryClient) => {
    queryClient.clear();
  });
};
