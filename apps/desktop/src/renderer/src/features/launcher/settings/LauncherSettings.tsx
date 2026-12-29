import { describeError } from '@relay/client';
import { Switch } from '@relay/ui';
import { useMutation } from '@tanstack/react-query';
import { useAppContext } from '../../../data/hooks/services-context';
import { useDeviceFeatures } from '../../../data/hooks/use-device-features';
import { useSaveDeviceSettings } from '../../../data/hooks/use-device-settings';
import { showFailure } from '../../../state/toast-store';
import { SettingRow } from '../../settings/SettingRow';
import { SettingsGroup } from '../../settings/SettingsGroup';
import { useLauncherClient } from '../use-launcher-client';
import { ConnectionSettings } from './ConnectionSettings';

export function LauncherSettings() {
  const { bridge } = useAppContext().platform;
  const { launcher } = useDeviceFeatures();
  const client = useLauncherClient();
  const saveSettings = useSaveDeviceSettings();
  const save = useMutation({
    mutationFn: (enabled: boolean) => saveSettings({ features: { launcher: enabled } }),
    networkMode: 'always',
    onError: (error) => {
      showFailure(describeError(error));
    },
  });
  if (bridge === null) {
    return null;
  }
  return (
    <>
      <SettingsGroup title="Spúšťanie agentov" />
      <SettingRow
        title="Skontrolovať v kóde"
        description="Zo správy v Slacku alebo z mailu spustí vlákno v T3 Code. Do Slacku ani mailom nič neposiela."
      >
        <Switch
          label="Skontrolovať v kóde"
          checked={launcher}
          disabled={save.isPending}
          onChange={(enabled) => {
            save.mutate(enabled);
          }}
        />
      </SettingRow>
      {client === null ? null : <ConnectionSettings client={client} />}
    </>
  );
}
