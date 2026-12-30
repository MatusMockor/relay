// @vitest-environment jsdom
import type { MailClient } from '@relay/client';
import { createDemoChatClient } from '@relay/client/demo';
import { type DeviceSettings, SOURCE_KEYS, type SourceKey } from '@relay/shared';
import { QueryClientProvider } from '@tanstack/react-query';
import { render, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { ChatGate } from '../src/data/hooks/ChatGate';
import { AppContextProvider, ServicesProvider } from '../src/data/hooks/services-context';
import {
  openSourceSettings,
  openSourceSetup,
  type SourceConnections,
  useSourceConnections,
  useSourceConnectionsKnown,
} from '../src/features/connect/source-connection';
import { createBrowserPlatform } from '../src/platform/BrowserPlatform';
import type { AppServices } from '../src/session/services';
import { SessionController } from '../src/session/SessionController';
import { useSessionStore } from '../src/session/session-store';
import { useUiStore } from '../src/state/ui-store';
import { demoClient } from './features-support';
import { AgentBridgeStub } from './support/agent-bridge';
import { startedCheck } from './support/discord-checks';
import { FIXES } from './support/discord-home';
import { DiscordHomeBridgeStub } from './support/discord-home-bridge';
import { savedApplication } from './support/discord-launch-bridge';
import { resetStores, storageWith, testQueryClient } from './support/render-app';

interface Seen {
  connections: SourceConnections | null;
  known: Record<SourceKey, boolean> | null;
}

interface Options {
  readonly agents?: Pick<AgentBridgeStub, 'bridge'> | null;
  readonly services?: Partial<AppServices>;
  readonly settings?: Partial<DeviceSettings>;
}

const local = (client: MailClient = demoClient()): AppServices => ({
  mode: 'local',
  client,
  chat: createDemoChatClient(),
  server: null,
  serverUrl: null,
});

const observe = ({ agents = null, services, settings }: Options = {}): Seen => {
  const seen: Seen = { connections: null, known: null };
  const Probe = () => {
    seen.connections = useSourceConnections();
    seen.known = useSourceConnectionsKnown();
    return null;
  };
  const platform = {
    ...createBrowserPlatform(storageWith({ mode: 'local', ...settings })),
    bridge: agents?.bridge ?? null,
  };
  const session = new SessionController(platform, useSessionStore);
  render(
    <QueryClientProvider client={testQueryClient()}>
      <AppContextProvider value={{ platform, session }}>
        <ServicesProvider services={{ ...local(), ...services }}>
          <ChatGate>
            <Probe />
          </ChatGate>
        </ServicesProvider>
      </AppContextProvider>
    </QueryClientProvider>,
  );
  return seen;
};

const settled = (seen: Seen) =>
  waitFor(() => {
    expect(Object.values(seen.known ?? { none: false })).not.toContain(false);
  });

describe('source connections', () => {
  beforeEach(resetStores);
  afterEach(resetStores);

  it('knows nothing before the data arrives and then tells every source apart', async () => {
    const agents = new AgentBridgeStub();
    agents.setup = {
      config: {
        t3: {
          mcpUrl: 'https://t3.example.test/mcp',
          webUrl: 'https://t3.example.test',
          machineName: null,
        },
        hermes: { baseUrl: 'https://hermes.example.test', signInProvider: 'github' },
        paperclip: {
          connection: { kind: 'direct', baseUrl: 'https://paperclip.example.test' },
          webUrl: null,
        },
      },
      signIn: {
        t3: { status: 'signedOut', expiresAt: null },
        hermes: { status: 'expired', expiresAt: null },
      },
    };
    const seen = observe({ agents });
    expect(new Set(Object.values(seen.known ?? {}))).toEqual(new Set([false]));

    await settled(seen);

    expect(seen.connections).toEqual({
      slack: 'connected',
      discord: 'missing',
      t3: 'missing',
      hermes: 'connected',
      paperclip: 'connected',
      mail: 'connected',
    });
  });

  it('offers neither Slack in synced mode nor agents in a browser', async () => {
    const seen = observe({ services: { mode: 'synced', chat: undefined } });

    await settled(seen);

    expect(seen.connections).toMatchObject({
      slack: 'unavailable',
      t3: 'unavailable',
      hermes: 'unavailable',
      paperclip: 'unavailable',
    });
  });

  it('counts every hidden source the same without asking the source itself', async () => {
    const agents = new AgentBridgeStub();
    agents.failure = 'Nemá sa čo pýtať.';
    agents.slackWorkspaces = ['Acme'];
    agents.setup = {
      ...agents.setup,
      config: {
        ...agents.setup.config,
        hermes: { baseUrl: 'https://hermes.example.test', signInProvider: 'github' },
      },
    };
    agents.setStatus('hermes', 'signedIn');
    const seen = observe({
      agents,
      settings: {
        hiddenSources: [...SOURCE_KEYS],
        discord: { shortcuts: [FIXES], notifications: false },
      },
    });

    await settled(seen);

    expect(seen.connections).toEqual({
      slack: 'connected',
      discord: 'connected',
      t3: 'missing',
      hermes: 'connected',
      paperclip: 'missing',
      mail: 'connected',
    });
  });

  it('counts a hidden Discord that has only its application', async () => {
    const agents = new AgentBridgeStub();
    agents.hasDiscordApplication = true;
    const seen = observe({ agents, settings: { hiddenSources: ['discord'] } });

    await settled(seen);

    expect(seen.connections?.discord).toBe('connected');
  });

  it.each([
    [
      'a saved application',
      (stub: DiscordHomeBridgeStub) => {
        stub.launch.change({ application: savedApplication });
      },
      'connected',
    ],
    [
      'checks that were taken over',
      (stub: DiscordHomeBridgeStub) => {
        stub.report([startedCheck('thread-1')]);
      },
      'connected',
    ],
    ['nothing', () => undefined, 'missing'],
  ] as const)('sees Discord without shortcuts by %s', async (_name, prepare, state) => {
    const stub = new DiscordHomeBridgeStub();
    prepare(stub);
    const seen = observe({ agents: stub });

    await settled(seen);

    expect(seen.connections?.discord).toBe(state);
  });

  it.each([
    ['slack', 'messenger'],
    ['discord', 'discord'],
    ['t3', 't3'],
    ['hermes', 'hermes'],
    ['paperclip', 'paperclip'],
    ['mail', 'accounts'],
  ] as const)('opens the setup and the settings of %s', (source, section) => {
    openSourceSetup(source);
    expect(useUiStore.getState().overlay).toEqual({ kind: 'settings', section, adding: true });

    openSourceSettings(source);
    expect(useUiStore.getState().overlay).toEqual({ kind: 'settings', section, adding: false });
  });
});
