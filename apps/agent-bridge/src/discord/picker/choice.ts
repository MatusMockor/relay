import {
  folderByName,
  folderByPath,
  matchModel,
  matchProvider,
  modelOf,
  needsFolder,
  sameProjectIn,
  type AgentAction,
  type LaunchAgent,
  type LaunchChoice,
  type LaunchFolder,
  type LaunchMachine,
  type LaunchProject,
  type ModelReference,
} from '@relay/agent-launch';
import type { PickerCatalog } from './catalog';

export type PickerField = 'project' | 'folder' | 'machine' | 'agent' | 'model' | 'action';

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

const replacedField = (field: PickerField, { replaced }: Found<unknown>): PickerField[] =>
  replaced ? [field] : [];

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

const pickAgent = (
  agents: readonly LaunchAgent[] | null,
  wanted: ModelReference | null,
): { item: LaunchAgent | null; replaced: PickerField[] } => {
  const first = agents?.[0] ?? null;
  if (agents === null || wanted === null) {
    return { item: first, replaced: [] };
  }
  const match = matchModel(agents, wanted);
  if (match !== null) {
    return { item: match, replaced: [] };
  }
  const sameProvider = matchProvider(agents, wanted);
  return {
    item: sameProvider ?? first,
    replaced: sameProvider === null ? ['agent', 'model'] : ['model'],
  };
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
  const agent = pickAgent(catalog.agents, previous?.agent ?? (preferred && modelOf(preferred)));
  const action = pick(catalog.actions, wantedAction(previous?.action ?? preferred?.action ?? null));
  return {
    choice: {
      environmentId: catalog.environmentId,
      project: project.item,
      folder: folder.item,
      agent: agent.item,
      action: action.item,
    },
    replaced: [
      ...replacedField('project', project),
      ...replacedField('folder', folder),
      ...agent.replaced,
      ...replacedField('action', action),
    ],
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
