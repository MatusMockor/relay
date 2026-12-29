import {
  changeAction,
  changeAgent,
  changeFolder,
  changeModel,
  changeProject,
  matchModel,
  orderedProjects,
  proposeChoice,
  type AgentAction,
  type ChoiceProposal,
  type LaunchAgent,
  type LaunchFolder,
  type LaunchProject,
  type MachineReport,
  type ModelReference,
  type PickedChoice,
  type PickerField,
} from '@relay/agent-launch';
import type { PickerCatalog } from './catalog';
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

const withoutPage = (picker: PickerState, field: ListField): PickerState => {
  const { [field]: _page, ...pages } = picker.pages;
  return { ...picker, pages };
};

const withChange = (
  picker: PickerState,
  field: ListField,
  { choice, replaced }: ChoiceProposal,
): PickerState => ({ ...withoutPage(picker, field), projectNotice: null, choice, replaced });

const withProject = (picker: PickerState, project: LaunchProject): PickerState => {
  const isSame = project.projectId === picker.choice.project?.projectId;
  const paged = isSame ? picker : withoutPage(picker, 'folder');
  return withChange(paged, 'project', changeProject(picker, project));
};

const withFolder = (picker: PickerState, folder: LaunchFolder | null): PickerState =>
  withChange(picker, 'folder', changeFolder(picker, folder));

const withWish = (picker: PickerState, agent: LaunchAgent): PickerState => ({
  ...picker,
  wishes: [agent, ...picker.wishes],
  isDefaultUnsaved: false,
});

const withModel = (picker: PickerState, agent: LaunchAgent): PickerState =>
  withChange(withWish(picker, agent), 'model', changeModel(picker, agent));

const withAgent = (picker: PickerState, agent: LaunchAgent): PickerState => {
  const { catalog, choice, defaultModel } = picker;
  const proposal = changeAgent(picker, catalog.agents ?? [], agent, defaultModel);
  const picked = proposal.choice.agent;
  if (picked === null || picked === choice.agent) {
    return withChange(picker, 'agent', proposal);
  }
  return withChange(withoutPage(withWish(picker, picked), 'model'), 'agent', proposal);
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
      return withFolder(picker, null);
    }
    const folder = picker.choice.project?.folders.find(
      (item) => optionValueOf.folder(item) === value,
    );
    return folder === undefined ? picker : withFolder(picker, folder);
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
    return action === undefined
      ? picker
      : withChange(picker, 'action', changeAction(picker, action));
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

export const withCatalog = (picker: PickerState, catalog: PickerCatalog): PickerState => ({
  ...picker,
  projectNotice: null,
  ...proposeChoice(catalog, {
    preferred: null,
    previous: picker.choice,
    wishes: currentWishes(picker),
  }),
  catalog,
  pages: {},
  pendingEnvironmentId: null,
});

export const withMachines = (
  picker: PickerState,
  { certainty, machines }: MachineReport,
): PickerState => ({ ...picker, catalog: { ...picker.catalog, certainty, machines } });

export const isMachineMissing = ({ catalog, choice }: PickerState): boolean =>
  !catalog.machines.some(({ environmentId }) => environmentId === choice.environmentId);

export const machineByValue = (picker: PickerState, value: string): string | null =>
  picker.catalog.machines.find((machine) => optionValueOf.machine(machine) === value)
    ?.environmentId ?? null;
