import type { WorkNote } from '../composer/work-drafts';
import { NOTE_WORDS } from '../composer/note-words';
import { ActButton } from '../ActButton';
import { meaningOf } from '../press/meaning';

export function ReasonTitle({ note }: { readonly note: WorkNote }) {
  return (
    <p className="fg" role="status">
      {NOTE_WORDS[note.purpose].title}
    </p>
  );
}

export interface CancelReasonProps {
  readonly note: WorkNote;
  readonly disabled: boolean;
  readonly onCancel: () => void;
}

export function CancelReason({ note, disabled, onCancel }: CancelReasonProps) {
  return (
    <ActButton
      meaning={meaningOf('cancel', note.purpose, note.requestId)}
      disabled={disabled}
      onClick={onCancel}
    >
      {NOTE_WORDS[note.purpose].cancel}
    </ActButton>
  );
}
