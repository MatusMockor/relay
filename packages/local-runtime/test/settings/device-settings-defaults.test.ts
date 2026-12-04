import {
  DEFAULT_DEVICE_SETTINGS,
  DEFAULT_OFFLINE_WINDOW,
  type DeviceSettings,
} from '@relay/shared/domain';
import { describe, expect, it } from 'vitest';
import { DeviceSettingsStore } from '../../src/settings/device-settings-store';
import { MemoryJsonDocument } from '../support/memory-json-document';

describe('DeviceSettingsStore defaults', () => {
  it('uses the given defaults when the document is empty', async () => {
    const store = new DeviceSettingsStore(new MemoryJsonDocument<DeviceSettings>(), {
      ...DEFAULT_DEVICE_SETTINGS,
      offlineWindow: '3m',
    });

    await expect(store.get()).resolves.toMatchObject({ offlineWindow: '3m' });
  });

  it('falls back to the shared defaults without the argument', async () => {
    const store = new DeviceSettingsStore(new MemoryJsonDocument<DeviceSettings>());

    await expect(store.get()).resolves.toMatchObject({ offlineWindow: DEFAULT_OFFLINE_WINDOW });
  });
});
