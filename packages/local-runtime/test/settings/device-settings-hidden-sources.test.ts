import type { DeviceSettings, SourceKey } from '@relay/shared/domain';
import { describe, expect, it } from 'vitest';
import { DeviceSettingsStore } from '../../src/settings/device-settings-store';
import { MemoryJsonDocument } from '../support/memory-json-document';

describe('DeviceSettingsStore hidden sources', () => {
  it('replaces the hidden sources as a whole and keeps them across other updates', async () => {
    const document = new MemoryJsonDocument<DeviceSettings>();
    const store = new DeviceSettingsStore(document);

    await store.update({ hiddenSources: ['slack'] });
    await store.update({ hiddenSources: ['t3', 'mail'] });
    await store.update({ theme: 'paper' });

    await expect(new DeviceSettingsStore(document).get()).resolves.toMatchObject({
      theme: 'paper',
      hiddenSources: ['t3', 'mail'],
    });
  });

  it('announces a change to its listeners', async () => {
    const store = new DeviceSettingsStore(new MemoryJsonDocument<DeviceSettings>());
    const seen: SourceKey[][] = [];
    store.onChange((settings) => {
      seen.push(settings.hiddenSources);
    });

    await store.update({ hiddenSources: ['slack'] });
    await store.update({ hiddenSources: [] });

    expect(seen).toEqual([['slack'], []]);
  });
});
