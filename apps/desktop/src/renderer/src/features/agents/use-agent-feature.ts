import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useAppContext } from '../../data/hooks/services-context';

const DEVICE_SETTINGS_QUERY = ['device-settings'] as const;

export const useAgentFeature = () => {
  const { platform } = useAppContext();
  const queryClient = useQueryClient();
  const settings = useQuery({
    queryKey: DEVICE_SETTINGS_QUERY,
    queryFn: () => platform.deviceSettings(),
    networkMode: 'always',
  });
  const save = useMutation({
    mutationFn: (agentOverview: boolean) =>
      platform.updateDeviceSettings({ features: { agentOverview } }),
    networkMode: 'always',
    onSuccess: (saved) => {
      queryClient.setQueryData(DEVICE_SETTINGS_QUERY, saved);
    },
  });
  return {
    enabled: settings.data?.features.agentOverview ?? false,
    loaded: settings.data !== undefined,
    save,
  };
};
