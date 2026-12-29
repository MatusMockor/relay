import type { APIMessageTopLevelComponent } from '@discordjs/core';
import type { LaunchDraft } from '../draft/launch-draft';
import type { PickerField } from '../picker/choice';
import { optionValueOf } from '../picker/option-value';
import type { PickerState } from '../picker/picker-state';
import { textBlock } from './components';
import { controlId } from './control-id';
import { ACTION_LABELS, MACHINE_SUFFIXES } from './labels';
import { choiceNotice, earlierNotice, machineNotice, unsettledNotice } from './picker-notices';
import { selectField, type FieldOption, type SelectFieldInput } from './select-field';
import { sourcePreview } from './source-preview';
import { startButtons } from './start-buttons';

type FieldContent = Omit<SelectFieldInput, 'customId' | 'page'>;

const FIELD_ORDER: readonly PickerField[] = ['project', 'machine', 'agent', 'action'];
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

const fieldContents: Record<PickerField, (picker: PickerState) => FieldContent> = {
  project: (picker) => ({
    title: 'Projekt',
    placeholder: 'Vyber projekt',
    emptyText: emptyText(picker, picker.catalog.projects, 'Na tomto stroji nie je žiadny projekt.'),
    options: (picker.catalog.projects ?? []).map((project) => ({
      value: optionValueOf.project(project),
      label: project.title,
      description: project.repositoryKey,
    })),
    selected: picker.choice.project && optionValueOf.project(picker.choice.project),
  }),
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
    options: (picker.catalog.agents ?? []).map((agent) => ({
      value: optionValueOf.agent(agent),
      label: agent.label,
      description: null,
    })),
    selected: picker.choice.agent && optionValueOf.agent(picker.choice.agent),
  }),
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

export const pickerView = (
  draft: LaunchDraft,
  picker: PickerState,
): APIMessageTopLevelComponent[] => {
  const { id: draftId, revision, container, messages } = draft;
  return [
    ...earlierNotice(draft),
    ...unsettledNotice(draft),
    textBlock(`### Skontrolovať v kóde\n${sourcePreview(container, messages)}`),
    ...FIELD_ORDER.flatMap((field) =>
      selectField({
        ...fieldContents[field](picker),
        customId: controlId({ draftId, revision, control: field }),
        page: picker.pages[field],
      }),
    ),
    ...machineNotice(draft, picker),
    ...choiceNotice(picker),
    startButtons(draft, picker),
  ];
};
