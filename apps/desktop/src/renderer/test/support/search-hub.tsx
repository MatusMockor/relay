import type { ChatClient } from '@relay/client';
import { createDemoChatClient, createDemoMailClient } from '@relay/client/demo';
import {
  type DeviceSettings,
  type DiscordCheck,
  type DiscordShortcut,
  EMPTY_AGENT_OVERVIEW_CONFIG,
} from '@relay/shared';
import type { IpcInvokeChannel, RelayBridge } from '@relay/shared/ipc';
import { QueryClientProvider } from '@tanstack/react-query';
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { expect } from 'vitest';
import { ChatGate } from '../../src/data/hooks/ChatGate';
import { AppContextProvider, ServicesProvider } from '../../src/data/hooks/services-context';
import { AgentsView } from '../../src/features/agents/AgentsView';
import { openContextMenu } from '../../src/features/context-menu/context-menu-store';
import { useKeyboard } from '../../src/features/keyboard/use-keyboard';
import { MailActionsProvider } from '../../src/features/mail/MailActionsProvider';
import { CommandPalette } from '../../src/features/palette/CommandPalette';
import { SearchPalette } from '../../src/features/search/SearchPalette';
import { createBrowserPlatform } from '../../src/platform/BrowserPlatform';
import { useSessionStore } from '../../src/session/session-store';
import { SessionController } from '../../src/session/SessionController';
import { type Folder, NEXT } from '../../src/state/folders';
import { setUi, useUiStore } from '../../src/state/ui-store';
import { AgentBridgeStub, agentRun, agentSnapshot } from './agent-bridge';
import type { AgentWorkBridgeStub } from './agent-work-bridge';
import { LiveSettings } from './live-settings';
import { storageWith, testQueryClient } from './render-app';

export const T3_URL = 'https://t3.example.test/threads/platby';
export const CHECK_URL = 'https://t3.example.test/threads/kontrola';

export const SHORTCUT: DiscordShortcut = {
  id: 'faktury',
  serverId: '123456789012345678',
  channelId: null,
  label: 'Faktúry a platby',
};

export const CHECK: DiscordCheck = {
  key: 'kontrola-1',
  serverId: '123456789012345678',
  channelId: '223456789012345678',
  channelName: 'opravy',
  excerpt: 'Faktúra sa po uložení stratí.',
  action: 'check',
  project: 'Plamienka',
  model: null,
  startedAt: '2026-12-29T09:00:00.000Z',
  outcome: { status: 'started', environmentId: 'env', threadId: 'kontrola', url: CHECK_URL },
};

export const connectedAgents = (): AgentBridgeStub => {
  const agents = new AgentBridgeStub();
  agents.setup = {
    config: {
      ...EMPTY_AGENT_OVERVIEW_CONFIG,
      paperclip: {
        connection: { kind: 'direct', baseUrl: 'https://paperclip.example.test' },
        webUrl: null,
      },
    },
    signIn: agents.setup.signIn,
  };
  agents.overview = [
    agentSnapshot({
      source: 'paperclip',
      runs: [
        agentRun({
          source: 'paperclip',
          id: 'platby',
          title: 'Opraviť faktúru po zmene ceny',
          project: 'Modrý hrebeň',
          detail: 'Vypršal čas testov',
          state: 'failed',
          url: T3_URL,
        }),
        agentRun({
          source: 'paperclip',
          id: 'bez-odkazu',
          title: 'Preložiť košík',
          project: 'Lúčna dielňa',
          url: null,
        }),
      ],
    }),
  ];
  return agents;
};

export interface SearchHubOptions {
  readonly agents?: AgentBridgeStub;
  readonly work?: AgentWorkBridgeStub;
  readonly checks?: readonly DiscordCheck[];
  readonly failing?: IpcInvokeChannel;
  readonly shortcuts?: readonly DiscordShortcut[];
  readonly hiddenSources?: DeviceSettings['hiddenSources'];
  readonly chat?: Partial<ChatClient>;
  readonly folder?: Folder;
  readonly withAgentsView?: boolean;
  readonly withKeys?: boolean;
}

export interface SearchHub {
  readonly opened: readonly string[];
  readonly calls: readonly string[];
}

function Keys() {
  useKeyboard();
  return null;
}

