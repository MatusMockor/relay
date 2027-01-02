import {
  type AgentNotifications,
  type AgentNotificationsPatch,
  defaultAgentNotifications,
  type DeviceSettings,
  mergeAgentNotifications,
} from '@relay/shared';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useAppContext } from '../../../data/hooks/services-context';
import { DEVICE_SETTINGS_QUERY, useDeviceSettings } from '../../../data/hooks/use-device-settings';
import { showToast } from '../../../state/toast-store';

const SAVING = ['agent-notifications', 'save'] as const;

type Change = (current: AgentNotifications) => AgentNotificationsPatch;

interface Saving {
  readonly patch: AgentNotificationsPatch;
  readonly previous: DeviceSettings | undefined;
}

export const useAgentNotifications = (): readonly [
  AgentNotifications,
  (change: Change) => void,
] => {
  const { platform } = useAppContext();
  const client = useQueryClient();
  const device = useDeviceSettings();
  const { mutate } = useMutation<DeviceSettings, Error, Saving>({
    mutationKey: SAVING,
    scope: { id: 'agent-notifications' },
    networkMode: 'always',
    mutationFn: ({ patch }) => platform.updateDeviceSettings({ agentNotifications: patch }),
    onSuccess: (saved) => {
      if (client.isMutating({ mutationKey: SAVING }) <= 1) {
        client.setQueryData(DEVICE_SETTINGS_QUERY, saved);
      }
    },
    onError: (_error, { previous }) => {
      client.setQueryData(DEVICE_SETTINGS_QUERY, previous);
      showToast('Nastavenie upozornení sa nepodarilo uložiť');
    },
  });
  const save = (change: Change) => {
    const previous = client.getQueryData<DeviceSettings>(DEVICE_SETTINGS_QUERY);
    const current = previous?.agentNotifications ?? defaultAgentNotifications();
    const patch = change(current);
    if (previous !== undefined) {
      client.setQueryData<DeviceSettings>(DEVICE_SETTINGS_QUERY, {
        ...previous,
        agentNotifications: mergeAgentNotifications(current, patch),
      });
    }
    mutate({ patch, previous });
  };
  return [device.data?.agentNotifications ?? defaultAgentNotifications(), save];
};
