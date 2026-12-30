import { useMemo } from 'react';
import { useAppContext } from '../../data/hooks/services-context';
import { useDeviceFeatures } from '../../data/hooks/use-device-features';
import { createLauncherClient, type LauncherClient } from './launcher-client';

export const useLauncherClient = (): LauncherClient | null => {
  const { bridge } = useAppContext().platform;
  const { launcher } = useDeviceFeatures();
  return useMemo(
    () => (launcher && bridge !== null ? createLauncherClient(bridge) : null),
    [bridge, launcher],
  );
};

export const useLauncherEnabled = (): boolean => useLauncherClient() !== null;
