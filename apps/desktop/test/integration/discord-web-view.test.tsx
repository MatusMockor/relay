// @vitest-environment jsdom
import './support/node-abort-globals';
import { DeviceSettingsStore } from '@relay/local-runtime';
import { DeviceSettingsSchema } from '@relay/shared/domain';
import { pushLayer } from '@relay/ui';
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { composeIpc } from '../../src/main/composition/compose-ipc';
import { createDiscordWeb, type DiscordWeb } from '../../src/main/discord-web/create-discord-web';
import { JsonFile } from '../../src/main/storage/json-file';
import { createRelayBridge } from '../../src/preload/create-bridge';
import { AppContextProvider } from '../../src/renderer/src/data/hooks/services-context';
import {
  type DiscordShortcutView,
  DiscordView,
} from '../../src/renderer/src/features/discord-web/DiscordView';
import { createBrowserPlatform } from '../../src/renderer/src/platform/BrowserPlatform';
import { createElectronPlatform } from '../../src/renderer/src/platform/ElectronPlatform';
import type { Platform } from '../../src/renderer/src/platform/Platform';
import { SessionController } from '../../src/renderer/src/session/SessionController';
import { useSessionStore } from '../../src/renderer/src/session/session-store';
import { INBOX } from '../../src/renderer/src/state/folders';
import { useToastStore } from '../../src/renderer/src/state/toast-store';
import { setUi, useUiStore } from '../../src/renderer/src/state/ui-store';
import { resetStores } from '../../src/renderer/test/support/render-app';
import { InMemoryIpc } from '../main/in-memory-ipc';
import {
  FakeDiscordHost,
  FakeDiscordProfile,
  RecordingBrowser,
} from '../main/support/discord-web-doubles';
import { createTestLogger } from '../main/support/memory-log-sink';
import { createTempDir, type TempDir } from '../main/support/temp-dir';

const appMetadata = {
  name: 'Relay',
  version: '0.1.39',
  isPackaged: true,
  platform: 'darwin',
  electronVersion: '45.3.2',
};
const GENERAL: DiscordShortcutView = {
  serverId: '123456789012345678',
  channelId: '876543210987654321',
  label: 'Všeobecné',
};
const HELP: DiscordShortcutView = { ...GENERAL, channelId: '876543210987654322', label: 'Pomoc' };
const GENERAL_URL = 'https://discord.com/channels/123456789012345678/876543210987654321';
const HELP_URL = 'https://discord.com/channels/123456789012345678/876543210987654322';

