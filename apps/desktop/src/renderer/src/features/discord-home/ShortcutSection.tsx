import type { DiscordShortcut } from '@relay/shared';
import { Icon, IconButton } from '@relay/ui';
import { openDiscordShortcut } from '../discord-web/discord-pick';

export interface ShortcutSectionProps {
  readonly shortcuts: readonly DiscordShortcut[];
  readonly onAdd: () => void;
  readonly onEdit: (shortcut: DiscordShortcut) => void;
}

export function ShortcutSection({ shortcuts, onAdd, onEdit }: ShortcutSectionProps) {
  return (
    <section aria-labelledby="dh-shortcuts">
      <h2 id="dh-shortcuts">Skratky</h2>
      <ul className="dh-list">
        {shortcuts.map((shortcut) => (
          <li key={shortcut.id} className="dh-item">
            <button
              type="button"
              className="dh-row"
              onClick={() => {
                openDiscordShortcut(shortcut.id);
              }}
            >
              <Icon name={shortcut.channelId === null ? 'people' : 'hash'} />
              <span className="dh-name">{shortcut.label}</span>
              <Icon name="forward" />
            </button>
            <IconButton
              label={`Upraviť skratku ${shortcut.label}`}
              onClick={() => {
                onEdit(shortcut);
              }}
            >
              <Icon name="pen" />
            </IconButton>
          </li>
        ))}
        <li>
          <button type="button" className="dh-row dh-add" onClick={onAdd}>
            <Icon name="plus" />
            <span className="dh-name">Pridať skratku</span>
          </button>
        </li>
      </ul>
    </section>
  );
}
