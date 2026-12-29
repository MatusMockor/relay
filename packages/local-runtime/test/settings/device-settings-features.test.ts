import type { DeviceSettings } from '@relay/shared/domain';
import { describe, expect, it } from 'vitest';
import { DeviceSettingsStore } from '../../src/settings/device-settings-store';
import { MemoryJsonDocument } from '../support/memory-json-document';

const OFF = { chat: false, discord: false, launcher: false, agentOverview: false };

describe('DeviceSettingsStore features', () => {
  it('merges features one by one and keeps them across other updates', async () => {
    const document = new MemoryJsonDocument<DeviceSettings>();
    const store = new DeviceSettingsStore(document);

    await store.update({ features: { chat: true } });
    await store.update({ features: { launcher: true } });
    await store.update({ theme: 'paper' });

    await expect(new DeviceSettingsStore(document).get()).resolves.toMatchObject({
      theme: 'paper',
      features: { ...OFF, chat: true, launcher: true },
    });
  });

  it('announces a feature change to its listeners', async () => {
    const store = new DeviceSettingsStore(new MemoryJsonDocument<DeviceSettings>());
    const seen: boolean[] = [];
    store.onChange((settings) => {
      seen.push(settings.features.chat);
    });

    await store.update({ features: { chat: true } });
    await store.update({ features: { chat: false } });

    expect(seen).toEqual([true, false]);
  });
});
