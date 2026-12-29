import type { LaunchDraft } from '../draft/launch-draft';
import { canSetDefault, isMachineMissing, type PickerState } from '../picker/picker-state';
import type { MessageView } from '../rest/interaction-api';
import { actionRow, button } from './components';
import { controlId } from './control-id';

export const extraButtons = (
  { id: draftId, revision }: LaunchDraft,
  picker: PickerState,
): MessageView => {
  const isLoading = picker.pendingEnvironmentId !== null;
  return [
    actionRow([
      button({
        label: 'Pridať projekt…',
        customId: controlId({ draftId, revision, control: 'add-project' }),
        disabled: isLoading || isMachineMissing(picker),
      }),
      ...(canSetDefault(picker)
        ? [
            button({
              label: 'Nastaviť model ako predvolený',
              customId: controlId({ draftId, revision, control: 'set-default' }),
              disabled: isLoading,
            }),
          ]
        : []),
    ]),
  ];
};
