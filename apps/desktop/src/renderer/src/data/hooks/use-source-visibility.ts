import {
  isAgentOverviewEnabled,
  isDiscordLaunchEnabled,
  isLauncherEnabled,
  type SourceKey,
  type SourceVisibility,
  SOURCE_KEYS,
  withSourceHidden,
} from '@relay/shared';
import { useMutation } from '@tanstack/react-query';
import { useAppContext } from './services-context';
import { useDeviceSettings, useSaveDeviceSettings } from './use-device-settings';

const NOT_LOADED: SourceVisibility = { hiddenSources: SOURCE_KEYS };

export const useSourceVisibility = (): SourceVisibility => useDeviceSettings().data ?? NOT_LOADED;

export const useSourceVisible = (key: SourceKey): boolean =>
  !useSourceVisibility().hiddenSources.includes(key);

export const useAgentOverviewEnabled = (): boolean => isAgentOverviewEnabled(useSourceVisibility());

export const useLauncherVisible = (): boolean => isLauncherEnabled(useSourceVisibility());

export const useDiscordLaunchVisible = (): boolean => isDiscordLaunchEnabled(useSourceVisibility());

export interface SourceVisibilityChange {
  readonly source: SourceKey;
  readonly hidden: boolean;
}

export const useSetSourceHidden = () => {
  const { platform } = useAppContext();
  const save = useSaveDeviceSettings();
  return useMutation({
    scope: { id: 'source-visibility' },
    networkMode: 'always',
    mutationFn: async ({ source, hidden }: SourceVisibilityChange) =>
      save({ hiddenSources: withSourceHidden(await platform.deviceSettings(), source, hidden) }),
  });
};
