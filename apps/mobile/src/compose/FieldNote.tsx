import { cx } from '@relay/ui';

export interface FieldNoteProps {
  readonly id?: string;
  readonly text: string;
  readonly className?: string;
}

export function FieldNote({ id, text, className }: FieldNoteProps) {
  return (
    <p id={id} className={cx('m-field-note', className)} role="alert">
      {text}
    </p>
  );
}
