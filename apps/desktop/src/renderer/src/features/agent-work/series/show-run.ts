import { type AgentRun, type AgentWorkRef, agentWorkKeyOf } from '@relay/shared';
import { agentsFolder, type Folder } from '../../../state/folders';
import { setUi, useUiStore } from '../../../state/ui-store';
import { runKeyOf } from '../../agents/run-key';
import { openAgentWork, selectFolder } from '../../mail/navigation';

let arrivedAt: string | null = null;

export const hasArrived = (work: AgentWorkRef): boolean => arrivedAt === agentWorkKeyOf(work);

export const listOrigin = (): Folder => {
  const { folder, workOrigin } = useUiStore.getState();
  if (folder.kind === 'next' || folder.kind === 'agents') {
    return folder;
  }
  return workOrigin ?? agentsFolder(null);
};

export const showRun = (run: AgentRun, origin: Folder): void => {
  const { work } = run;
  arrivedAt = work === null ? null : agentWorkKeyOf(work);
  if (work === null) {
    selectFolder(agentsFolder(run.source));
    setUi({ agentRunKey: runKeyOf(run) });
    return;
  }
  openAgentWork(work);
  setUi({ agentRunKey: runKeyOf(run), workOrigin: origin });
};

export const forgetArrival = (): void => {
  arrivedAt = null;
};