describe('Discord view', () => {
  let dir: TempDir;
  let running: DiscordWeb | null = null;

  beforeEach(async () => {
    resetStores();
    dir = await createTempDir();
  });

  afterEach(async () => {
    resetStores();
    document.body.classList.remove('rz-drag');
    await running?.stop();
    running = null;
    await dir.remove();
  });

  const startDesktop = async (enabled = true) => {
    const deviceSettings = new DeviceSettingsStore(
      new JsonFile(dir.file('device-settings.json'), DeviceSettingsSchema),
    );
    await deviceSettings.update({ features: { discord: enabled } });
    const profile = new FakeDiscordProfile();
    const host = new FakeDiscordHost();
    const discordWeb = createDiscordWeb({
      deviceSettings,
      preferencesFile: dir.file('discord-web.json'),
      logger: createTestLogger().logger,
      opener: new RecordingBrowser(),
      currentHost: () => host,
      createProfile: () => profile,
    });
    running = discordWeb;
    await discordWeb.start();
    const bridge = createRelayBridge(
      new InMemoryIpc(composeIpc({ app: appMetadata, deviceSettings, discordWeb })),
      () => 'stream-1',
    );
    return { platform: createElectronPlatform(bridge), profile, host };
  };

  const open = (platform: Platform, shortcut = GENERAL) => {
    const opened: string[] = [];
    const recording: Platform = {
      ...platform,
      openExternal: (url) => {
        opened.push(url);
      },
    };
    const session = new SessionController(recording, useSessionStore);
    const page = (current: DiscordShortcutView) => (
      <AppContextProvider value={{ platform: recording, session }}>
        <DiscordView shortcut={current} />
      </AppContextProvider>
    );
    const rendered = render(page(shortcut));
    return {
      opened,
      unmount: rendered.unmount,
      switchTo: (next: DiscordShortcutView) => {
        rendered.rerender(page(next));
      },
    };
  };

  it('opens the shortcut and hides the view when the owner leaves', async () => {
    const { platform, profile } = await startDesktop();
    const { unmount, switchTo } = open(platform);
    await waitFor(() => {
      expect(profile.views[0]?.webContents.loads).toEqual([GENERAL_URL]);
    });
    switchTo(HELP);
    await waitFor(() => {
      expect(profile.views[0]?.webContents.loads).toEqual([GENERAL_URL, HELP_URL]);
    });
    expect(profile.views[0]?.visible).toBe(true);
    unmount();
    await waitFor(() => {
      expect(profile.views[0]?.visible).toBe(false);
    });
    open(platform, HELP);
    await waitFor(() => {
      expect(profile.views[0]?.visible).toBe(true);
    });
    expect(profile.views).toHaveLength(1);
    expect(profile.views[0]?.webContents.loads).toEqual([GENERAL_URL, HELP_URL]);
  });

  it('hides the view while any layer is open', async () => {
    const { platform, profile } = await startDesktop();
    open(platform);
    await waitFor(() => {
      expect(profile.views[0]?.visible).toBe(true);
    });
    let close: () => void = () => undefined;
    act(() => {
      close = pushLayer(() => undefined);
    });
    await waitFor(() => {
      expect(profile.views[0]?.visible).toBe(false);
    });
    expect(screen.getByText('Discord je na chvíľu skrytý')).toBeDefined();
    act(() => {
      close();
    });
    await waitFor(() => {
      expect(profile.views[0]?.visible).toBe(true);
    });
    expect(profile.views[0]?.webContents.loads).toEqual([GENERAL_URL]);
  });

  it('hides the view while a panel is being resized', async () => {
    const { platform, profile } = await startDesktop();
    open(platform);
    await waitFor(() => {
      expect(profile.views[0]?.visible).toBe(true);
    });
    document.body.classList.add('rz-drag');
    await waitFor(() => {
      expect(profile.views[0]?.visible).toBe(false);
    });
    document.body.classList.remove('rz-drag');
    await waitFor(() => {
      expect(profile.views[0]?.visible).toBe(true);
    });
  });

  it('moves the view with the window and its zoom', async () => {
    const { platform, profile, host } = await startDesktop();
    open(platform);
    await waitFor(() => {
      expect(profile.views[0]?.bounds).not.toBeNull();
    });
    const frame = document.querySelector('.dw-frame');
    expect(frame).not.toBeNull();
    if (frame === null) {
      return;
    }
    frame.getBoundingClientRect = () => new DOMRect(200, 80, 600, 400);
    host.zoom = 1.5;
    act(() => {
      window.dispatchEvent(new Event('resize'));
    });
    await waitFor(() => {
      expect(profile.views[0]?.bounds).toEqual({ x: 300, y: 120, width: 900, height: 600 });
    });
  });

  it('offers another try when the page does not load', async () => {
    const { platform, profile } = await startDesktop();
    open(platform);
    await waitFor(() => {
      expect(profile.views).toHaveLength(1);
    });
    const contents = profile.views[0]?.webContents;
    expect(contents).toBeDefined();
    if (contents === undefined) {
      return;
    }
    contents.nextLoad = () =>
      Promise.reject(Object.assign(new Error('offline'), { code: 'ERR_INTERNET_DISCONNECTED' }));
    fireEvent.click(screen.getByRole('button', { name: 'Načítať znova' }));
    expect(await screen.findByText('Discord sa nepodarilo načítať')).toBeDefined();
    expect(profile.views[0]?.visible).toBe(false);
    contents.nextLoad = () => Promise.resolve();
    fireEvent.click(screen.getByRole('button', { name: 'Skúsiť znova' }));
    await waitFor(() => {
      expect(profile.views[0]?.visible).toBe(true);
    });
  });

  it('forgets the profile only after a confirmation and returns to the inbox', async () => {
    const { platform, profile } = await startDesktop();
    setUi({ folder: { kind: 'view', view: 'drafts' } });
    open(platform);
    await waitFor(() => {
      expect(profile.views[0]?.visible).toBe(true);
    });
    fireEvent.click(screen.getByRole('button', { name: 'Odhlásiť a zabudnúť' }));
    const dialog = await screen.findByRole('alertdialog');
    await waitFor(() => {
      expect(profile.views[0]?.visible).toBe(false);
    });
    expect(profile.openViewsAtClear).toEqual([]);
    fireEvent.click(within(dialog).getByRole('button', { name: /Odhlásiť a zabudnúť/ }));
    await waitFor(() => {
      expect(profile.openViewsAtClear).toEqual([0]);
    });
    await waitFor(() => {
      expect(useUiStore.getState().folder).toEqual(INBOX);
    });
    expect(useToastStore.getState().toast?.message).toBe(
      'Discord je odhlásený a jeho dáta sú zmazané',
    );
  });

  it('turns notifications on from the toolbar', async () => {
    const { platform } = await startDesktop();
    open(platform);
    const toggle = screen.getByRole('switch', { name: 'Upozornenia z Discordu' });
    await waitFor(() => {
      expect(toggle).toHaveProperty('disabled', false);
    });
    expect(toggle.getAttribute('aria-checked')).toBe('false');
    fireEvent.click(toggle);
    await waitFor(() => {
      expect(toggle.getAttribute('aria-checked')).toBe('true');
    });
    expect(running?.switches.preferences()).toEqual({ notifications: true });
  });

  it('opens the same address in the browser and goes back to Relay', async () => {
    const { platform } = await startDesktop();
    setUi({ folder: { kind: 'view', view: 'drafts' } });
    const { opened } = open(platform);
    fireEvent.click(screen.getByRole('button', { name: 'Otvoriť v prehliadači' }));
    expect(opened).toEqual([GENERAL_URL]);
    fireEvent.click(screen.getByRole('button', { name: 'Späť do Relay' }));
    expect(useUiStore.getState().folder).toEqual(INBOX);
  });

  it('creates no view while the feature is off', async () => {
    const { platform, profile } = await startDesktop(false);
    open(platform);
    expect(await screen.findByText('Discord je vypnutý')).toBeDefined();
    expect(profile.views).toEqual([]);
  });

  it('offers only a link when Relay runs in a browser', () => {
    const { opened } = open(createBrowserPlatform(null));
    fireEvent.click(screen.getByRole('button', { name: 'Otvoriť Discord' }));
    expect(opened).toEqual([GENERAL_URL]);
    expect(screen.queryByRole('button', { name: 'Odhlásiť a zabudnúť' })).toBeNull();
  });
});
