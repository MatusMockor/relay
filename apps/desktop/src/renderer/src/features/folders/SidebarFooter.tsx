import { Icon, Kbd, Status } from '@relay/ui';
import { useSessionStore } from '../../session/session-store';
import { SOURCES } from '../../state/folders';
import { setUi } from '../../state/ui-store';
import { selectFolder } from '../mail/navigation';
import { SidebarUpdateControl } from '../updates/SidebarUpdateControl';
import { VersionButton } from '../updates/VersionButton';
import { SidebarRow } from './SidebarRow';
import { useFolderOn } from './use-folder-on';

function ModeStatus() {
  const services = useSessionStore((state) => state.services);
  const realtime = useSessionStore((state) => state.realtime);
  const open = () => {
    setUi({
      overlay: {
        kind: 'settings',
        section: services?.mode === 'synced' ? 'server' : 'ai',
        adding: false,
      },
    });
  };
  if (services?.mode === 'synced') {
    const host = services.serverUrl === null ? 'server' : new URL(services.serverUrl).host;
    return (
      <button type="button" onClick={open} title="Nastavenia servera">
        <Status
          tone={realtime === 'online' ? 'ok' : realtime === 'connecting' ? 'busy' : 'off'}
          label={`${host} ${realtime === 'online' ? 'online' : 'offline'}`}
        />
      </button>
    );
  }
  return (
    <button type="button" onClick={open} title="Nastavenia">
      <Status
        tone={services?.mode === 'local' ? 'ok' : 'off'}
        label={services?.mode === 'local' ? 'Lokálny režim' : 'Ukážkový režim'}
      />
    </button>
  );
}

export function SidebarFooter() {
  return (
    <>
      <div className="fold-manage">
        <SidebarRow
          icon={<Icon name="gear" size={16} />}
          label="Spravovať zdroje"
          on={useFolderOn(SOURCES)}
          onOpen={() => {
            selectFolder(SOURCES);
          }}
        />
        <SidebarRow
          icon={<Icon name="keyboard" size={16} />}
          label="Klávesové skratky"
          title="Klávesové skratky (?)"
          tail={<Kbd keys={['?']} />}
          onOpen={() => {
            setUi({ overlay: { kind: 'shortcuts' } });
          }}
        />
      </div>
      <div className="fold-foot">
        <div className="fold-foot-meta">
          <ModeStatus />
          <VersionButton />
        </div>
        <SidebarUpdateControl />
      </div>
    </>
  );
}
