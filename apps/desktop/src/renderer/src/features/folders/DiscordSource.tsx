import { Icon } from '@relay/ui';
import { useDiscordShortcuts } from '../../data/hooks/use-discord-shortcuts';
import { DISCORD_HOME } from '../../state/folders';
import { useUiStore } from '../../state/ui-store';
import { openSourceSetup } from '../connect/source-connection';
import { SourceLogo } from '../connect/SourceLogo';
import { openDiscordShortcut } from '../discord-web/discord-pick';
import { selectFolder } from '../mail/navigation';
import { SOURCE_LABEL } from '../sources/source-names';
import { isDiscordOpen } from './open-source';
import { SidebarRow } from './SidebarRow';
import { SourceNote } from './SourceNote';
import { useFolderOn } from './use-folder-on';
import type { SourceMenu } from './use-source-menu';

function DiscordShortcuts() {
  const shortcuts = useDiscordShortcuts();
  const current = useUiStore(({ folder }) =>
    folder.kind === 'discord' ? folder.shortcutId : null,
  );
  return (
    <>
      {shortcuts.map((shortcut) => (
        <SidebarRow
          key={shortcut.id}
          sub
          icon={<Icon name={shortcut.channelId === null ? 'people' : 'hash'} size={14} />}
          label={shortcut.label}
          title={`Discord, ${shortcut.label}`}
          on={shortcut.id === current}
          onOpen={() => {
            openDiscordShortcut(shortcut.id);
          }}
        />
      ))}
      <SidebarRow
        sub
        icon={<Icon name="plus" size={14} />}
        label="Pridať skratku"
        onOpen={() => {
          openSourceSetup('discord');
        }}
      />
    </>
  );
}

export function DiscordSource({ menu }: { readonly menu: SourceMenu }) {
  const open = useUiStore((state) => isDiscordOpen(state.folder));
  return (
    <>
      <SidebarRow
        icon={<SourceLogo source="discord" />}
        label={SOURCE_LABEL.discord}
        title="Discord - oficiálny web, skratky a kontroly"
        on={useFolderOn(DISCORD_HOME)}
        within={open}
        expanded={open}
        tail={<SourceNote text="Web" open={open} />}
        onOpen={() => {
          selectFolder(DISCORD_HOME);
        }}
        onMenu={menu('discord')}
      />
      {open ? <DiscordShortcuts /> : null}
    </>
  );
}
