import type { SourceKey } from '@relay/shared';
import { Icon } from '@relay/ui';
import { NEXT, SOURCES, UNIFIED } from '../../state/folders';
import { SourceLogo } from '../connect/SourceLogo';
import { openSourceSetup } from '../connect/source-connection';
import { selectFolder } from '../mail/navigation';
import { UNIFIED_G } from '../shell/split-keys';
import { SOURCE_LABEL } from '../sources/source-names';
import { NEXT_LABEL, UNIFIED_LABEL } from '../sources/use-source-title';
import type { Command } from './command';

export const MANAGE_SOURCES_LABEL = 'Spravovať zdroje';

export const nextCommand: Command = {
  id: 'go-next',
  label: NEXT_LABEL,
  keys: [],
  icon: <Icon name="layers" />,
  alias: 'domov start uvod prehlad',
  group: 'sources',
  run: () => {
    selectFolder(NEXT);
  },
};

export const unifiedCommand = (withMail: boolean): Command => ({
  id: 'go-unified',
  label: UNIFIED_LABEL,
  sub: withMail ? 'Pošta aj Slack' : 'Slack',
  keys: ['G', UNIFIED_G],
  icon: <Icon name="layers" />,
  alias: 'slack maily spolu zlucene unified',
  group: 'sources',
  run: () => {
    selectFolder(UNIFIED);
  },
});

export const manageSourcesCommand: Command = {
  id: 'go-sources',
  label: MANAGE_SOURCES_LABEL,
  keys: [],
  icon: <Icon name="gear" />,
  alias: 'zdroje pripojit skryt zobrazit',
  group: 'sources',
  run: () => {
    selectFolder(SOURCES);
  },
};

const connectLabel = (key: SourceKey): string =>
  key === 'mail' ? 'Pripojiť poštový účet' : `Pripojiť ${SOURCE_LABEL[key]}`;

export const connectCommands = (keys: readonly SourceKey[]): Command[] =>
  keys.map((key) => ({
    id: `connect-${key}`,
    label: connectLabel(key),
    keys: [],
    icon: <SourceLogo source={key} size={16} />,
    alias: `${SOURCE_LABEL[key]} zdroj prihlasit nastavit`,
    group: 'sources',
    run: () => {
      openSourceSetup(key);
    },
  }));
