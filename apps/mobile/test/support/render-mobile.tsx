import { DEFAULT_UNDO_SEND_MS, type MailClient, sendQueue } from '@relay/client';
import { createDemoMailClient } from '@relay/client/demo';
import { resetLayers } from '@relay/ui';
import type { QueryClient } from '@tanstack/react-query';
import { cleanup, render, type RenderResult } from '@testing-library/react';
import { AppProviders } from '../../src/composition/AppProviders';
import type { AppDependencies } from '../../src/composition/dependencies-context';
import { createQueryClient } from '../../src/composition/query-client';
import { MobileShell } from '../../src/shell/MobileShell';
import { forgetPressedControl } from '../../src/shell/pressed-control';
import { resetCompletions } from '../../src/state/completion-store';
import { resetMobileUi } from '../../src/state/mobile-ui-store';
import { toastStore } from '../../src/state/toast-store';
import { resetUnsentMails } from '../../src/state/unsent-store';
import { MemoryPlatform } from './memory-platform';

const queryClients = new Set<QueryClient>();

const resetStores = (): void => {
  resetMobileUi();
  resetCompletions();
  toastStore.reset();
  resetUnsentMails();
  resetLayers();
  forgetPressedControl();
};

export const resetMobile = async (): Promise<void> => {
  cleanup();
  await sendQueue.flushAll();
  queryClients.forEach((queryClient) => {
    queryClient.clear();
  });
  queryClients.clear();
  resetStores();
};

export type RenderedMobile = RenderResult & {
  readonly client: MailClient;
  readonly platform: MemoryPlatform;
  readonly queryClient: QueryClient;
};

export type TestDependencies = AppDependencies & { readonly platform: MemoryPlatform };

export const testDependencies = ({
  now = () => new Date(),
  client = createDemoMailClient({ now }),
  platform = new MemoryPlatform(),
  undoSendMs = DEFAULT_UNDO_SEND_MS,
}: Partial<TestDependencies> = {}): TestDependencies => ({ client, platform, now, undoSendMs });

export const testQueryClient = (): QueryClient => {
  const queryClient = createQueryClient();
  queryClients.add(queryClient);
  return queryClient;
};

export const renderMobile = (overrides: Partial<TestDependencies> = {}): RenderedMobile => {
  resetStores();
  const dependencies = testDependencies(overrides);
  const queryClient = testQueryClient();
  const result = render(
    <AppProviders dependencies={dependencies} queryClient={queryClient}>
      <MobileShell />
    </AppProviders>,
  );
  return { ...result, client: dependencies.client, platform: dependencies.platform, queryClient };
};
