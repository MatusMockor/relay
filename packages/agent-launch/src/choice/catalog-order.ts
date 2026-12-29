import type { AgentAction, LaunchAgent, LaunchMachine, LaunchProject } from '../contract';

const ACTION_ORDER: readonly AgentAction[] = ['check', 'propose', 'fix'];

const unique = <Item>(items: readonly Item[], keyOf: (item: Item) => string): Item[] => [
  ...new Map(items.map((item) => [keyOf(item), item])).values(),
];

const updatedAt = ({ updatedAt: value }: LaunchProject): number => {
  const time = Date.parse(value ?? '');
  return Number.isNaN(time) ? 0 : time;
};

const scratchLast = (left: LaunchProject, right: LaunchProject): number =>
  Number(left.isScratch) - Number(right.isScratch);

const newestFirst = (left: LaunchProject, right: LaunchProject): number =>
  scratchLast(left, right) || updatedAt(right) - updatedAt(left);

export const modelKeyOf = ({
  instanceId,
  model,
}: Pick<LaunchAgent, 'instanceId' | 'model'>): string => JSON.stringify([instanceId, model]);

export const distinctMachines = (machines: readonly LaunchMachine[]): LaunchMachine[] =>
  unique(machines, ({ environmentId }) => environmentId);

export const orderedProjects = (projects: readonly LaunchProject[]): LaunchProject[] =>
  unique(projects, ({ projectId }) => projectId).sort(newestFirst);

export const distinctModels = (agents: readonly LaunchAgent[]): LaunchAgent[] =>
  unique(agents, modelKeyOf);

export const orderedActions = (actions: readonly AgentAction[]): AgentAction[] =>
  ACTION_ORDER.filter((action) => actions.includes(action));

export const providersIn = (agents: readonly LaunchAgent[]): LaunchAgent[] =>
  agents.filter(
    ({ instanceId }, index) =>
      agents.findIndex((agent) => agent.instanceId === instanceId) === index,
  );

export const modelsOf = (
  agents: readonly LaunchAgent[],
  { instanceId }: Pick<LaunchAgent, 'instanceId'>,
): LaunchAgent[] => agents.filter((agent) => agent.instanceId === instanceId);
