// @vitest-environment jsdom
import type { MailClient } from '@relay/client';
import { createDemoChatClient } from '@relay/client/demo';
import type { DeviceSettings, SourceKey } from '@relay/shared';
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
import { resetStores, storageWith, testQueryClient } from './support/render-app';

interface Seen {
  connections: SourceConnections | null;
  known: Record<SourceKey, boolean> | null;
}

interface Options {
  readonly agents?: AgentBridgeStub | null;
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

  it('settles without asking hidden sources', async () => {
    const agents = new AgentBridgeStub();
    agents.failure = 'Nemá sa čo pýtať.';
    const seen = observe({
      agents,
      settings: { hiddenSources: ['slack', 't3', 'hermes', 'paperclip'] },
    });

    await settled(seen);

    expect(seen.connections).toMatchObject({ slack: 'missing', t3: 'missing' });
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
