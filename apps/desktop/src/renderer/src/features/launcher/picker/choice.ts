import type {
  LaunchAction,
  LaunchAgentOption,
  LauncherCatalog,
  LauncherChoice,
  LaunchMachineOption,
  LaunchProjectOption,
} from '@relay/shared';

export type PickerField = 'project' | 'machine' | 'agent' | 'action';

export interface PickedChoice {
  readonly environmentId: string;
  readonly project: LaunchProjectOption | null;
  readonly agent: LaunchAgentOption | null;
  readonly action: LaunchAction | null;
}

export interface ChoiceProposal {
  readonly choice: PickedChoice;
  readonly replaced: readonly PickerField[];
}

type Matcher<Item> = ((item: Item) => boolean) | null;

interface Found<Item> {
  readonly item: Item | null;
  readonly replaced: boolean;
}

export const startingEnvironment = (
  machines: readonly LaunchMachineOption[],
  preferred: LauncherChoice | null,
): string | null => {
  const known = machines.find(({ environmentId }) => environmentId === preferred?.environmentId);
  const online = machines.find(({ status }) => status === 'online');
  return (known ?? online ?? machines[0])?.environmentId ?? null;
};

export const isMachineLost = (
  machines: readonly LaunchMachineOption[],
  wanted: string | null,
): boolean =>
  wanted !== null &&
  machines.length > 0 &&
  !machines.some(({ environmentId }) => environmentId === wanted);

const pick = <Item>(items: readonly Item[] | null, wanted: Matcher<Item>): Found<Item> => {
  const first = items?.[0] ?? null;
  if (items === null || wanted === null) {
    return { item: first, replaced: false };
  }
  const match = items.find(wanted);
  return { item: match ?? first, replaced: match === undefined };
};

const wantedProject = (
  { environmentId }: LauncherCatalog,
  preferred: LauncherChoice | null,
  previous: PickedChoice | null,
): Matcher<LaunchProjectOption> => {
  const project = previous?.project ?? null;
  if (project?.environmentId === environmentId) {
    return ({ projectId }) => projectId === project.projectId;
  }
  if (project !== null) {
    return ({ repositoryKey }) => repositoryKey !== null && repositoryKey === project.repositoryKey;
  }
  if (preferred === null) {
    return null;
  }
  return ({ projectId }) =>
    preferred.environmentId === environmentId && projectId === preferred.projectId;
};

const wantedAgent = (
  wanted: Pick<LaunchAgentOption, 'instanceId' | 'model'> | null,
): Matcher<LaunchAgentOption> => {
  if (wanted === null) {
    return null;
  }
  return ({ instanceId, model }) => instanceId === wanted.instanceId && model === wanted.model;
};

const wantedAction = (wanted: LaunchAction | null): Matcher<LaunchAction> => {
  if (wanted === null) {
    return null;
  }
  return (action) => action === wanted;
};

export const proposeChoice = (
  catalog: LauncherCatalog,
  preferred: LauncherChoice | null,
  previous: PickedChoice | null,
): ChoiceProposal => {
  const project = pick(catalog.projects, wantedProject(catalog, preferred, previous));
  const agent = pick(catalog.agents, wantedAgent(previous?.agent ?? preferred));
  const action = pick(catalog.actions, wantedAction(previous?.action ?? preferred?.action ?? null));
  const machineReplaced =
    previous === null && preferred !== null && preferred.environmentId !== catalog.environmentId;
  const replaced: readonly (readonly [PickerField, boolean])[] = [
    ['machine', machineReplaced],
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

export const carriedChoice = (
  current: PickedChoice | null,
  previous: PickedChoice | null,
): PickedChoice | null =>
  current === null
    ? previous
    : {
        environmentId: current.environmentId,
        project: current.project ?? previous?.project ?? null,
        agent: current.agent ?? previous?.agent ?? null,
        action: current.action ?? previous?.action ?? null,
      };

export const withField = (
  { choice, replaced }: ChoiceProposal,
  field: Exclude<PickerField, 'machine'>,
  change: Partial<PickedChoice>,
): ChoiceProposal => ({
  choice: { ...choice, ...change },
  replaced: replaced.filter((name) => name !== field),
});

export const toLauncherChoice = (choice: PickedChoice): LauncherChoice | null => {
  const { environmentId, project, agent, action } = choice;
  if (project === null || agent === null || action === null) {
    return null;
  }
  return {
    environmentId,
    projectId: project.projectId,
    folderPath: null,
    instanceId: agent.instanceId,
    model: agent.model,
    action,
  };
};
