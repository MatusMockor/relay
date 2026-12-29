import { SettingsGroup } from '../../settings/SettingsGroup';
import { useLauncherClient } from '../use-launcher-client';
import { ConnectionSettings } from './ConnectionSettings';

export function LauncherSettings() {
  const client = useLauncherClient();
  if (client === null) {
    return null;
  }
  return (
    <>
      <SettingsGroup title="Spúšťanie agentov" />
      <p className="lch-lead">
        „Skontrolovať v kóde“ spustí zo správy alebo mailu vlákno v T3 Code. Do Slacku ani mailom
        nič neposiela.
      </p>
      <ConnectionSettings client={client} />
    </>
  );
}
