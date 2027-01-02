import { SettingsGroup } from '../../settings/SettingsGroup';
import { useLauncherClient } from '../use-launcher-client';
import { ConnectionSettings } from './ConnectionSettings';
import { PairingCodeNote } from './PairingCodeNote';

export function LauncherSettings() {
  const client = useLauncherClient();
  if (client === null) {
    return null;
  }
  return (
    <>
      <SettingsGroup title="Spúšťanie agentov" />
      <p className="lch-lead">
        „Odovzdať agentovi“ spustí zo správy alebo mailu vlákno v T3 Code, „Nová práca“ ho spustí z
        tvojho zadania. Do Slacku ani mailom nič neposielajú.
      </p>
      <p className="lch-note">
        Spúšťanie má v T3 Code vlastné prihlásenie, oddelené od prehľadu agentov, lebo prehľad smie
        iba čítať a spúšťanie smie vytvárať vlákna.
      </p>
      <PairingCodeNote />
      <ConnectionSettings client={client} />
    </>
  );
}
