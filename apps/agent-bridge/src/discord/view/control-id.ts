import type { PickerField } from '@relay/agent-launch';
import type { SelectionVersion } from '../selection/message-selection';

export type AddProjectControl =
  | 'add-project'
  | 'add-path'
  | 'add-path-entered'
  | 'add-open'
  | 'add-up'
  | 'add-use'
  | 'add-back'
  | 'add-confirm';

export type DraftControl =
  | AddProjectControl
  | PickerField
  | 'start'
  | 'start-remember'
  | 'start-anyway'
  | 'start-anyway-remember'
  | 'verify'
  | 'retry'
  | 'reload'
  | 'refresh'
  | 'set-default'
  | 'cancel';

export interface ControlTarget {
  draftId: string;
  revision: number;
  control: DraftControl;
}

const CONTROLS: ReadonlySet<string> = new Set<DraftControl>([
  'project',
  'folder',
  'machine',
  'agent',
  'model',
  'action',
  'start',
  'start-remember',
  'start-anyway',
  'start-anyway-remember',
  'verify',
  'retry',
  'reload',
  'refresh',
  'set-default',
  'cancel',
  'add-project',
  'add-path',
  'add-path-entered',
  'add-open',
  'add-up',
  'add-use',
  'add-back',
  'add-confirm',
]);
const CONTROL_ID = /^pick:([A-Za-z0-9_-]{16}):(\d{1,9}):([a-z-]+)$/;
export const PATH_MODAL_ID = /^pick:[A-Za-z0-9_-]{16}:\d{1,9}:add-path-entered$/;
export const PATH_INPUT_ID = 'path';
const CLEAR_SELECTION_ID = /^selection:clear:([A-Za-z0-9_-]{16}):(\d{1,9})$/;

const isDraftControl = (value: string): value is DraftControl => CONTROLS.has(value);

export const controlId = ({ draftId, revision, control }: ControlTarget): string =>
  `pick:${draftId}:${revision}:${control}`;

export const parseControlId = (customId: string): ControlTarget | null => {
  const [, draftId, revision, control] = CONTROL_ID.exec(customId) ?? [];
  if (draftId === undefined || control === undefined || !isDraftControl(control)) {
    return null;
  }
  return { draftId, revision: Number(revision), control };
};

export const clearSelectionId = ({ id, revision }: SelectionVersion): string =>
  `selection:clear:${id}:${revision}`;

export const parseClearSelectionId = (customId: string): SelectionVersion | null => {
  const [, id, revision] = CLEAR_SELECTION_ID.exec(customId) ?? [];
  return id === undefined ? null : { id, revision: Number(revision) };
};
