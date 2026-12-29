import { describeError } from '@relay/client';
import type { DeviceFeature } from '@relay/shared';
import { Switch } from '@relay/ui';
import { useState } from 'react';
import { useDeviceFeatures } from '../../data/hooks/use-device-features';
import { useSaveDeviceSettings } from '../../data/hooks/use-device-settings';
import { useSessionStore } from '../../session/session-store';
import { showToast } from '../../state/toast-store';
import { SettingRow } from './SettingRow';
import { SettingsGroup } from './SettingsGroup';

interface FeatureSpec {
  readonly feature: DeviceFeature;
  readonly title: string;
  readonly description: string;
}

const FEATURES: readonly FeatureSpec[] = [
  {
    feature: 'chat',
    title: 'Slack',
    description: 'Konverzácie zo Slacku v bočnom paneli a v spoločnom zozname s poštou.',
  },
  {
    feature: 'discord',
    title: 'Discord',
    description: 'Skratky na oficiálny web Discordu priamo v Relay.',
  },
  {
    feature: 'launcher',
    title: 'Spúšťanie agentov',
    description: 'Odovzdanie mailu alebo správy agentovi.',
  },
  {
    feature: 'agentOverview',
    title: 'Prehľad agentov',
    description: 'Stav agentov na jednom mieste.',
  },
];

const SLACK_LOCAL_ONLY = 'Slack funguje len v lokálnom režime, bez servera.';

export function FeatureSwitches() {
  const features = useDeviceFeatures();
  const save = useSaveDeviceSettings();
  const synced = useSessionStore((state) => state.services?.mode === 'synced');
  const [saving, setSaving] = useState(false);
  const change = async (feature: DeviceFeature, enabled: boolean) => {
    setSaving(true);
    try {
      await save({ features: { [feature]: enabled } });
    } catch (error) {
      showToast(describeError(error));
    } finally {
      setSaving(false);
    }
  };
  return (
    <>
      <SettingsGroup title="Voliteľné funkcie" />
      {FEATURES.map(({ feature, title, description }) => {
        const blocked = feature === 'chat' && synced;
        return (
          <SettingRow
            key={feature}
            title={title}
            description={blocked ? SLACK_LOCAL_ONLY : description}
          >
            <Switch
              label={title}
              checked={features[feature] && !blocked}
              disabled={saving || blocked}
              onChange={(enabled) => {
                void change(feature, enabled);
              }}
            />
          </SettingRow>
        );
      })}
    </>
  );
}
