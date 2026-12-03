import type { DeviceSettingsStore } from '@relay/local-runtime';
import type { IpcInvokeHandlers } from '@relay/local-runtime/ipc';

export const createDeviceSettingsHandlers = (store: DeviceSettingsStore): IpcInvokeHandlers => ({
  'settings.device.get': () => store.get(),
  'settings.device.set': (patch) => store.update(patch),
});
