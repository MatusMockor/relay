import {
  ACTION_LABELS,
  MACHINE_SUFFIXES,
  type PickedChoice,
  projectTitle,
} from '@relay/agent-launch/choice';
import type { LaunchMachineOption } from '@relay/shared';
import { agentLabel } from '../default-model/default-model-labels';

export interface SummaryLine {
  readonly label: string;
  readonly value: string;
}

const projectText = ({ project, folder }: PickedChoice): string | null => {
  if (project === null) {
    return null;
  }
  const title = projectTitle(project);
  return folder === null ? title : `${title} / ${folder.name}`;
};

const machineText = (
  machines: readonly LaunchMachineOption[],
  environmentId: string,
): string | null => {
  const machine = machines.find((item) => item.environmentId === environmentId);
  return machine === undefined ? null : `${machine.label}${MACHINE_SUFFIXES[machine.status]}`;
};

export const choiceSummary = (
  choice: PickedChoice,
  machines: readonly LaunchMachineOption[],
): readonly SummaryLine[] => {
  const { agent, action, environmentId } = choice;
  const lines = [
    { label: 'Projekt', value: projectText(choice) },
    { label: 'Agent', value: agent === null ? null : agentLabel(agent) },
    { label: 'Model', value: agent === null ? null : agent.modelName },
    { label: 'Kde', value: machineText(machines, environmentId) },
    { label: 'Čo spraviť', value: action === null ? null : ACTION_LABELS[action] },
  ];
  return lines.flatMap(({ label, value }) => (value === null ? [] : [{ label, value }]));
};
