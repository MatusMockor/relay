import type { APIMessageTopLevelComponent } from '@discordjs/core';
import type { PickerField } from '@relay/agent-launch';
import type { LaunchDraft } from '../draft/launch-draft';
import type { PickerState } from '../picker/picker-state';
import { textBlock } from './components';
import { controlId } from './control-id';
import { fieldContents } from './field-contents';
import {
  choiceNotice,
  defaultNotice,
  earlierNotice,
  folderNotice,
  machineNotice,
  projectNotice,
  unsettledNotice,
} from './picker-notices';
import { extraButtons } from './extra-buttons';
import { selectField } from './select-field';
import { sourcePreview } from './source-preview';
import { startButtons } from './start-buttons';

const FIELD_ORDER: readonly PickerField[] = [
  'project',
  'folder',
  'machine',
  'agent',
  'model',
  'action',
];

const fieldView = (
  { id: draftId, revision }: LaunchDraft,
  picker: PickerState,
  field: PickerField,
): APIMessageTopLevelComponent[] => {
  const content = fieldContents[field](picker);
  if (content === null) {
    return [];
  }
  const customId = controlId({ draftId, revision, control: field });
  return selectField({ ...content, customId, page: picker.pages[field] });
};

export const pickerView = (
  draft: LaunchDraft,
  picker: PickerState,
): APIMessageTopLevelComponent[] => {
  const { container, messages } = draft;
  return [
    ...earlierNotice(draft),
    ...unsettledNotice(draft),
    textBlock(`### Skontrolovať v kóde\n${sourcePreview(container, messages)}`),
    ...FIELD_ORDER.flatMap((field) => fieldView(draft, picker, field)),
    ...projectNotice(picker),
    ...machineNotice(draft, picker),
    ...choiceNotice(picker),
    ...folderNotice(picker),
    ...defaultNotice(picker),
    startButtons(draft, picker),
    ...extraButtons(draft, picker),
  ];
};
