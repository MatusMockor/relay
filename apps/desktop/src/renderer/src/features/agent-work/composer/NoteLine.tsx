import type { NoteWords } from './note-words';

export interface NoteLineProps {
  readonly words: NoteWords;
  readonly disabled: boolean;
  readonly onCancel: () => void;
}

export function NoteLine({ words, disabled, onCancel }: NoteLineProps) {
  return (
    <div className="aw-note" role="status">
      <b>{words.title}</b>
      <button type="button" className="link" disabled={disabled} onClick={onCancel}>
        {words.cancel}
      </button>
    </div>
  );
}
