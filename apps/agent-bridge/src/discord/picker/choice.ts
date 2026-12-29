import type {
  AgentAction,
  LaunchAgent,
  LaunchChoice,
  LaunchMachine,
  LaunchProject,
} from '@relay/agent-launch';
import type { PickerCatalog } from './catalog';

export type PickerField = 'project' | 'machine' | 'agent' | 'action';

export interface PickedChoice {
  environmentId: string;
  project: LaunchProject | null;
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

const wantedProject = (
  { environmentId }: PickerCatalog,
  preferred: LaunchChoice | null,
  previous: PickedChoice | null,
): ((project: LaunchProject) => boolean) | null => {
  const previousProject = previous?.project ?? null;
  if (previousProject?.environmentId === environmentId) {
    return ({ projectId }) => projectId === previousProject.projectId;
  }
  if (previousProject !== null) {
    return ({ repositoryKey }) =>
      repositoryKey !== null && repositoryKey === previousProject.repositoryKey;
  }
  if (preferred === null) {
    return null;
  }
  return ({ projectId }) =>
    preferred.environmentId === environmentId && projectId === preferred.projectId;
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
  const project = pick(catalog.projects, wantedProject(catalog, preferred, previous));
  const agent = pick(catalog.agents, wantedAgent(previous?.agent ?? preferred));
  const action = pick(catalog.actions, wantedAction(previous?.action ?? preferred?.action ?? null));
  const replaced: [PickerField, boolean][] = [
    ['project', project.replaced],
    ['agent', agent.replaced],
    ['action', action.replaced],
  ];
  return {
    choice: {
      environmentId: catalog.environmentId,
      project: project.item,
      agent: agent.item,
      action: action.item,
    },
    replaced: replaced.filter(([, isReplaced]) => isReplaced).map(([field]) => field),
  };
};

export const toLaunchChoice = (choice: PickedChoice): LaunchChoice | null => {
  const { environmentId, project, agent, action } = choice;
  if (project === null || agent === null || action === null) {
    return null;
  }
  return {
    environmentId,
    projectId: project.projectId,
    instanceId: agent.instanceId,
    model: agent.model,
    action,
  };
};
