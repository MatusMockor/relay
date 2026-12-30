import { DEFAULT_DEVICE_SETTINGS } from '@relay/shared';
import { describe, expect, it } from 'vitest';
import { mergeDeviceSettings, parseStoredDeviceSettings } from '../src/platform/device-settings';

const SHORTCUT = {
  id: 'komunita',
  serverId: '123456789012345678',
  channelId: null,
  label: 'Komunita',
};

describe('browser device settings', () => {
  it('replaces hidden sources and merges Discord settings field by field', () => {
    const first = mergeDeviceSettings(DEFAULT_DEVICE_SETTINGS, {
      hiddenSources: ['slack', 'mail'],
      discord: { shortcuts: [SHORTCUT] },
    });
    const second = mergeDeviceSettings(first, {
      discord: { notifications: true },
    });

    expect(second.hiddenSources).toEqual(['slack', 'mail']);
    expect(mergeDeviceSettings(second, { hiddenSources: [] }).hiddenSources).toEqual([]);
    expect(second.discord).toEqual({ shortcuts: [SHORTCUT], notifications: true });
    expect(mergeDeviceSettings(second, { discord: { shortcuts: [] } }).discord).toEqual({
      shortcuts: [],
      notifications: true,
    });
  });

  it('loads settings stored by an older version', () => {
    const { hiddenSources: _hidden, discord: _discord, ...legacy } = DEFAULT_DEVICE_SETTINGS;

    const features = { chat: false, discord: false, launcher: false, agentOverview: false };

    expect(parseStoredDeviceSettings(JSON.stringify(legacy))).toEqual(DEFAULT_DEVICE_SETTINGS);
    expect(parseStoredDeviceSettings(JSON.stringify({ ...legacy, features }))).toEqual(
      DEFAULT_DEVICE_SETTINGS,
    );
  });
});
