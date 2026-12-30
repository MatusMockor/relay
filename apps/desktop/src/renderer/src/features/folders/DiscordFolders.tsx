import { Icon } from '@relay/ui';
import { useDiscordShortcuts } from '../../data/hooks/use-discord-shortcuts';
import { useSourceVisible } from '../../data/hooks/use-source-visibility';
import { discordFolder } from '../../state/folders';
import { setUi } from '../../state/ui-store';
import { openDiscordShortcut } from '../discord-web/discord-pick';
import { SidebarSection } from './SidebarSection';
import { SourceFolder } from './SourceFolder';

export function DiscordFolders() {
  const discord = useSourceVisible('discord');
  const shortcuts = useDiscordShortcuts();
  if (!discord) {
    return null;
  }
  return (
    <SidebarSection Heading="h5" title="Discord" collapseKey="sec:discord">
      {shortcuts.map((shortcut) => (
        <SourceFolder
          key={shortcut.id}
          folder={discordFolder(shortcut.id)}
          icon="people"
          label={shortcut.label}
          title={`Discord, ${shortcut.label}`}
          onOpen={() => {
            openDiscordShortcut(shortcut.id);
          }}
        />
      ))}
      {shortcuts.length === 0 ? (
        <button
          type="button"
          className="f src-add"
          onClick={() => {
            setUi({ overlay: { kind: 'settings', section: 'discord', adding: false } });
          }}
        >
          <Icon name="plus" size={14} />
          <span className="fl">Pridať skratku</span>
        </button>
      ) : null}
    </SidebarSection>
  );
}
