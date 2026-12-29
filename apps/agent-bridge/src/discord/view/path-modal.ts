import { MAX_PATH_LENGTH } from '@relay/agent-launch';
import type { LaunchDraft } from '../draft/launch-draft';
import type { PickerState } from '../picker/picker-state';
import { knownParentOf } from '../projects/add-project-service';
import type { ModalView } from '../rest/interaction-api';
import { controlId } from './control-id';

export const pathModal = (
  { adding, id: draftId, revision }: LaunchDraft,
  picker: PickerState,
): ModalView => {
  const start = adding?.name === 'browsing' ? adding.listing.path : knownParentOf(picker);
  return {
    customId: controlId({ draftId, revision, control: 'add-path-entered' }),
    title: 'Pridať projekt',
    label: 'Celá cesta k priečinku',
    value: start !== null && start.length <= MAX_PATH_LENGTH ? start : '',
    maxLength: MAX_PATH_LENGTH,
  };
};
