import { useChatEnabled, useUserSettings } from '@relay/client/react';
import { Segmented } from '@relay/ui';
import type { NotificationMode } from '@relay/shared';
import { setUi } from '../../../state/ui-store';
import { AgentNotificationSettings } from '../notifications/AgentNotificationSettings';
import { NotificationExceptions } from '../notifications/NotificationExceptions';
import { SettingsGroup } from '../SettingsGroup';
import { useUpdateSettings } from '../use-update-settings';
import { SectionHeader } from '../SectionHeader';

const MODES: readonly (readonly [NotificationMode, string, string])[] = [
  ['off', 'Vypnuté', 'Žiadne notifikácie o pošte. Otvoríš ju, keď sa rozhodneš ty.'],
  [
    'digest',
    'Súhrn každých 15 min',
    'Jedna notifikácia s počtom nových mailov v záložke Dôležité, napr. „Máš 3 nové správy“.',
  ],
  [
    'urgent',
    'Hneď pri dôležitých',
    'Notifikácia pri každom novom maile v záložke Dôležité s odosielateľom a predmetom. Maily v ostatných splitoch prídu potichu.',
  ],
];

const openAutomations = () => {
  setUi({ overlay: { kind: 'settings', section: 'automations', adding: false } });
};

function ChatNotificationsNote() {
  if (!useChatEnabled()) {
    return null;
  }
  return (
    <p className="sh-note">
      Nastavenie platí aj pre Slack: pre priame a skupinové správy a pre zmienky o tebe. Stíšené
      konverzácie zostávajú ticho a výnimky nižšie platia len pre poštu.
    </p>
  );
}

export function NotificationsSection() {
  const settings = useUserSettings();
  const update = useUpdateSettings();
  const mode = settings.data?.notifications ?? 'off';
  return (
    <>
      <SectionHeader title="Notifikácie">
        Relay ťa vyruší, len keď o to stojíš. Predvolene je ticho.
      </SectionHeader>
      <SettingsGroup title="Notifikácie na ploche" />
      <Segmented<NotificationMode>
        label="Notifikácie"
        variant="cards"
        value={mode}
        options={MODES.map(([value, label, description]) => ({ value, label, description }))}
        onChange={(value) => {
          update.mutate({ notifications: value });
        }}
      />
      <p className="sh-note">
        Platí pre všetky účty okrem výnimiek nižšie. Chceš notifikácie pri zmienke v Jire alebo
        podľa iných podmienok? Nastav si pravidlo v{' '}
        <button type="button" className="link" onClick={openAutomations}>
          Automatizáciách
        </button>
        .
      </p>
      <ChatNotificationsNote />
      <AgentNotificationSettings />
      <NotificationExceptions />
    </>
  );
}
