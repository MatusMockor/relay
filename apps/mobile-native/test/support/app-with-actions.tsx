import type { MailClient } from '@relay/client';
import { ClientProvider, type MailActions } from '@relay/client/react';
import { QueryClientProvider } from '@tanstack/react-query';
import { render } from '@testing-library/react-native';
import { App } from '../../src/app/App';
import { type AppServices, AppServicesProvider } from '../../src/app/app-services';
import { useAppMailActions } from '../../src/features/actions/use-app-mail-actions';
import { testQueryClient } from './render-app';

export interface ActionsRef {
  current: MailActions | null;
}

export const renderAppWithActions = async (
  client: MailClient,
  services: AppServices,
): Promise<ActionsRef> => {
  const queryClient = testQueryClient();
  const actions: ActionsRef = { current: null };
  function ActionsProbe() {
    actions.current = useAppMailActions();
    return null;
  }
  await render(
    <>
      <App client={client} services={services} queryClient={queryClient} />
      <ClientProvider client={client}>
        <AppServicesProvider services={services}>
          <QueryClientProvider client={queryClient}>
            <ActionsProbe />
          </QueryClientProvider>
        </AppServicesProvider>
      </ClientProvider>
    </>,
  );
  expect(actions.current).not.toBeNull();
  return actions;
};
