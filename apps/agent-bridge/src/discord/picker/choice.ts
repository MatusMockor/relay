import {
  folderByName,
  folderByPath,
  needsFolder,
  sameProjectIn,
  type AgentAction,
  type LaunchAgent,
  type LaunchChoice,
  type LaunchFolder,
  type LaunchMachine,
  type LaunchProject,
} from '@relay/agent-launch';
import type { PickerCatalog } from './catalog';

export type PickerField = 'project' | 'folder' | 'machine' | 'agent' | 'action';

export interface PickedChoice {
  environmentId: string;
  project: LaunchProject | null;
  folder: LaunchFolder | null;
  agent: LaunchAgent | null;
  action: AgentAction | null;
}

export interface ChoiceProposal {
  choice: PickedChoice;
  replaced: PickerField[];
}

interface Found<Item> {
  item: Item | null;
  replaced: boolean;
}

const NOTHING_WANTED = { item: null, replaced: false };

export const startingEnvironment = (
  machines: readonly LaunchMachine[],
  preferred: LaunchChoice | null,
): string | null => {
  const known = machines.find(({ environmentId }) => environmentId === preferred?.environmentId);
  const online = machines.find(({ status }) => status === 'online');
  return (known ?? online ?? machines[0])?.environmentId ?? null;
};

const pick = <Item>(
  items: readonly Item[] | null,
  wanted: ((item: Item) => boolean) | null,
): Found<Item> => {
  const first = items?.[0] ?? null;
  if (items === null || wanted === null) {
    return { item: first, replaced: false };
  }
  const match = items.find(wanted);
  return { item: match ?? first, replaced: match === undefined };
};

const pickProject = (
  { environmentId, projects }: PickerCatalog,
  preferred: LaunchChoice | null,
  previous: LaunchProject | null,
): Found<LaunchProject> => {
  const wantedId = previous?.projectId ?? preferred?.projectId;
  if (projects === null || wantedId === undefined) {
    return NOTHING_WANTED;
  }
  const isSameMachine = (previous ?? preferred)?.environmentId === environmentId;
  const byId = isSameMachine ? projects.find(({ projectId }) => projectId === wantedId) : undefined;
  const item = byId ?? (previous && !isSameMachine ? sameProjectIn(projects, previous) : null);
  return { item, replaced: item === null };
};

const pickFolder = (
  project: LaunchProject | null,
  preferred: LaunchChoice | null,
  previous: LaunchFolder | null,
): Found<LaunchFolder> => {
  const wantedPath = previous?.path ?? preferred?.folderPath ?? null;
  if (project === null || wantedPath === null) {
    return NOTHING_WANTED;
  }
  const item =
    folderByPath(project, wantedPath) ?? (previous && folderByName(project, previous.name));
  return { item, replaced: item === null };
};

const wantedAgent = (
  wanted: { instanceId: string; model: string } | null,
): ((agent: LaunchAgent) => boolean) | null => {
  if (wanted === null) {
    return null;
  }
  return ({ instanceId, model }) => instanceId === wanted.instanceId && model === wanted.model;
};

const wantedAction = (wanted: AgentAction | null): ((action: AgentAction) => boolean) | null => {
  if (wanted === null) {
    return null;
  }
  return (action) => action === wanted;
};

export const proposeChoice = (
  catalog: PickerCatalog,
  preferred: LaunchChoice | null,
  previous: PickedChoice | null,
): ChoiceProposal => {
  const project = pickProject(catalog, preferred, previous?.project ?? null);
  const folder = pickFolder(project.item, preferred, previous?.folder ?? null);
  const agent = pick(catalog.agents, wantedAgent(previous?.agent ?? preferred));
  const action = pick(catalog.actions, wantedAction(previous?.action ?? preferred?.action ?? null));
  const replaced: [PickerField, boolean][] = [
    ['project', project.replaced],
    ['folder', folder.replaced],
    ['agent', agent.replaced],
    ['action', action.replaced],
  ];
  return {
    choice: {
      environmentId: catalog.environmentId,
      project: project.item,
      folder: folder.item,
      agent: agent.item,
      action: action.item,
    },
    replaced: replaced.filter(([, isReplaced]) => isReplaced).map(([field]) => field),
  };
};

export const isFolderMissing = ({ project, folder, action }: PickedChoice): boolean =>
  project !== null && needsFolder(project, folder?.path ?? null, action);

export const toLaunchChoice = (choice: PickedChoice): LaunchChoice | null => {
  const { environmentId, project, folder, agent, action } = choice;
  if (project === null || agent === null || action === null || isFolderMissing(choice)) {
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
