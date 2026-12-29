import { type DeviceSettings, type DeviceSettingsPatch } from '@relay/shared';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useCallback } from 'react';
import { useAppContext } from './services-context';

export const DEVICE_SETTINGS_QUERY = ['device-settings'] as const;

export const useDeviceSettings = () => {
  const { platform } = useAppContext();
  return useQuery({
    queryKey: DEVICE_SETTINGS_QUERY,
    queryFn: () => platform.deviceSettings(),
    networkMode: 'always',
  });
};

export const useSaveDeviceSettings = () => {
  const { platform } = useAppContext();
  const queryClient = useQueryClient();
  return useCallback(
    async (patch: DeviceSettingsPatch): Promise<DeviceSettings> => {
      const saved = await platform.updateDeviceSettings(patch);
      queryClient.setQueryData(DEVICE_SETTINGS_QUERY, saved);
      return saved;
    },
    [platform, queryClient],
  );
};
