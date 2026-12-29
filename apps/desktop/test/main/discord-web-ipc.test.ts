import { readFile } from 'node:fs/promises';
import { DeviceSettingsStore } from '@relay/local-runtime';
import { DeviceSettingsSchema } from '@relay/shared/domain';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { composeIpc } from '../../src/main/composition/compose-ipc';
import { createDiscordWeb, type DiscordWeb } from '../../src/main/discord-web/create-discord-web';
import type { DiscordWebAccess } from '../../src/main/discord-web/discord-web-ports';
import { JsonFile } from '../../src/main/storage/json-file';
import { createRelayBridge } from '../../src/preload/create-bridge';
import { InMemoryIpc } from './in-memory-ipc';
import {
  FakeDiscordHost,
  FakeDiscordProfile,
  RecordingBrowser,
} from './support/discord-web-doubles';
import { createTestLogger } from './support/memory-log-sink';
import { createTempDir, type TempDir } from './support/temp-dir';

const appMetadata = {
  name: 'Relay',
  version: '0.1.39',
  isPackaged: true,
  platform: 'darwin',
  electronVersion: '45.3.2',
};
const target = { serverId: '123456789012345678', channelId: null };
const bounds = { x: 0, y: 0, width: 100, height: 100 };
const request = { target, bounds, reload: false };
const forbidden = { ok: false, error: { code: 'forbidden', message: 'Discord je vypnutý' } };

describe('Discord web over IPC', () => {
  let dir: TempDir;
  let running: DiscordWeb[] = [];

  beforeEach(async () => {
    dir = await createTempDir();
  });

  afterEach(async () => {
    await Promise.all(running.map((discordWeb) => discordWeb.stop()));
    running = [];
    await dir.remove();
  });

  const start = async () => {
    const deviceSettings = new DeviceSettingsStore(
      new JsonFile(dir.file('device-settings.json'), DeviceSettingsSchema),
    );
    const profile = new FakeDiscordProfile();
    const host = new FakeDiscordHost();
    const accesses: DiscordWebAccess[] = [];
    const discordWeb = createDiscordWeb({
      deviceSettings,
      preferencesFile: dir.file('discord-web.json'),
      logger: createTestLogger().logger,
      opener: new RecordingBrowser(),
      currentHost: () => host,
      createProfile: (access) => {
        accesses.push(access);
        return profile;
      },
    });
    running.push(discordWeb);
    await discordWeb.start();
    const bridge = createRelayBridge(
      new InMemoryIpc(composeIpc({ app: appMetadata, deviceSettings, discordWeb })),
      () => 'stream-1',
    );
    const notifications = () => accesses.map((access) => access.notificationsEnabled());
    return { bridge, profile, host, notifications };
  };

  it('is off by default and creates no profile data', async () => {
    const { bridge, profile } = await start();
    expect(await bridge.invoke('app.discordWeb.show', request)).toEqual({
      ok: true,
      data: { status: 'inactive' },
    });
    expect(await bridge.invoke('app.discordWeb.forget')).toEqual(forbidden);
    expect(await bridge.invoke('app.discordWeb.preferences')).toEqual(forbidden);
    expect(await bridge.invoke('app.discordWeb.setPreferences', { notifications: true })).toEqual(
      forbidden,
    );
    expect(profile.views).toEqual([]);
    expect(profile.openViewsAtClear).toEqual([]);
  });

  it('follows the feature switch and closes the page when it is turned off', async () => {
    const { bridge, profile, host } = await start();
    await bridge.invoke('settings.device.set', { features: { discord: true } });
    expect(await bridge.invoke('app.discordWeb.show', request)).toEqual({
      ok: true,
      data: { status: 'ready' },
    });
    expect(host.children).toHaveLength(1);
    await bridge.invoke('settings.device.set', { features: { discord: false } });
    expect(host.children).toEqual([]);
    expect(profile.views[0]?.webContents.isDestroyed()).toBe(true);
    expect(await bridge.invoke('app.discordWeb.show', request)).toEqual({
      ok: true,
      data: { status: 'inactive' },
    });
  });

  it('keeps notifications denied until the owner turns them on and remembers the choice', async () => {
    const first = await start();
    await first.bridge.invoke('settings.device.set', { features: { discord: true } });
    expect(await first.bridge.invoke('app.discordWeb.preferences')).toEqual({
      ok: true,
      data: { notifications: false },
    });
    expect(first.notifications()).toEqual([false]);
    await first.bridge.invoke('app.discordWeb.setPreferences', { notifications: true });
    expect(first.notifications()).toEqual([true]);
    expect(JSON.parse(await readFile(dir.file('discord-web.json'), 'utf8'))).toEqual({
      notifications: true,
    });
    const second = await start();
    expect(second.notifications()).toEqual([true]);
    await second.bridge.invoke('settings.device.set', { features: { discord: false } });
    expect(second.notifications()).toEqual([false]);
  });

  it('clears the profile once the page is closed', async () => {
    const { bridge, profile } = await start();
    await bridge.invoke('settings.device.set', { features: { discord: true } });
    await bridge.invoke('app.discordWeb.show', request);
    expect(await bridge.invoke('app.discordWeb.forget')).toEqual({ ok: true, data: { ok: true } });
    expect(profile.openViewsAtClear).toEqual([0]);
  });

  it('refuses an address instead of an id', async () => {
    const { bridge, profile } = await start();
    await bridge.invoke('settings.device.set', { features: { discord: true } });
    const result = await bridge.invoke('app.discordWeb.show', {
      ...request,
      target: { serverId: 'https://evil.example/', channelId: null },
    });
    expect(result.ok).toBe(false);
    expect(profile.views).toEqual([]);
  });
});