function Palettes() {
  const kind = useUiStore((state) => state.overlay?.kind);
  if (kind === 'palette') {
    return <CommandPalette />;
  }
  return kind === 'search' ? <SearchPalette /> : null;
}

const hubBridge = (
  {
    agents = connectedAgents(),
    work,
    checks = [],
    failing,
  }: Pick<SearchHubOptions, 'agents' | 'work' | 'checks' | 'failing'>,
  calls: string[],
): RelayBridge => ({
  invoke: (channel, ...args) => {
    calls.push(channel);
    if (channel === failing) {
      return Promise.resolve({
        ok: false,
        error: { code: 'internal', message: 'Server neodpovedá.' },
      });
    }
    if (channel === 'local.discordChecks.list') {
      return Promise.resolve({ ok: true, data: checks } as never);
    }
    if (work !== undefined && channel.startsWith('local.agentWork.')) {
      return work.bridge.invoke(channel, ...args);
    }
    return agents.bridge.invoke(channel, ...args);
  },
  subscribe: (channel, handlers, ...args) => agents.bridge.subscribe(channel, handlers, ...args),
});

export const renderSearchHub = ({
  agents,
  work,
  checks,
  failing,
  shortcuts = [SHORTCUT],
  hiddenSources = [],
  chat = {},
  folder = NEXT,
  withAgentsView = true,
  withKeys = false,
}: SearchHubOptions = {}): SearchHub => {
  const opened: string[] = [];
  const calls: string[] = [];
  const settings: Partial<DeviceSettings> = {
    mode: 'local',
    hiddenSources,
    discord: { shortcuts: [...shortcuts], notifications: false },
  };
  const platform = {
    ...createBrowserPlatform(storageWith(settings), openContextMenu),
    bridge: hubBridge({ agents, work, checks, failing }, calls),
    openExternal: (url: string) => {
      opened.push(url);
    },
  };
  const session = new SessionController(platform, useSessionStore);
  const services = {
    mode: 'demo' as const,
    client: createDemoMailClient({ aiStepMs: 0 }),
    chat: { ...createDemoChatClient(), ...chat },
    server: null,
    serverUrl: null,
  };
  useUiStore.setState({ folder });
  render(
    <QueryClientProvider client={testQueryClient()}>
      <AppContextProvider value={{ platform, session }}>
        <ServicesProvider services={services}>
          <ChatGate>
            <MailActionsProvider>
              {withAgentsView ? <AgentsView source={null} /> : null}
              <Palettes />
              <LiveSettings />
              {withKeys ? <Keys /> : null}
            </MailActionsProvider>
          </ChatGate>
        </ServicesProvider>
      </AppContextProvider>
    </QueryClientProvider>,
  );
  return { opened, calls };
};

export const openHubSearch = async (query: string): Promise<HTMLElement> => {
  act(() => {
    setUi({ overlay: { kind: 'search' } });
  });
  const dialog = await screen.findByRole('dialog', { name: 'Hľadať všade' });
  fireEvent.change(within(dialog).getByRole('combobox'), { target: { value: query } });
  return dialog;
};

export const openHubPalette = async (query = ''): Promise<HTMLElement> => {
  act(() => {
    setUi({ overlay: { kind: 'palette' } });
  });
  const dialog = await screen.findByRole('dialog', { name: 'Príkazy' });
  fireEvent.change(within(dialog).getByRole('combobox'), { target: { value: query } });
  return dialog;
};

export const pressEnter = (dialog: HTMLElement): void => {
  fireEvent.keyDown(dialog.querySelector('input') ?? dialog, { key: 'Enter' });
};

export const groupNames = (dialog: HTMLElement): string[] =>
  within(within(dialog).getByRole('listbox'))
    .queryAllByRole('group')
    .map((group) => group.getAttribute('aria-label') ?? '');

export const findOption = async (
  dialog: HTMLElement,
  group: string,
  text: string,
): Promise<HTMLElement> => {
  const section = await within(dialog).findByRole('group', { name: group });
  await waitFor(() => {
    expect(section.textContent).toContain(text);
  });
  const option = within(section)
    .getAllByRole('option')
    .find((row) => row.textContent.includes(text));
  expect(option).toBeDefined();
  return option ?? section;
};
