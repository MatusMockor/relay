import { cx } from '@relay/ui';
import type { RunNote } from './run-note';

export interface RunNoteTextProps {
  readonly note: RunNote;
  readonly place?: string | null;
  readonly shownPlace?: boolean;
}

export function RunNoteText({ note, place = null, shownPlace = false }: RunNoteTextProps) {
  const { text, rest, quiet } = note;
  const all = [...(text === '' ? [] : [text]), ...rest, ...(place === null ? [] : [place])];
  const tail = [...rest, ...(shownPlace && place !== null ? [place] : [])].join(' · ');
  if (text === '' && tail === '') {
    return null;
  }
  return (
    <span className="run-note" title={all.join(' · ')}>
      {text === '' ? null : (
        <span className={cx('run-note-t', quiet !== null && `run-quiet-${quiet}`)}>{text}</span>
      )}
      {tail === '' ? null : (
        <span className="run-note-r">{text === '' ? tail : ` · ${tail}`}</span>
      )}
    </span>
  );
}
