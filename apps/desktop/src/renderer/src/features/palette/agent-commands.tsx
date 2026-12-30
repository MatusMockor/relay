import type { AgentSourceKind } from '@relay/shared';
import { Icon } from '@relay/ui';
import { AGENTS, agentsFolder } from '../../state/folders';
import { SourceLogo } from '../connect/SourceLogo';
import { selectFolder } from '../mail/navigation';
import { SOURCE_LABEL } from '../sources/source-names';
import type { Command } from './command';

export const ALL_AGENTS_LABEL = 'Všetci agenti';

export const agentCommands = (connected: readonly AgentSourceKind[]): Command[] => [
  {
    id: 'go-agents',
    label: ALL_AGENTS_LABEL,
    sub: 'Prehľad',
    keys: [],
    icon: <Icon name="robot" />,
    alias: 'agent prehlad agentov ai',
    group: 'sources',
    run: () => {
      selectFolder(AGENTS);
    },
  },
  ...connected.map(
    (source): Command => ({
      id: `go-agents-${source}`,
      label: SOURCE_LABEL[source],
      sub: 'Agenti',
      keys: [],
      icon: <SourceLogo source={source} size={16} />,
      alias: 'agent agenti ulohy',
      group: 'sources',
      run: () => {
        selectFolder(agentsFolder(source));
      },
    }),
  ),
];
