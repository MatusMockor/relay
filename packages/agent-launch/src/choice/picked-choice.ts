import type {
  AgentAction,
  LaunchAgent,
  LaunchChoice,
  LaunchFolder,
  LaunchMachine,
  LaunchProject,
} from '../contract';
import { needsFolder } from './project-folder';

export type PickerField = 'project' | 'folder' | 'machine' | 'agent' | 'model' | 'action';

export interface PickedChoice {
  environmentId: string;
  project: LaunchProject | null;
  folder: LaunchFolder | null;
  isFolderUnconfirmed: boolean;
  agent: LaunchAgent | null;
  action: AgentAction | null;
}

export interface ChoiceProposal {
  choice: PickedChoice;
  replaced: PickerField[];
}

export const startingEnvironment = (
  machines: readonly LaunchMachine[],
  preferred: LaunchChoice | null,
): string | null => {
  const known = machines.find(({ environmentId }) => environmentId === preferred?.environmentId);
  const online = machines.find(({ status }) => status === 'online');
  return (known ?? online ?? machines[0])?.environmentId ?? null;
};

export const isFolderMissing = ({ project, folder, action }: PickedChoice): boolean =>
  project !== null && needsFolder(project, folder?.path ?? null, action);

export const toLaunchChoice = (choice: PickedChoice): LaunchChoice | null => {
  const { environmentId, project, folder, agent, action } = choice;
  const needsPick = choice.isFolderUnconfirmed || isFolderMissing(choice);
  if (project === null || agent === null || action === null || needsPick) {
    return null;
  }
  return {
    environmentId,
    projectId: project.projectId,
    folderPath: folder?.path ?? null,
    instanceId: agent.instanceId,
    model: agent.model,
    action,
  };
};
