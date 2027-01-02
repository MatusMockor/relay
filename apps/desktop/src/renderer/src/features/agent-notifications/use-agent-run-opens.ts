import {
  type AgentRunOpenRequest,
  type AgentSourceKind,
  AgentSourceKindSchema,
} from '@relay/shared';
import { useEffect } from 'react';
import { useAppContext } from '../../data/hooks/services-context';
import { agentsFolder } from '../../state/folders';
import { setUi, useUiStore } from '../../state/ui-store';
import { openAgentWork, selectFolder } from '../mail/navigation';
import { closesOnThreadOpen } from '../mail/use-notification-navigation';

const sourceOf = (run: string | null): AgentSourceKind | null =>
  AgentSourceKindSchema.safeParse(run?.split(':', 1)[0]).data ?? null;

const openRequested = ({ run, work }: AgentRunOpenRequest): void => {
  if (closesOnThreadOpen(useUiStore.getState().overlay)) {
    setUi({ overlay: null });
  }
  if (work === null) {
    selectFolder(agentsFolder(sourceOf(run)));
    setUi({ agentRunKey: run });
    return;
  }
  openAgentWork(work);
  setUi({ agentRunKey: run });
};

export const useAgentRunOpens = (): void => {
  const { platform } = useAppContext();
  const { bridge } = platform;
  useEffect(
    () => bridge?.subscribe('local.agents.openRequested', { onEvent: openRequested }),
    [bridge],
  );
};
