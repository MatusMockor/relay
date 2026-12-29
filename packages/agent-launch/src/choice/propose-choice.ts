import type {
  AgentAction,
  LaunchAgent,
  LaunchChoice,
  LaunchFolder,
  LaunchProject,
  ModelReference,
} from '../contract';
import { proposeModel } from './model-choice';
import type { ChoiceProposal, PickedChoice, PickerField } from './picked-choice';
import { folderByName, folderByPath } from './project-folder';
import { sameProjectIn } from './project-match';

export interface OfferedChoices {
  environmentId: string;
  projects: readonly LaunchProject[] | null;
  agents: readonly LaunchAgent[] | null;
  actions: readonly AgentAction[] | null;
}

export interface ProposalSource {
  preferred: LaunchChoice | null;
  previous: PickedChoice | null;
  wishes: readonly ModelReference[];
}

interface Found<Item> {
  item: Item | null;
  replaced: boolean;
}

const NOTHING_WANTED = { item: null, replaced: false };

const pickProject = (
  { environmentId, projects }: OfferedChoices,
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
  previous: PickedChoice | null,
): Found<LaunchFolder> => {
  const known = previous?.folder ?? null;
  const wantedPath = known?.path ?? preferred?.folderPath ?? null;
  if (project === null || wantedPath === null) {
    return NOTHING_WANTED;
  }
  const isMoved = previous?.environmentId !== project.environmentId;
  const sameName = known !== null && isMoved ? folderByName(project, known.name) : null;
  const item = folderByPath(project, wantedPath) ?? sameName;
  return { item, replaced: item === null };
};

const pickAction = (
  actions: readonly AgentAction[] | null,
  wanted: AgentAction | null,
): Found<AgentAction> => {
  const first = actions?.[0] ?? null;
  if (actions === null || wanted === null) {
    return { item: first, replaced: false };
  }
  const isOffered = actions.includes(wanted);
  return { item: isOffered ? wanted : first, replaced: !isOffered };
};

const replacedField = (field: PickerField, replaced: boolean): PickerField[] =>
  replaced ? [field] : [];

export const proposeChoice = (
  offered: OfferedChoices,
  { preferred, previous, wishes }: ProposalSource,
): ChoiceProposal => {
  const { actions, agents, environmentId } = offered;
  const pickedProject = previous?.project ?? null;
  const project = pickProject(offered, preferred, pickedProject);
  const folder = pickFolder(project.item, pickedProject === null ? preferred : null, previous);
  const model = proposeModel(agents ?? [], agents === null ? [] : wishes);
  const action = pickAction(actions, previous?.action ?? preferred?.action ?? null);
  const isMachineReplaced =
    previous === null && preferred !== null && preferred.environmentId !== environmentId;
  return {
    choice: {
      environmentId,
      project: project.item,
      folder: folder.item,
      agent: model.agent,
      action: action.item,
    },
    replaced: [
      ...replacedField('machine', isMachineReplaced),
      ...replacedField('project', project.replaced),
      ...replacedField('folder', folder.replaced),
      ...model.replaced,
      ...replacedField('action', action.replaced),
    ],
  };
};
