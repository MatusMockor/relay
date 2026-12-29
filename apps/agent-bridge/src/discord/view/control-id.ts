import type { PickerField } from '../picker/choice';

export type DraftControl =
  | PickerField
  | 'start'
  | 'start-remember'
  | 'start-anyway'
  | 'verify'
  | 'retry'
  | 'reload';

export interface ControlTarget {
  draftId: string;
  revision: number;
  control: DraftControl;
}

export const CLEAR_SELECTION_ID = 'selection:clear';

const CONTROLS: ReadonlySet<string> = new Set<DraftControl>([
  'project',
  'machine',
  'agent',
  'action',
  'start',
  'start-remember',
  'start-anyway',
  'verify',
  'retry',
  'reload',
]);
const CONTROL_ID = /^pick:([A-Za-z0-9_-]{16}):(\d{1,9}):([a-z-]+)$/;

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
