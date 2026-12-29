import type { AgentAction, LaunchFailureReason, MachineStatus } from '@relay/agent-launch';
import type { PickerField } from '../picker/choice';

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

export const FIELD_NAMES: Readonly<Record<PickerField, string>> = {
  project: 'projekt',
  folder: 'priečinok',
  machine: 'stroj',
  agent: 'agent',
  model: 'model',
  action: 'čo spraviť',
};

export const CHOICE_NOT_SAVED = 'Voľbu sa nepodarilo zapamätať.';

export const FAILURE_TEXTS: Readonly<Record<LaunchFailureReason, string>> = {
  'sign-in-required':
    'Prihlásenie do T3 Code chýba alebo už neplatí. Na serveri spusti `bin/agent-bridge t3-sign-in` a skús to znova.',
  'machine-offline':
    'Vybraný stroj je offline, vlákno nevzniklo. Zapni ho a skús to znova, alebo spusti príkaz odznova a vyber iný stroj.',
  'machine-expired':
    'Prepojenie s vybraným strojom vypršalo, vlákno nevzniklo. Obnov ho v T3 Code a skús to znova.',
  'project-missing':
    'Projekt sa na vybranom stroji nenašiel, vlákno nevzniklo. Spusti príkaz odznova a vyber iný projekt.',
  'folder-missing':
    'Vybraný priečinok už v projekte nie je, vlákno nevzniklo. Spusti príkaz odznova a vyber iný priečinok.',
  'folder-required':
    'Projekt má viac repozitárov, vlákno nevzniklo. Spusti príkaz odznova a na opravu vyber konkrétny priečinok.',
  'agent-unavailable':
    'Vybraný agent alebo model nie je dostupný, vlákno nevzniklo. Skús to znova, alebo spusti príkaz odznova a vyber iného.',
  'access-denied': 'Prihlásenie do T3 Code nemá oprávnenie na túto akciu, vlákno nevzniklo.',
  uncertain:
    'Toto zadanie možno už beží. Nepodarilo sa potvrdiť, či vlákno vzniklo. Over to znova, alebo sa pozri do T3 Code. Spustiť aj tak vytvorí ďalšie vlákno.',
  unavailable: 'Vlákno sa nepodarilo spustiť. Skús to znova o chvíľu.',
};
