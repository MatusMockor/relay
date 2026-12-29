import type { AgentAction, MachineStatus } from '../contract';
import type { MachineCertainty } from '../directory/machine-report';
import type { PickerField } from './picked-choice';

export const ACTION_LABELS: Readonly<Record<AgentAction, string>> = {
  check: 'Iba skontrolovať',
  propose: 'Navrhnúť opravu',
  fix: 'Opraviť vo vlastnej vetve',
};

export const MACHINE_SUFFIXES: Readonly<Record<MachineStatus, string>> = {
  online: '',
  offline: ' (offline)',
  expired: ' (prepojenie vypršalo)',
};

export const MACHINE_WARNINGS: Readonly<Record<MachineCertainty, string | null>> = {
  verified: null,
  stale: 'Zoznam strojov je starší, T3 Code ho teraz nepotvrdil.',
  incomplete: 'Zoznam strojov nemusí byť úplný, T3 Code ho nevrátil včas.',
};

const FIELD_NAMES: Readonly<Record<PickerField, string>> = {
  project: 'projekt',
  folder: 'priečinok',
  machine: 'stroj',
  agent: 'agent',
  model: 'model',
  action: 'čo spraviť',
};

export const DEFAULT_MODEL_SUFFIX = ' (predvolený)';

export const FOLDER_NEEDED_TEXT = 'Projekt má viac repozitárov. Na opravu vyber jeden priečinok.';

export const replacedText = (replaced: readonly PickerField[]): string | null => {
  if (replaced.length === 0) {
    return null;
  }
  const names = replaced.map((field) => FIELD_NAMES[field]).join(', ');
  return `Pôvodná voľba tu nie je dostupná. Skontroluj: ${names}.`;
};
