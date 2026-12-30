import { createDemoMailClient } from '@relay/client/demo';
import { DeviceSettingsStore } from '@relay/local-runtime';
import {
  DEFAULT_DEVICE_SETTINGS,
  DeviceSettingsSchema,
  type DiscordShortcut,
} from '@relay/shared/domain';
import { render } from '@testing-library/react';
import { afterEach, beforeEach } from 'vitest';
import { composeIpc } from '../../../src/main/composition/compose-ipc';
import { createDiscordWeb, type DiscordWeb } from '../../../src/main/composition/discord-web';
import { JsonFile } from '../../../src/main/storage/json-file';
import { createRelayBridge } from '../../../src/preload/create-bridge';
import { App } from '../../../src/renderer/src/App';
import { AppContextProvider } from '../../../src/renderer/src/data/hooks/services-context';
import { DiscordView } from '../../../src/renderer/src/features/discord-web/DiscordView';
import { createBrowserPlatform } from '../../../src/renderer/src/platform/BrowserPlatform';
import { createElectronPlatform } from '../../../src/renderer/src/platform/ElectronPlatform';
import type { Platform } from '../../../src/renderer/src/platform/Platform';
import { SessionController } from '../../../src/renderer/src/session/SessionController';
import { useSessionStore } from '../../../src/renderer/src/session/session-store';
import {
  resetStores,
  storageWith,
  testQueryClient,
} from '../../../src/renderer/test/support/render-app';
import { InMemoryIpc } from '../../main/in-memory-ipc';
import {
  FakeDiscordHost,
  FakeDiscordProfile,
  RecordingBrowser,
} from '../../main/support/discord-web-doubles';
import { createTempDir, type TempDir } from '../../main/support/temp-dir';

const appMetadata = {
  name: 'Relay',
  version: '0.1.39',
  isPackaged: true,
  platform: 'darwin',
  electronVersion: '45.3.2',
};

export const GENERAL: DiscordShortcut = {
  id: 'general',
  serverId: '123456789012345678',
  channelId: '876543210987654321',
  label: 'Všeobecné',
};
export const HELP: DiscordShortcut = {
  ...GENERAL,
  id: 'help',
  channelId: '876543210987654322',
  label: 'Pomoc',
};
export const GENERAL_URL = 'https://discord.com/channels/123456789012345678/876543210987654321';
export const HELP_URL = 'https://discord.com/channels/123456789012345678/876543210987654322';

const startDesktop = async (dir: TempDir, enabled: boolean) => {
  const deviceSettings = new DeviceSettingsStore(
    new JsonFile(dir.file('device-settings.json'), DeviceSettingsSchema),
  );
  await deviceSettings.update({ features: { discord: enabled } });
  const profile = new FakeDiscordProfile();
  const host = new FakeDiscordHost();
  const discordWeb = createDiscordWeb({
    deviceSettings,
    opener: new RecordingBrowser(),
    currentHost: () => host,
    createProfile: () => profile,
  });
  await discordWeb.start();
  const bridge = createRelayBridge(
    new InMemoryIpc(composeIpc({ app: appMetadata, deviceSettings, discordWeb })),
    () => 'stream-1',
  );
  return { discordWeb, platform: createElectronPlatform(bridge), profile, host };
};

export type DiscordDesktop = Awaited<ReturnType<typeof startDesktop>>;

export const discordDesktops = (): ((enabled?: boolean) => Promise<DiscordDesktop>) => {
  let dir: TempDir;
  let running: DiscordWeb[] = [];
  beforeEach(async () => {
    resetStores();
    dir = await createTempDir();
  });
  afterEach(async () => {
    resetStores();
    document.body.classList.remove('rz-drag');
    await Promise.all(running.map((discordWeb) => discordWeb.stop()));
    running = [];
    await dir.remove();
  });
  return async (enabled = true) => {
    const desktop = await startDesktop(dir, enabled);
    running.push(desktop.discordWeb);
    return desktop;
  };
};

export const openDiscord = (platform: Platform, shortcut = GENERAL) => {
  const opened: string[] = [];
  const recording: Platform = {
    ...platform,
    openExternal: (url) => {
      opened.push(url);
    },
  };
  const session = new SessionController(recording, useSessionStore);
  const page = (current: DiscordShortcut) => (
    <AppContextProvider value={{ platform: recording, session }}>
      <DiscordView shortcut={current} />
    </AppContextProvider>
  );
  const rendered = render(page(shortcut));
  return {
    opened,
    unmount: rendered.unmount,
    switchTo: (next: DiscordShortcut) => {
      rendered.rerender(page(next));
    },
  };
};

export const renderAppWithDiscord = (desktop: DiscordDesktop): void => {
  const browser = createBrowserPlatform(
    storageWith({
      mode: 'local',
      features: { ...DEFAULT_DEVICE_SETTINGS.features, discord: true },
      discord: { shortcuts: [GENERAL, HELP], notifications: false },
    }),
  );
  const session = new SessionController(browser, useSessionStore, {
    demo: () => createDemoMailClient({ aiStepMs: 0 }),
  });
  render(
    <App
      platform={{ ...browser, bridge: desktop.platform.bridge }}
      session={session}
      createQueryClient={testQueryClient}
    />,
  );
};
