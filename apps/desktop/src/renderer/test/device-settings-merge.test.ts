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
  it('merges features and Discord settings field by field', () => {
    const first = mergeDeviceSettings(DEFAULT_DEVICE_SETTINGS, {
      features: { chat: true },
      discord: { shortcuts: [SHORTCUT] },
    });
    const second = mergeDeviceSettings(first, {
      features: { discord: true },
      discord: { notifications: true },
    });

    expect(second.features).toEqual({
      chat: true,
      discord: true,
      launcher: false,
      agentOverview: false,
    });
    expect(second.discord).toEqual({ shortcuts: [SHORTCUT], notifications: true });
    expect(mergeDeviceSettings(second, { discord: { shortcuts: [] } }).discord).toEqual({
      shortcuts: [],
      notifications: true,
    });
  });

  it('loads settings stored by an older version', () => {
    const { features: _features, discord: _discord, ...legacy } = DEFAULT_DEVICE_SETTINGS;

    expect(parseStoredDeviceSettings(JSON.stringify(legacy))).toEqual(DEFAULT_DEVICE_SETTINGS);
  });
});
