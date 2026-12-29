import {
  matchModel,
  proposeModelOf,
  type AgentAction,
  type LaunchAgent,
  type LaunchChoice,
  type LaunchProject,
  type MachineReport,
  type ModelReference,
} from '@relay/agent-launch';
import { orderedProjects, type PickerCatalog } from './catalog';
import { proposeChoice, toLaunchChoice, type PickedChoice, type PickerField } from './choice';
import { optionValueOf, WHOLE_PROJECT } from './option-value';
import { parsePageValue } from './paging';

export type ProjectNotice = 'added' | 'existing';

export interface PickerState {
  catalog: PickerCatalog;
  choice: PickedChoice;
  pages: Partial<Record<PickerField, number>>;
  replaced: PickerField[];
  pendingEnvironmentId: string | null;
  wishes: ModelReference[];
  defaultModel: ModelReference | null;
  isDefaultUnsaved: boolean;
  projectNotice: ProjectNotice | null;
}

export type ListField = Exclude<PickerField, 'machine'>;

const withChoice = (
  picker: PickerState,
  field: ListField,
  change: Partial<PickedChoice>,
): PickerState => {
  const { [field]: _page, ...pages } = picker.pages;
  return {
    ...picker,
    projectNotice: null,
    pages,
    choice: { ...picker.choice, ...change },
    replaced: picker.replaced.filter((name) => name !== field),
  };
};

const withProject = (picker: PickerState, project: LaunchProject): PickerState => {
  if (project.projectId === picker.choice.project?.projectId) {
    return withChoice(picker, 'project', { project });
  }
  return withChoice(withChoice(picker, 'folder', { folder: null }), 'project', { project });
};

const withModel = (picker: PickerState, agent: LaunchAgent): PickerState => ({
  ...withChoice(picker, 'model', { agent }),
  wishes: [agent, ...picker.wishes],
  isDefaultUnsaved: false,
});

const withAgent = (picker: PickerState, agent: LaunchAgent): PickerState => {
  if (agent.instanceId === picker.choice.agent?.instanceId) {
    return withChoice(picker, 'agent', {});
  }
  const proposed = proposeModelOf(picker.catalog.agents ?? [], agent, picker.defaultModel);
  return withChoice(withModel(picker, proposed ?? agent), 'agent', {});
};

export const withAddedProject = (
  picker: PickerState,
  project: LaunchProject,
  projectNotice: ProjectNotice,
  projects: readonly LaunchProject[] | null = picker.catalog.projects,
): PickerState => {
  const catalog = { ...picker.catalog, projects: projects && orderedProjects(projects) };
  return { ...withProject({ ...picker, catalog }, project), projectNotice };
};

const pickers: Record<ListField, (picker: PickerState, value: string) => PickerState> = {
  project: (picker, value) => {
    const project = picker.catalog.projects?.find(
      (item: LaunchProject) => optionValueOf.project(item) === value,
    );
    return project === undefined ? picker : withProject(picker, project);
  },
  folder: (picker, value) => {
    if (value === WHOLE_PROJECT) {
      return withChoice(picker, 'folder', { folder: null });
    }
    const folder = picker.choice.project?.folders.find(
      (item) => optionValueOf.folder(item) === value,
    );
    return folder === undefined ? picker : withChoice(picker, 'folder', { folder });
  },
  agent: (picker, value) => {
    const agent = picker.catalog.agents?.find(
      (item: LaunchAgent) => optionValueOf.agent(item) === value,
    );
    return agent === undefined ? picker : withAgent(picker, agent);
  },
  model: (picker, value) => {
    const agent = picker.catalog.agents?.find(
      (item: LaunchAgent) => optionValueOf.model(item) === value,
    );
    return agent === undefined ? picker : withModel(picker, agent);
  },
  action: (picker, value) => {
    const action = picker.catalog.actions?.find(
      (item: AgentAction) => optionValueOf.action(item) === value,
    );
    return action === undefined ? picker : withChoice(picker, 'action', { action });
  },
};

export const turnPage = (
  picker: PickerState,
  field: PickerField,
  value: string,
): PickerState | null => {
  const page = parsePageValue(value);
  if (page === null) {
    return null;
  }
  return { ...picker, pages: { ...picker.pages, [field]: page } };
};

export const selectOption = (picker: PickerState, field: ListField, value: string): PickerState =>
  pickers[field](picker, value);

export const currentWishes = ({ choice, wishes }: PickerState): ModelReference[] => [
  ...wishes,
  ...(choice.agent === null ? [] : [choice.agent]),
];

export const defaultAgent = ({ catalog, defaultModel }: PickerState): LaunchAgent | null =>
  defaultModel && matchModel(catalog.agents ?? [], defaultModel);

export const canSetDefault = (picker: PickerState): boolean => {
  const { agent } = picker.choice;
  return agent !== null && agent !== defaultAgent(picker);
};

export const isFolderUnconfirmed = ({ choice, replaced }: PickerState): boolean =>
  choice.project !== null && replaced.includes('folder');

export const launchChoiceOf = (picker: PickerState): LaunchChoice | null =>
  isFolderUnconfirmed(picker) ? null : toLaunchChoice(picker.choice);

export const withCatalog = (picker: PickerState, catalog: PickerCatalog): PickerState => {
  const { choice, replaced } = proposeChoice(catalog, {
    preferred: null,
    previous: picker.choice,
    wishes: currentWishes(picker),
  });
  return {
    ...picker,
    projectNotice: null,
    choice,
    replaced: isFolderUnconfirmed(picker)
      ? [...new Set([...replaced, 'folder' as const])]
      : replaced,
    catalog,
    pages: {},
    pendingEnvironmentId: null,
  };
};

export const withMachines = (
  picker: PickerState,
  { certainty, machines }: MachineReport,
): PickerState => ({ ...picker, catalog: { ...picker.catalog, certainty, machines } });

export const isMachineMissing = ({ catalog, choice }: PickerState): boolean =>
  !catalog.machines.some(({ environmentId }) => environmentId === choice.environmentId);

export const machineByValue = (picker: PickerState, value: string): string | null =>
  picker.catalog.machines.find((machine) => optionValueOf.machine(machine) === value)
    ?.environmentId ?? null;
