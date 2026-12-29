import type { PickerField } from '../picker/choice';

export type DraftControl = PickerField | 'start' | 'start-remember' | 'retry' | 'reload';

export const CLEAR_SELECTION_ID = 'selection:clear';

const CONTROLS: ReadonlySet<string> = new Set<DraftControl>([
  'project',
  'machine',
  'agent',
  'action',
  'start',
  'start-remember',
  'retry',
  'reload',
]);
const CONTROL_ID = /^pick:([A-Za-z0-9_-]{16}):([a-z-]+)$/;

const isDraftControl = (value: string): value is DraftControl => CONTROLS.has(value);

export const controlId = (draftId: string, control: DraftControl): string =>
  `pick:${draftId}:${control}`;

export const parseControlId = (
  customId: string,
): { draftId: string; control: DraftControl } | null => {
  const [, draftId, control] = CONTROL_ID.exec(customId) ?? [];
  if (draftId === undefined || control === undefined || !isDraftControl(control)) {
    return null;
  }
  return { draftId, control };
};
