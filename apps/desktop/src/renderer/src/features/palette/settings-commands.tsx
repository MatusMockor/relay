import type { SettingsSection } from '@relay/shared';
import { Icon } from '@relay/ui';
import { MOD } from '../../lib/platform-keys';
import { setUi } from '../../state/ui-store';
import { SETTINGS_GROUPS, settingsIcon } from '../settings/SettingsNav';
import type { Command } from './command';

const open =
  (section: SettingsSection, adding = false) =>
  () => {
    setUi({ overlay: { kind: 'settings', section, adding } });
  };

export const accountCommands: readonly Command[] = [
  {
    id: 'add-account',
    label: 'Pridať účet',
    keys: [],
    icon: <Icon name="plus" />,
    alias: 'pridat ucet imap gmail pripojit novy',
    run: open('accounts', true),
  },
  {
    id: 'accounts',
    label: 'Spravovať účty',
    keys: [],
    icon: <Icon name="user" />,
    alias: 'ucty nastavenia odpojit hlavny ucet interval',
    run: open('accounts'),
  },
];

const sectionCommands = (synced: boolean): Command[] =>
  SETTINGS_GROUPS.flatMap(([title, entries]) =>
    entries
      .filter(([section]) => section !== 'devices' || synced)
      .map(([section, label, icon]) => ({
        id: `settings-${section}`,
        label: `Nastavenia: ${label}`,
        sub: title,
        keys: [],
        icon: settingsIcon(icon),
        alias: 'settings sekcia',
        typedOnly: true,
        run: open(section),
      })),
  );

export const settingsCommands = (synced: boolean): Command[] => [
  {
    id: 'look',
    label: 'Vzhľad a hustota zoznamu',
    keys: [],
    icon: <Icon name="keyboard" />,
    alias: 'hustota density vzhlad',
    run: open('look'),
  },
  {
    id: 'settings',
    label: 'Nastavenia',
    keys: [`${MOD},`],
    icon: <Icon name="gear" />,
    alias: 'settings server ucet ai',
    run: open('accounts'),
  },
  ...sectionCommands(synced),
];
