import { useMutation } from '@tanstack/react-query';
import { useDeviceSettings, useSaveDeviceSettings } from '../../data/hooks/use-device-settings';

export const useAgentFeature = () => {
  const { data } = useDeviceSettings();
  const saveSettings = useSaveDeviceSettings();
  const save = useMutation({
    mutationFn: (agentOverview: boolean) => saveSettings({ features: { agentOverview } }),
    networkMode: 'always',
  });
  return {
    enabled: data?.features.agentOverview ?? false,
    loaded: data !== undefined,
    save,
  };
};
