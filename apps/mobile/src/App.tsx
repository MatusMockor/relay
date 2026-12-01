import { sendQueue } from '@relay/client';
import { useEffect, useState } from 'react';
import { AppProviders } from './composition/AppProviders';
import type { AppDependencies } from './composition/dependencies-context';
import { createQueryClient } from './composition/query-client';
import { MobileShell } from './shell/MobileShell';

export function App({ dependencies }: { readonly dependencies: AppDependencies }) {
  const { platform } = dependencies;
  const [queryClient] = useState(createQueryClient);
  useEffect(
    () =>
      platform.onBackground(() => {
        void sendQueue.flushAll();
      }),
    [platform],
  );
  return (
    <AppProviders dependencies={dependencies} queryClient={queryClient}>
      <MobileShell />
    </AppProviders>
  );
}
