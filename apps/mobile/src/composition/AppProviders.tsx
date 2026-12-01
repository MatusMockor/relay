import { ClientProvider } from '@relay/client/react';
import { type QueryClient, QueryClientProvider } from '@tanstack/react-query';
import type { ReactNode } from 'react';
import { type AppDependencies, DependenciesProvider } from './dependencies-context';

export interface AppProvidersProps {
  readonly dependencies: AppDependencies;
  readonly queryClient: QueryClient;
  readonly children: ReactNode;
}

export function AppProviders({ dependencies, queryClient, children }: AppProvidersProps) {
  return (
    <DependenciesProvider dependencies={dependencies}>
      <QueryClientProvider client={queryClient}>
        <ClientProvider client={dependencies.client}>{children}</ClientProvider>
      </QueryClientProvider>
    </DependenciesProvider>
  );
}
