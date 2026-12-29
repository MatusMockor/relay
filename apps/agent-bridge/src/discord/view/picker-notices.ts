import type { MachineCertainty } from '@relay/agent-launch';
import type { LaunchDraft } from '../draft/launch-draft';
import { isFolderMissing } from '../picker/choice';
import { isMachineMissing, type PickerState, type ProjectNotice } from '../picker/picker-state';
import type { MessageView } from '../rest/interaction-api';
import { actionRow, button, linkButton, textBlock } from './components';
import { controlId } from './control-id';
import { CHOICE_NOT_SAVED, FAILURE_TEXTS, FIELD_NAMES } from './labels';

const MACHINE_WARNINGS: Readonly<Record<MachineCertainty, string | null>> = {
  verified: null,
  stale: 'Zoznam strojov je starší, T3 Code ho teraz nepotvrdil.',
  incomplete: 'Zoznam strojov nemusí byť úplný, T3 Code ho nevrátil včas.',
};

export const earlierNotice = ({ earlier }: LaunchDraft): MessageView => {
  if (earlier === null) {
    return [];
  }
  const { url, choiceSaved } = earlier;
  const lines = ['Z tejto správy už vzniklo vlákno.', ...(choiceSaved ? [] : [CHOICE_NOT_SAVED])];
  return [textBlock(lines.join('\n')), actionRow([linkButton('Otvoriť vlákno', url)])];
};

export const unsettledNotice = ({ isUnsettled }: LaunchDraft): MessageView =>
  isUnsettled ? [textBlock(FAILURE_TEXTS.uncertain)] : [];

export const machineNotice = (
  { id: draftId, revision }: LaunchDraft,
  { catalog, pendingEnvironmentId }: PickerState,
): MessageView => {
  const warning = MACHINE_WARNINGS[catalog.certainty];
  if (warning === null) {
    return [];
  }
  return [
    textBlock(warning),
    actionRow([
      button({
        label: 'Obnoviť zoznam',
        customId: controlId({ draftId, revision, control: 'refresh' }),
        disabled: pendingEnvironmentId !== null,
      }),
    ]),
  ];
};

const choiceText = (picker: PickerState): string | null => {
  const { pendingEnvironmentId, replaced } = picker;
  if (pendingEnvironmentId !== null) {
    return 'Načítavam projekty pre vybraný stroj...';
  }
  if (isMachineMissing(picker)) {
    return 'Vybraný stroj už nie je v zozname. Vyber iný stroj.';
  }
  if (replaced.length === 0) {
    return null;
  }
  const names = replaced.map((field) => FIELD_NAMES[field]).join(', ');
  return `Pôvodná voľba tu nie je dostupná. Skontroluj: ${names}.`;
};

export const choiceNotice = (picker: PickerState): MessageView => {
  const text = choiceText(picker);
  return text === null ? [] : [textBlock(text)];
};

export const defaultNotice = ({ isDefaultUnsaved }: PickerState): MessageView =>
  isDefaultUnsaved ? [textBlock('Predvolený model sa nepodarilo uložiť.')] : [];

const PROJECT_NOTICES: Readonly<Record<ProjectNotice, string>> = {
  added: 'Projekt je pridaný a vybraný.',
  existing: 'Tento priečinok už projekt má, vybral som ho.',
};

export const projectNotice = ({ projectNotice: notice }: PickerState): MessageView =>
  notice === null ? [] : [textBlock(PROJECT_NOTICES[notice])];

export const folderNotice = ({ choice }: PickerState): MessageView =>
  isFolderMissing(choice)
    ? [textBlock('Projekt má viac repozitárov. Na opravu vyber jeden priečinok.')]
    : [];
