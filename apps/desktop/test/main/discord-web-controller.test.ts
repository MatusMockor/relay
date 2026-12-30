import { DeviceSettingsStore } from '@relay/local-runtime';
import type { DeviceSettings } from '@relay/shared/domain';
import type { DiscordWebTarget } from '@relay/shared/ipc';
import { describe, expect, it } from 'vitest';
import { DiscordWebController } from '../../src/main/discord-web/discord-web-controller';
import { DiscordWebSwitches } from '../../src/main/discord-web/discord-web-switches';
import {
  FakeDiscordHost,
  FakeDiscordProfile,
  RecordingBrowser,
} from './support/discord-web-doubles';

const GENERAL: DiscordWebTarget = {
  serverId: '123456789012345678',
  channelId: '876543210987654321',
};
const SERVER_ONLY: DiscordWebTarget = { ...GENERAL, channelId: null };
const GENERAL_URL = 'https://discord.com/channels/123456789012345678/876543210987654321';
const SERVER_URL = 'https://discord.com/channels/123456789012345678';
const BOUNDS = { x: 200, y: 50, width: 800, height: 600 };

const loadError = (code: string) => Object.assign(new Error(code), { code });

const setup = async (enabled = true) => {
  let stored: DeviceSettings | null = null;
  const settings = new DeviceSettingsStore({
    read: () => Promise.resolve(stored),
    write: (value) => {
      stored = value;
      return Promise.resolve();
    },
  });
  await settings.update({ hiddenSources: enabled ? [] : ['discord'] });
  const access = new DiscordWebSwitches(settings);
  await access.start(() => undefined);
  const profile = new FakeDiscordProfile();
  const hosts: { current: FakeDiscordHost | null } = { current: new FakeDiscordHost() };
  const discord = new DiscordWebController({
    access,
    profile,
    opener: new RecordingBrowser(),
    currentHost: () => hosts.current,
  });
  const show = (target = GENERAL, reload = false) =>
    discord.show({ target, bounds: BOUNDS, reload });
  return { profile, hosts, discord, show };
};

