import type { SplitEntry } from '@relay/shared';
import { FolderIcon, Icon } from '@relay/ui';
import { NAV_VIEWS, VIEW_META } from '../../state/folders';
import { selectFolder } from '../mail/navigation';
import { splitGKey } from '../shell/split-keys';
import type { Command } from './command';

const gKeys = (key: string | null): string[] => (key === null ? [] : ['G', key]);

export const mailViewCommands = (splits: readonly SplitEntry[], unified: boolean): Command[] => [
  {
    id: 'go-main',
    label: 'Prejsť na Dôležité',
    keys: ['G', 'I'],
    icon: <Icon name="inbox" />,
    alias: 'inbox dorucena posta split',
    run: () => {
      selectFolder({ kind: 'inbox', splitId: null });
    },
  },
  ...splits.map((split) => ({
    id: `split-${split.id}`,
    label: `Prejsť na ${split.name}`,
    keys: gKeys(splitGKey(split, unified)),
    icon: <Icon name="inbox" />,
    alias: 'split inbox',
    run: () => {
      selectFolder({ kind: 'inbox', splitId: split.id });
    },
  })),
  ...NAV_VIEWS.filter((view) => view !== 'inbox').map((view) => ({
    id: `view-${view}`,
    label: VIEW_META[view].label,
    keys: ['G', VIEW_META[view].g],
    icon: <FolderIcon name={VIEW_META[view].icon} />,
    alias: `priecinok ${view}`,
    run: () => {
      selectFolder({ kind: 'view', view });
    },
  })),
];
