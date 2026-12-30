import type { DiscordShortcut } from '@relay/shared';
import { DISCORD_HOME } from '../../state/folders';
import { SourceLogo } from '../connect/SourceLogo';
import { openDiscordShortcut } from '../discord-web/discord-pick';
import { selectFolder } from '../mail/navigation';
import { SOURCE_LABEL } from '../sources/source-names';
import type { Command } from './command';

export const discordCommands = (shortcuts: readonly DiscordShortcut[]): Command[] => [
  {
    id: 'go-discord',
    label: SOURCE_LABEL.discord,
    sub: 'Web a skratky',
    keys: [],
    icon: <SourceLogo source="discord" size={16} />,
    alias: 'discord web skratky kontroly',
    group: 'sources',
    run: () => {
      selectFolder(DISCORD_HOME);
    },
  },
  ...shortcuts.map(
    ({ id, label }): Command => ({
      id: `discord-${id}`,
      label,
      sub: SOURCE_LABEL.discord,
      keys: [],
      icon: <SourceLogo source="discord" size={16} />,
      alias: 'discord server kanal skratka',
      group: 'sources',
      typedOnly: true,
      run: () => {
        openDiscordShortcut(id);
      },
    }),
  ),
];
