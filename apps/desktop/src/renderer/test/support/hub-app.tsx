import type { ChatClient, MailClient } from '@relay/client';
import { createDemoChatClient } from '@relay/client/demo';
import type { DeviceSettings } from '@relay/shared';
import type { RelayBridge } from '@relay/shared/ipc';
import { QueryClientProvider } from '@tanstack/react-query';
import { render } from '@testing-library/react';
import { ChatGate } from '../../src/data/hooks/ChatGate';
import { AppContextProvider, ServicesProvider } from '../../src/data/hooks/services-context';
import { SourcesView } from '../../src/features/connect/SourcesView';
import { SettingsSheet } from '../../src/features/settings/SettingsSheet';
import { createBrowserPlatform } from '../../src/platform/BrowserPlatform';
import { SessionController } from '../../src/session/SessionController';
import { useSessionStore } from '../../src/session/session-store';
import type { AppServices } from '../../src/session/services';
import { useUiStore } from '../../src/state/ui-store';
import { demoClient } from '../features-support';
import type { AgentBridgeStub } from './agent-bridge';
import { storageWith, testQueryClient } from './render-app';

export interface HubOptions {
  readonly agents?: AgentBridgeStub | null;
  readonly bridge?: RelayBridge;
  readonly client?: MailClient;
  readonly chat?: ChatClient;
  readonly synced?: boolean;
  readonly settings?: Partial<DeviceSettings>;
}

const servicesOf = ({ client, chat, synced = false }: HubOptions): AppServices => ({
  mode: synced ? 'synced' : 'local',
  client: client ?? demoClient(),
  chat: synced ? undefined : (chat ?? createDemoChatClient({ connected: false })),
  server: null,
  serverUrl: null,
});

function Hub() {
  const overlay = useUiStore((state) => state.overlay);
  return (
    <>
      <SourcesView />
      {overlay?.kind === 'settings' ? (
        <SettingsSheet section={overlay.section} adding={overlay.adding} />
      ) : null}
    </>
  );
}

export const renderHub = (options: HubOptions = {}) => {
  const storage = storageWith({ mode: 'local', ...options.settings });
  const opened: string[] = [];
  const platform = {
    ...createBrowserPlatform(storage),
    bridge: options.bridge ?? options.agents?.bridge ?? null,
    openExternal: (url: string) => {
      opened.push(url);
    },
  };
  const session = new SessionController(platform, useSessionStore);
  const services = servicesOf(options);
  useSessionStore.setState({ phase: 'ready', services });
  render(
    <QueryClientProvider client={testQueryClient()}>
      <AppContextProvider value={{ platform, session }}>
        <ServicesProvider services={services}>
          <ChatGate>
            <Hub />
          </ChatGate>
        </ServicesProvider>
      </AppContextProvider>
    </QueryClientProvider>,
  );
  return { storage, opened };
};
