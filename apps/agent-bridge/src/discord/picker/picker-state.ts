import type { AgentAction, LaunchAgent, LaunchProject, MachineReport } from '@relay/agent-launch';
import type { PickerCatalog } from './catalog';
import { proposeChoice, type PickedChoice, type PickerField } from './choice';
import { optionValueOf, WHOLE_PROJECT } from './option-value';
import { parsePageValue } from './paging';

export interface PickerState {
  catalog: PickerCatalog;
  choice: PickedChoice;
  pages: Partial<Record<PickerField, number>>;
  replaced: PickerField[];
  pendingEnvironmentId: string | null;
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

const withAgent = (picker: PickerState, agent: LaunchAgent): PickerState => {
  if (agent.instanceId === picker.choice.agent?.instanceId) {
    return withChoice(picker, 'agent', {});
  }
  return withChoice(withChoice(picker, 'model', { agent }), 'agent', {});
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
    return agent === undefined ? picker : withChoice(picker, 'model', { agent });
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

export const withCatalog = (picker: PickerState, catalog: PickerCatalog): PickerState => ({
  ...proposeChoice(catalog, null, picker.choice),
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
