import type { APIMessageTopLevelComponent } from '@discordjs/core';
import { toLaunchChoice } from '@relay/agent-launch';
import type { LaunchDraft } from '../draft/launch-draft';
import { isMachineMissing, type PickerState } from '../picker/picker-state';
import { cancelButton } from './cancel-button';
import { actionRow, button, type ButtonInput } from './components';
import { controlId, type DraftControl } from './control-id';

type StartButton = Omit<ButtonInput, 'customId'> & { control: DraftControl };

const buttonsFor = (
  { earlier, isUnsettled }: LaunchDraft,
  isLoading: boolean,
  disabled: boolean,
): StartButton[] => {
  if (isUnsettled) {
    return [
      { label: 'Overiť znova', control: 'verify', primary: true, disabled: isLoading },
      { label: 'Spustiť aj tak', control: 'start-anyway', disabled },
    ];
  }
  if (earlier !== null) {
    return [
      { label: 'Spustiť ďalšie', control: 'start-anyway', primary: true, disabled },
      {
        label: 'Spustiť ďalšie a zapamätať pre tento kanál',
        control: 'start-anyway-remember',
        disabled,
      },
    ];
  }
  return [
    { label: 'Spustiť', control: 'start', primary: true, disabled },
    { label: 'Spustiť a zapamätať pre tento kanál', control: 'start-remember', disabled },
  ];
};

export const startButtons = (
  draft: LaunchDraft,
  picker: PickerState,
): APIMessageTopLevelComponent => {
  const { id: draftId, revision } = draft;
  const isLoading = picker.pendingEnvironmentId !== null;
  const disabled = isLoading || isMachineMissing(picker) || toLaunchChoice(picker.choice) === null;
  return actionRow([
    ...buttonsFor(draft, isLoading, disabled).map(({ control, ...input }) =>
      button({ ...input, customId: controlId({ draftId, revision, control }) }),
    ),
    cancelButton(draft),
  ]);
};