describe('DiscordWebController', () => {
  it('creates nothing while the feature is off', async () => {
    const { profile, discord, show } = await setup(false);
    expect(await show()).toBe('inactive');
    discord.setBounds(BOUNDS);
    discord.hide();
    expect(profile.views).toEqual([]);
  });

  it('keeps one view and loads only when the address changes or a reload is asked for', async () => {
    const { profile, hosts, discord, show } = await setup();
    expect(await show()).toBe('ready');
    discord.hide();
    expect(profile.views[0]?.visible).toBe(false);
    expect(await show()).toBe('ready');
    expect(profile.views).toHaveLength(1);
    expect(profile.views[0]?.visible).toBe(true);
    expect(profile.views[0]?.webContents.loads).toEqual([GENERAL_URL]);
    await show(SERVER_ONLY);
    await show(SERVER_ONLY, true);
    expect(profile.views[0]?.webContents.loads).toEqual([GENERAL_URL, SERVER_URL, SERVER_URL]);
    expect(hosts.current?.children).toEqual(profile.views);
  });

  it('places the view by the zoom of the window at that moment', async () => {
    const { profile, hosts, discord, show } = await setup();
    await show();
    expect(profile.views[0]?.bounds).toEqual(BOUNDS);
    expect(hosts.current).not.toBeNull();
    if (hosts.current === null) {
      return;
    }
    hosts.current.zoom = 1.5;
    discord.setBounds(BOUNDS);
    expect(profile.views[0]?.bounds).toEqual({ x: 300, y: 75, width: 1200, height: 900 });
  });

  it('gives the keyboard back only when Discord had it', async () => {
    const { profile, hosts, discord, show } = await setup();
    await show();
    discord.hide();
    expect(hosts.current?.focusCalls).toBe(0);
    await show();
    profile.views.forEach((view) => {
      view.webContents.focused = true;
    });
    discord.hide();
    expect(hosts.current?.focusCalls).toBe(1);
  });

  it('closes the page with the window and starts again in a new window', async () => {
    const { profile, hosts, discord, show } = await setup();
    await show();
    hosts.current?.close();
    expect(profile.views[0]?.webContents.isDestroyed()).toBe(true);
    discord.setBounds(BOUNDS);
    hosts.current = null;
    expect(await show()).toBe('inactive');
    const reopened = new FakeDiscordHost();
    hosts.current = reopened;
    expect(await show()).toBe('ready');
    expect(profile.views).toHaveLength(2);
    expect(reopened.children).toEqual([profile.views[1]]);
    expect(profile.views[1]?.webContents.loads).toEqual([GENERAL_URL]);
  });

  it.each(['page:did-navigate', 'page:render-process-gone'])(
    'hides the view when the Relay page is gone on %s',
    async (event) => {
      const { profile, hosts, show } = await setup();
      await show();
      hosts.current?.emit(event);
      expect(profile.views[0]?.visible).toBe(false);
      expect(profile.views[0]?.webContents.isDestroyed()).toBe(false);
    },
  );

  it('hides a failed page and loads it again on the next show', async () => {
    const { profile, show } = await setup();
    await show(SERVER_ONLY);
    const [view] = profile.views;
    expect(view).toBeDefined();
    if (view === undefined) {
      return;
    }
    view.webContents.nextLoad = () => Promise.reject(loadError('ERR_INTERNET_DISCONNECTED'));
    expect(await show()).toBe('failed');
    expect(view.visible).toBe(false);
    view.webContents.nextLoad = () => Promise.resolve();
    expect(await show()).toBe('ready');
    expect(view.visible).toBe(true);
    expect(view.webContents.loads).toEqual([SERVER_URL, GENERAL_URL, GENERAL_URL]);
  });

  it('does not treat a load replaced by the page as a failure', async () => {
    const { profile, show } = await setup();
    await show(SERVER_ONLY);
    profile.views.forEach((view) => {
      view.webContents.nextLoad = () => Promise.reject(loadError('ERR_ABORTED'));
    });
    expect(await show()).toBe('ready');
    expect(profile.views[0]?.visible).toBe(true);
  });

  it('hides a crashed page and loads it again on the next show', async () => {
    const { profile, show } = await setup();
    await show();
    profile.views[0]?.webContents.emit('render-process-gone');
    expect(profile.views[0]?.visible).toBe(false);
    await show();
    expect(profile.views[0]?.webContents.loads).toEqual([GENERAL_URL, GENERAL_URL]);
  });

  it('starts with a new view after the page closed itself', async () => {
    const { profile, hosts, show } = await setup();
    await show();
    profile.views[0]?.webContents.close();
    expect(hosts.current?.children).toEqual([]);
    await show();
    expect(profile.views).toHaveLength(2);
  });

  it('closes the page before it clears the profile and shows nothing until it is done', async () => {
    const { profile, discord, show } = await setup();
    await show();
    let finishClear: () => void = () => undefined;
    profile.nextClear = () =>
      new Promise((resolve) => {
        finishClear = resolve;
      });
    const forgotten = discord.forget();
    const shown = show();
    await new Promise(setImmediate);
    expect(profile.openViewsAtClear).toEqual([0]);
    expect(profile.views).toHaveLength(1);
    finishClear();
    await forgotten;
    expect(await shown).toBe('ready');
    expect(profile.views).toHaveLength(2);
  });

  it('does not show a view that was hidden while the profile was being cleared', async () => {
    const { profile, discord, show } = await setup();
    let finishClear: () => void = () => undefined;
    profile.nextClear = () =>
      new Promise((resolve) => {
        finishClear = resolve;
      });
    const forgotten = discord.forget();
    const shown = show();
    discord.hide();
    await new Promise(setImmediate);
    finishClear();
    await forgotten;
    expect(await shown).toBe('inactive');
    expect(profile.views).toEqual([]);
  });

  it('does not finish stopping before a running clear is done', async () => {
    const { profile, discord } = await setup();
    let finishClear: () => void = () => undefined;
    profile.nextClear = () =>
      new Promise((resolve) => {
        finishClear = resolve;
      });
    const forgotten = discord.forget();
    let stopped = false;
    const stopping = discord.stop().then(() => {
      stopped = true;
    });
    await new Promise(setImmediate);
    expect(stopped).toBe(false);
    finishClear();
    await Promise.all([forgotten, stopping]);
    expect(stopped).toBe(true);
  });

  it('reports a failed clear and stays usable', async () => {
    const { profile, discord, show } = await setup();
    profile.nextClear = () => Promise.reject(new Error('disk'));
    await expect(discord.forget()).rejects.toThrow('disk');
    expect(await show()).toBe('ready');
  });
});
