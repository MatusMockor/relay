import { Button } from '@relay/ui';
import { useDiscordShortcuts } from '../../data/hooks/use-discord-shortcuts';
import { openSourceSetup } from '../connect/source-connection';
import { openDiscordShortcut } from '../discord-web/discord-pick';
import { EmptySource } from '../list/EmptyState';

export function DiscordHome() {
  const shortcuts = useDiscordShortcuts();
  return (
    <div className="a-list" role="region" aria-label="Discord">
      <EmptySource title="Discord" text="Skratky na servery a kanály." />
      <div>
        {shortcuts.map((shortcut) => (
          <Button
            key={shortcut.id}
            onClick={() => {
              openDiscordShortcut(shortcut.id);
            }}
          >
            {shortcut.label}
          </Button>
        ))}
        <Button
          onClick={() => {
            openSourceSetup('discord');
          }}
        >
          Pridať skratku
        </Button>
      </div>
    </div>
  );
}
