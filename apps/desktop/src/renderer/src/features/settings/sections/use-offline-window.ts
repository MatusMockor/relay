import { DEFAULT_OFFLINE_WINDOW, type DeviceSettings, type OfflineWindow } from '@relay/shared';
import { useQueryClient } from '@tanstack/react-query';
import { useAppContext } from '../../../data/hooks/services-context';
import { DEVICE_SETTINGS_QUERY, useDeviceSettings } from '../../../data/hooks/use-device-settings';
import { showToast } from '../../../state/toast-store';

export const useOfflineWindow = (): readonly [OfflineWindow, (next: OfflineWindow) => void] => {
  const { platform } = useAppContext();
  const client = useQueryClient();
  const device = useDeviceSettings();
  const choose = (next: OfflineWindow) => {
    const previous = client.getQueryData<DeviceSettings>(DEVICE_SETTINGS_QUERY);
    if (previous !== undefined) {
      client.setQueryData<DeviceSettings>(DEVICE_SETTINGS_QUERY, {
        ...previous,
        offlineWindow: next,
      });
    }
    platform
      .updateDeviceSettings({ offlineWindow: next })
      .then((saved) => {
        client.setQueryData(DEVICE_SETTINGS_QUERY, saved);
      })
      .catch(() => {
        client.setQueryData(DEVICE_SETTINGS_QUERY, previous);
        showToast('Nastavenie offline pošty sa nepodarilo uložiť');
      });
  };
  return [device.data?.offlineWindow ?? DEFAULT_OFFLINE_WINDOW, choose];
};
