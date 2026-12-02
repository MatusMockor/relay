import { cx } from '@relay/ui';

export interface FieldNoteProps {
  readonly id?: string;
  readonly text: string;
  readonly className?: string;
  readonly role?: 'alert' | 'status';
}

export function FieldNote({ id, text, className, role = 'alert' }: FieldNoteProps) {
  return (
    <p id={id} className={cx('m-field-note', className)} role={role}>
      {text}
    </p>
  );
}
