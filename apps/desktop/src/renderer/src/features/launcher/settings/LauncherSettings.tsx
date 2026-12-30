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
      <p className="lch-note">
        Spúšťanie má v T3 Code vlastné prihlásenie, oddelené od prehľadu agentov, lebo prehľad smie
        iba čítať a spúšťanie smie vytvárať vlákna.
      </p>
      <p className="lch-note">
        Párovací kód vytvoríš v T3 Code v časti Settings &gt; Sharing &amp; access alebo na serveri
        príkazom <code>t3 auth pairing create</code>.
      </p>
      <ConnectionSettings client={client} />
    </>
  );
}
