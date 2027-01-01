import { quoted } from '../write/quoted';
import type { NoteWords } from './note-words';

export interface NoteLineProps {
  readonly words: NoteWords;
  readonly chosen: readonly string[];
  readonly disabled: boolean;
  readonly onCancel: () => void;
}

export function NoteLine({ words, chosen, disabled, onCancel }: NoteLineProps) {
  return (
    <div className="aw-note" role="status">
      <b>{words.title}</b>
      {chosen.length === 0 ? null : <span>{`Vybrané: ${chosen.map(quoted).join(', ')}`}</span>}
      <button type="button" className="link" disabled={disabled} onClick={onCancel}>
        {words.cancel}
      </button>
    </div>
  );
}
