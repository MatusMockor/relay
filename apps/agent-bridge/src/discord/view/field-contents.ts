import type { LaunchAgent } from '@relay/agent-launch';
import type { PickerField } from '../picker/choice';
import { optionValueOf, WHOLE_PROJECT } from '../picker/option-value';
import { defaultAgent, isFolderUnconfirmed, type PickerState } from '../picker/picker-state';
import { folderDescription, projectDescription, projectTitle } from '../picker/project-label';
import { clip, singleLine } from '../text/markdown';
import { ACTION_LABELS, MACHINE_SUFFIXES } from './labels';
import { OPTION_TEXT_LIMIT, type FieldOption, type SelectFieldInput } from './select-field';

export type FieldContent = Omit<SelectFieldInput, 'customId' | 'page'>;

const LOAD_FAILED = 'Zoznam sa nepodarilo načítať. Vyber stroj znova alebo skús iný.';

const UNREACHABLE = 'Stroj nie je dostupný a jeho zoznam zatiaľ nepoznám. Vyber iný stroj.';

const emptyText = (
  { catalog: { machines, environmentId } }: PickerState,
  items: unknown[] | null,
  text: string,
): string => {
  const machine = machines.find((candidate) => candidate.environmentId === environmentId);
  if (machine?.status !== 'online') {
    return UNREACHABLE;
  }
  return items === null ? LOAD_FAILED : text;
};

const selectedFolder = (picker: PickerState): string | null => {
  const { folder } = picker.choice;
  if (folder !== null) {
    return optionValueOf.folder(folder);
  }
  return isFolderUnconfirmed(picker) ? null : WHOLE_PROJECT;
};

const folderContent = (picker: PickerState): FieldContent | null => {
  const { project } = picker.choice;
  if (project === null || (project.folders.length === 0 && !isFolderUnconfirmed(picker))) {
    return null;
  }
  return {
    title: 'Priečinok',
    placeholder: 'Vyber priečinok',
    emptyText: '',
    options: [
      { value: WHOLE_PROJECT, label: 'Celý projekt', description: null },
      ...project.folders.map((item) => ({
        value: optionValueOf.folder(item),
        label: item.name,
        description: folderDescription(project, item),
      })),
    ],
    selected: selectedFolder(picker),
  };
};

const providersIn = (agents: readonly LaunchAgent[]): LaunchAgent[] =>
  agents.filter(
    ({ instanceId }, index) =>
      agents.findIndex((agent) => agent.instanceId === instanceId) === index,
  );

const DEFAULT_SUFFIX = ' (predvolený)';

const modelLabel = ({ modelName }: LaunchAgent, isDefault: boolean): string => {
  if (!isDefault) {
    return modelName;
  }
  const name = clip(singleLine(modelName), OPTION_TEXT_LIMIT - DEFAULT_SUFFIX.length);
  return `${name}${DEFAULT_SUFFIX}`;
};

const modelContent = (picker: PickerState): FieldContent | null => {
  const {
    catalog,
    choice: { agent },
  } = picker;
  if (agent === null) {
    return null;
  }
  const preset = defaultAgent(picker);
  const models = (catalog.agents ?? []).filter(({ instanceId }) => instanceId === agent.instanceId);
  return {
    title: 'Model',
    placeholder: 'Vyber model',
    emptyText: '',
    options: models.map((item) => ({
      value: optionValueOf.model(item),
      label: modelLabel(item, item === preset),
      description: null,
    })),
    selected: optionValueOf.model(agent),
  };
};

export const fieldContents: Readonly<
  Record<PickerField, (picker: PickerState) => FieldContent | null>
> = {
  project: (picker) => ({
    title: 'Projekt',
    placeholder: 'Vyber projekt',
    emptyText: emptyText(picker, picker.catalog.projects, 'Na tomto stroji nie je žiadny projekt.'),
    options: (picker.catalog.projects ?? []).map((project) => ({
      value: optionValueOf.project(project),
      label: projectTitle(project),
      description: projectDescription(project),
    })),
    selected: picker.choice.project && optionValueOf.project(picker.choice.project),
  }),
  folder: folderContent,
  machine: ({ catalog, choice, pendingEnvironmentId }) => ({
    title: 'Kde',
    placeholder: 'Vyber stroj',
    emptyText: 'Žiadny stroj nie je dostupný.',
    options: catalog.machines.map(
      (machine): FieldOption => ({
        value: optionValueOf.machine(machine),
        label: `${machine.label}${MACHINE_SUFFIXES[machine.status]}`,
        description: null,
      }),
    ),
    selected: optionValueOf.machine({
      environmentId: pendingEnvironmentId ?? choice.environmentId,
    }),
  }),
  agent: (picker) => ({
    title: 'Agent',
    placeholder: 'Vyber agenta',
    emptyText: emptyText(
      picker,
      picker.catalog.agents,
      'Na tomto stroji nie je dostupný žiadny agent.',
    ),
    options: providersIn(picker.catalog.agents ?? []).map((agent) => ({
      value: optionValueOf.agent(agent),
      label: agent.provider,
      description: agent.vendor,
    })),
    selected: picker.choice.agent && optionValueOf.agent(picker.choice.agent),
  }),
  model: modelContent,
  action: (picker) => ({
    title: 'Čo spraviť',
    placeholder: 'Vyber akciu',
    emptyText: emptyText(
      picker,
      picker.catalog.actions,
      'Prihlásenie do T3 Code nemá oprávnenie spustiť žiadnu akciu.',
    ),
    options: (picker.catalog.actions ?? []).map((action) => ({
      value: optionValueOf.action(action),
      label: ACTION_LABELS[action],
      description: null,
    })),
    selected: picker.choice.action,
  }),
};
