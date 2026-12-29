import { QueryClientProvider } from '@tanstack/react-query';
import { render } from '@testing-library/react';
import type { ReactNode } from 'react';
import type { RelayBridge } from '@relay/shared/ipc';
import { AppContextProvider } from '../../src/data/hooks/services-context';
import { openContextMenu } from '../../src/features/context-menu/context-menu-store';
import { createBrowserPlatform } from '../../src/platform/BrowserPlatform';
import { SessionController } from '../../src/session/SessionController';
import { useSessionStore } from '../../src/session/session-store';
import { storageWith, testQueryClient } from './render-app';

export const NOW = new Date('2026-12-29T12:00:00.000Z');

export const renderAgents = (
  children: ReactNode,
  options: {
    readonly bridge: RelayBridge | null;
    readonly enabled?: boolean;
    readonly launcher?: boolean;
  },
): string[] => {
  const opened: string[] = [];
  const features = {
    chat: false,
    discord: false,
    launcher: options.launcher ?? false,
    agentOverview: options.enabled ?? true,
  };
  const platform = {
    ...createBrowserPlatform(storageWith({ mode: 'local', features }), openContextMenu),
    bridge: options.bridge,
    openExternal: (url: string) => {
      opened.push(url);
    },
  };
  const session = new SessionController(platform, useSessionStore);
  render(
    <QueryClientProvider client={testQueryClient()}>
      <AppContextProvider value={{ platform, session, now: () => NOW }}>
        {children}
      </AppContextProvider>
    </QueryClientProvider>,
  );
  return opened;
};
