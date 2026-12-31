import { createDemoChatClient } from '@relay/client/demo';
import type { DeviceSettings } from '@relay/shared';
import type { RelayBridge } from '@relay/shared/ipc';
import { QueryClientProvider } from '@tanstack/react-query';
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { expect } from 'vitest';
import { ChatGate } from '../../src/data/hooks/ChatGate';
import { AppContextProvider, ServicesProvider } from '../../src/data/hooks/services-context';
import { ContextMenuHost } from '../../src/features/context-menu/ContextMenuHost';
import { openContextMenu } from '../../src/features/context-menu/context-menu-store';
import { FolderSidebar } from '../../src/features/folders/FolderSidebar';
import { createBrowserPlatform } from '../../src/platform/BrowserPlatform';
import type { Platform } from '../../src/platform/Platform';
import type { AppServices } from '../../src/session/services';
import { SessionController } from '../../src/session/SessionController';
import { useSessionStore } from '../../src/session/session-store';
import type { Folder } from '../../src/state/folders';
import { useUiStore } from '../../src/state/ui-store';
import { demoClient } from '../features-support';
import type { AgentBridgeStub } from './agent-bridge';
import { storageWith, testQueryClient } from './render-app';

export interface SidebarOptions {
  readonly agents?: AgentBridgeStub;
  readonly bridge?: RelayBridge;
  readonly services?: Partial<AppServices>;
  readonly settings?: Partial<DeviceSettings>;
  readonly folder?: Folder;
  readonly width?: number;
}

export const renderSidebar = ({
  agents,
  bridge,
  services,
  settings,
  folder = { kind: 'next' },
  width = 214,
}: SidebarOptions = {}): Platform => {
  useUiStore.setState({ folder });
  const platform: Platform = {
    ...createBrowserPlatform(storageWith({ mode: 'local', ...settings }), openContextMenu),
    bridge: bridge ?? agents?.bridge ?? null,
  };
  const session = new SessionController(platform, useSessionStore);
  const all: AppServices = {
    mode: 'local',
    client: demoClient(),
    chat: createDemoChatClient(),
    server: null,
    serverUrl: null,
    ...services,
  };
  useSessionStore.setState({ services: all });
  render(
    <QueryClientProvider client={testQueryClient()}>
      <AppContextProvider value={{ platform, session }}>
        <ServicesProvider services={all}>
          <ChatGate>
            <FolderSidebar width={width} />
            <ContextMenuHost />
          </ChatGate>
        </ServicesProvider>
      </AppContextProvider>
    </QueryClientProvider>,
  );
  return platform;
};

export const panel = () => within(screen.getByRole('navigation', { name: 'Zdroje' }));

export const row = (label: string): HTMLElement | null =>
  panel()
    .queryAllByRole('button')
    .find((button) => button.querySelector('.fl')?.textContent === label) ?? null;

export const findRow = async (label: string): Promise<HTMLElement> => {
  await waitFor(() => {
    expect(row(label)).not.toBeNull();
  });
  return row(label) ?? document.body;
};

export const rowLabels = (): string[] =>
  panel()
    .getAllByRole('button')
    .flatMap((button) => button.querySelector('.fl')?.textContent ?? []);

export const press = (element: HTMLElement): void => {
  act(() => {
    fireEvent.click(element);
  });
};

export const currentRows = (): string[] =>
  panel()
    .getAllByRole('button')
    .filter((button) => button.getAttribute('aria-current') === 'page')
    .map((button) => button.querySelector('.fl')?.textContent ?? '');
