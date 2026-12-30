import { useMemo } from 'react';
import { useAppContext } from '../../data/hooks/services-context';
import { useLauncherVisible } from '../../data/hooks/use-source-visibility';
import { createLauncherClient, type LauncherClient } from './launcher-client';

export const useLauncherClient = (): LauncherClient | null => {
  const { bridge } = useAppContext().platform;
  const launcher = useLauncherVisible();
  return useMemo(
    () => (launcher && bridge !== null ? createLauncherClient(bridge) : null),
    [bridge, launcher],
  );
};

export const useLauncherEnabled = (): boolean => useLauncherClient() !== null;
