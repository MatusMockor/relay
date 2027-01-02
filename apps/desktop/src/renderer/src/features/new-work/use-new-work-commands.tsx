import { Icon } from '@relay/ui';
import { useUiStore } from '../../state/ui-store';
import { useVisibleAgentClient } from '../agents/use-agent-overview';
import type { Command } from '../palette/command';
import { NEW_WORK_KEYS } from './new-work-shortcut';
import { NEW_WORK_TITLE, openNewWork, workSourceOf } from './open-new-work';

export const useNewWorkCommands = (): Command[] => {
  const available = useVisibleAgentClient() !== null;
  const source = useUiStore((state) => workSourceOf(state.folder));
  if (!available) {
    return [];
  }
  return [
    {
      id: 'new-work',
      label: NEW_WORK_TITLE,
      sub: 'Hermes, Paperclip alebo T3 Code',
      keys: NEW_WORK_KEYS,
      icon: <Icon name="robot" />,
      alias: 'nova praca zadat ulohu rozhovor agent hermes paperclip t3 vlakno new work task',
      run: () => {
        openNewWork({ source });
      },
    },
  ];
};
