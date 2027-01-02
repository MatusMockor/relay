import type { AgentNotifications, AgentSourceKind } from '@relay/shared';
import { Switch } from '@relay/ui';
import { useAppContext } from '../../../data/hooks/services-context';
import { SOURCE_NAME } from '../../agents/source-meta';
import { useVisibleAgentSources } from '../../agents/use-visible-overview';
import { SettingRow } from '../SettingRow';
import { SettingsGroup } from '../SettingsGroup';
import { useAgentNotifications } from './use-agent-notifications';

const KINDS: readonly (readonly [keyof Omit<AgentNotifications, 'muted'>, string, string])[] = [
  ['waiting', 'Čaká na mňa', 'Keď agent začne čakať na tvoju odpoveď, kontrolu alebo povolenie.'],
  ['failed', 'Zlyhanie', 'Keď sa práca agenta skončí chybou.'],
  ['done', 'Dokončenie', 'Keď agent skončí prácu.'],
];

const withMuted = (
  muted: readonly AgentSourceKind[],
  source: AgentSourceKind,
  isMuted: boolean,
): AgentSourceKind[] => (isMuted ? [...muted, source] : muted.filter((kind) => kind !== source));

function AgentSwitches({ sources }: { readonly sources: readonly AgentSourceKind[] }) {
  const [settings, save] = useAgentNotifications();
  return (
    <>
      <SettingsGroup title="Agenti" />
      <p className="sh-note">
        Platí nezávisle od nastavenia pošty. Upozornenie ukáže zdroj, čo sa stalo, kód úlohy a
        miesto (firmu, profil, projekt alebo počítač), nikdy nie názov ani text. Viac vecí naraz
        príde ako jedno upozornenie.
      </p>
      {KINDS.map(([kind, title, description]) => (
        <SettingRow key={kind} title={title} description={description}>
          <Switch
            label={`Upozorniť: ${title}`}
            checked={settings[kind]}
            onChange={(isOn) => {
              save(() => ({ [kind]: isOn }));
            }}
          />
        </SettingRow>
      ))}
      {sources.map((source) => (
        <SettingRow key={source} title={SOURCE_NAME[source]}>
          <Switch
            label={`Upozornenia zo zdroja ${SOURCE_NAME[source]}`}
            checked={!settings.muted.includes(source)}
            onChange={(isOn) => {
              save(({ muted }) => ({ muted: withMuted(muted, source, !isOn) }));
            }}
          />
        </SettingRow>
      ))}
    </>
  );
}

export function AgentNotificationSettings() {
  const { platform } = useAppContext();
  const sources = useVisibleAgentSources();
  if (platform.bridge === null || sources === null || sources.length === 0) {
    return null;
  }
  return <AgentSwitches sources={sources} />;
}
