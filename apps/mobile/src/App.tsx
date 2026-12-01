import { useState } from 'react';
import { AppProviders } from './composition/AppProviders';
import type { AppDependencies } from './composition/dependencies-context';
import { createQueryClient } from './composition/query-client';
import { MobileShell } from './shell/MobileShell';

export function App({ dependencies }: { readonly dependencies: AppDependencies }) {
  const [queryClient] = useState(createQueryClient);
  return (
    <AppProviders dependencies={dependencies} queryClient={queryClient}>
      <MobileShell />
    </AppProviders>
  );
}
