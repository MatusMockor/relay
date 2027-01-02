import type { ChatClient, MailClient } from '@relay/client';
import { createDemoChatClient, createDemoMailClient } from '@relay/client/demo';
import type { DeviceSettings } from '@relay/shared';
import type { RelayBridge } from '@relay/shared/ipc';
import { QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen, within } from '@testing-library/react';
import { App } from '../../src/App';
import { AppContextProvider, ServicesProvider } from '../../src/data/hooks/services-context';
import { openContextMenu } from '../../src/features/context-menu/context-menu-store';
import { MailActionsProvider } from '../../src/features/mail/MailActionsProvider';
import { resetNextList } from '../../src/features/next/next-list-store';
import { NextView } from '../../src/features/next/NextView';
import { reloadLastCheck } from '../../src/features/next/news/last-check-store';
import { reloadSeenRuns } from '../../src/features/next/seen-runs-store';
import { reloadPostponedRuns } from '../../src/features/agents/postponed/postponed-store';
import { createBrowserPlatform } from '../../src/platform/BrowserPlatform';
import { SessionController } from '../../src/session/SessionController';
import { useSessionStore } from '../../src/session/session-store';
import { NEXT } from '../../src/state/folders';
import { useUiStore } from '../../src/state/ui-store';
import { resetStores, storageWith, testQueryClient } from './render-app';

export interface RenderNextOptions {
  readonly bridge?: RelayBridge | null;
  readonly mail?: MailClient;
  readonly chat?: ChatClient;
  readonly hiddenSources?: DeviceSettings['hiddenSources'];
  readonly now?: () => Date;
}

export const renderNext = ({
  bridge = null,
  mail = createDemoMailClient({ aiStepMs: 0 }),
  chat = createDemoChatClient(),
  hiddenSources = [],
  now,
}: RenderNextOptions = {}): { readonly opened: readonly string[] } => {
  const opened: string[] = [];
  const device = createBrowserPlatform(
    storageWith({ mode: 'local', hiddenSources }),
    openContextMenu,
  );
  const platform = {
    ...device,
    bridge,
    openExternal: (url: string) => {
      opened.push(url);
    },
  };
  useUiStore.setState({ folder: NEXT, leftUser: true, rightOpen: true, rightTab: 'contact' });
  render(
    <App
      platform={platform}
      session={
        new SessionController(device, useSessionStore, { demo: () => mail, demoChat: () => chat })
      }
      createQueryClient={testQueryClient}
      now={now}
    />,
  );
  return { opened };
};

export const renderSyncedNext = (): void => {
  const platform = createBrowserPlatform(storageWith({ mode: 'synced' }), openContextMenu);
  const client = createDemoMailClient({ aiStepMs: 0 });
  useUiStore.setState({ folder: NEXT });
  render(
    <QueryClientProvider client={testQueryClient()}>
      <AppContextProvider
        value={{ platform, session: new SessionController(platform, useSessionStore) }}
      >
        <ServicesProvider services={{ mode: 'synced', client, server: null, serverUrl: null }}>
          <MailActionsProvider>
            <NextView />
          </MailActionsProvider>
        </ServicesProvider>
      </AppContextProvider>
    </QueryClientProvider>,
  );
};

export const resetNext = (): void => {
  resetStores();
  resetNextList();
  reloadSeenRuns();
  reloadLastCheck();
  reloadPostponedRuns();
};

export const nextRegion = () => within(screen.getByRole('region', { name: 'Na rade' }));

export const nextRows = (): HTMLElement[] => nextRegion().queryAllByRole('option');

export const rowTitled = (title: string): HTMLElement | undefined =>
  nextRows().find((row) => row.querySelector('b')?.textContent === title);

export const rowOf = (key: string): HTMLElement | undefined =>
  nextRows().find(({ id }) => id === `next-${key}`);

export const selectedTitle = (): string | null | undefined =>
  nextRows()
    .find((row) => row.getAttribute('aria-selected') === 'true')
    ?.querySelector('b')?.textContent;

export const sectionNames = (): (string | null | undefined)[] =>
  nextRegion()
    .queryAllByRole('group')
    .map((group) => group.querySelector('.nx-head')?.firstChild?.textContent);

export const press = (key: string): void => {
  fireEvent.keyDown(document.body, { key });
};
