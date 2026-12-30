import { DEFAULT_DEVICE_SETTINGS } from '@relay/shared';
import { describe, expect, it } from 'vitest';
import { mergeDeviceSettings, parseStoredDeviceSettings } from '../src/platform/device-settings';

describe('browser device settings features', () => {
  it('merges a feature patch without resetting the others', () => {
    const chat = mergeDeviceSettings(DEFAULT_DEVICE_SETTINGS, { features: { chat: true } });
    const both = mergeDeviceSettings(chat, { features: { discord: true } });

    expect(mergeDeviceSettings(both, { theme: 'paper' }).features).toEqual({
      chat: true,
      discord: true,
      launcher: false,
      agentOverview: false,
    });
  });

  it('reads settings stored before features existed', () => {
    const { features, ...legacy } = DEFAULT_DEVICE_SETTINGS;
    const stored = JSON.stringify({ ...legacy, mode: 'local' });

    expect(parseStoredDeviceSettings(stored)).toEqual({ ...legacy, mode: 'local', features });
  });
});
