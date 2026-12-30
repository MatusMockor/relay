import { describe, expect, it } from 'vitest';
import {
  DEFAULT_DEVICE_SETTINGS,
  DeviceSettingsPatchSchema,
  DeviceSettingsSchema,
  isChatEnabled,
  mergeDeviceFeatures,
} from '../src/domain';

const OFF = { chat: false, discord: false, launcher: false, agentOverview: false };

const storedBeforeFeatures = {
  savedServers: [],
  activeServerUrl: null,
  mode: 'local',
  panelWidths: { sidebar: 240, list: 420, rightPanel: 320 },
  selectedAccountId: null,
  theme: 'dark',
  offlineWindow: '6m',
};

describe('device features', () => {
  it('are all off by default, also for settings stored before they existed', () => {
    expect(DEFAULT_DEVICE_SETTINGS.features).toEqual(OFF);
    expect(DeviceSettingsSchema.parse(storedBeforeFeatures)).toEqual({
      ...storedBeforeFeatures,
      features: OFF,
      discord: { shortcuts: [], notifications: false },
    });
  });

  it('fill in features missing from a file written by an older version', () => {
    const stored = { ...storedBeforeFeatures, features: { chat: true } };

    expect(DeviceSettingsSchema.parse(stored).features).toEqual({ ...OFF, chat: true });
  });

  it('do not turn a partial patch into a full one', () => {
    expect(DeviceSettingsPatchSchema.parse({ features: { chat: true } })).toEqual({
      features: { chat: true },
    });
    expect(DeviceSettingsPatchSchema.parse({ theme: 'dark' })).toEqual({ theme: 'dark' });
    expect(DeviceSettingsPatchSchema.safeParse({ features: { chat: 'yes' } }).success).toBe(false);
  });

  it('merge a patch over the current values', () => {
    const current = { ...OFF, discord: true };

    expect(mergeDeviceFeatures(current, { chat: true })).toEqual({ ...current, chat: true });
    expect(mergeDeviceFeatures(current, { discord: false })).toEqual(OFF);
    expect(mergeDeviceFeatures(current, undefined)).toEqual(current);
  });

  it('enable chat only in local mode', () => {
    const on = { ...OFF, chat: true };

    expect(isChatEnabled({ mode: 'local', features: on })).toBe(true);
    expect(isChatEnabled({ mode: 'local', features: OFF })).toBe(false);
    expect(isChatEnabled({ mode: 'synced', features: on })).toBe(false);
    expect(isChatEnabled({ mode: null, features: on })).toBe(false);
  });
});
