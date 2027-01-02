import { useUiStore } from '../../state/ui-store';
import { useVisibleAgentClient } from '../agents/use-agent-overview';
import type { KeyStep } from '../keyboard/key-step';
import { isNewWorkShortcut } from './new-work-shortcut';
import { openNewWork, workSourceOf } from './open-new-work';

export const useNewWorkKey = (): KeyStep => {
  const available = useVisibleAgentClient() !== null;
  return (event, claim) => {
    if (!available || !isNewWorkShortcut(event)) {
      return false;
    }
    claim(() => {
      openNewWork({ source: workSourceOf(useUiStore.getState().folder) });
    });
    return true;
  };
};
