import type { LaunchDraft } from '../draft/launch-draft';
import { canSetDefault, type PickerState } from '../picker/picker-state';
import type { MessageView } from '../rest/interaction-api';
import { actionRow, button } from './components';
import { controlId } from './control-id';

export const extraButtons = (
  { id: draftId, revision }: LaunchDraft,
  picker: PickerState,
): MessageView => {
  if (!canSetDefault(picker)) {
    return [];
  }
  return [
    actionRow([
      button({
        label: 'Nastaviť model ako predvolený',
        customId: controlId({ draftId, revision, control: 'set-default' }),
        disabled: picker.pendingEnvironmentId !== null,
      }),
    ]),
  ];
};
