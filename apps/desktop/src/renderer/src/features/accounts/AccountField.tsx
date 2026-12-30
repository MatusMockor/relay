import type { AccountFormValues } from '@relay/client/accounts';
import { Field, type FieldProps } from '@relay/ui';

export interface InvalidAccountField {
  readonly field: keyof AccountFormValues;
  readonly message: string;
}

export interface AccountFieldProps extends FieldProps {
  readonly name: keyof AccountFormValues;
  readonly invalid: InvalidAccountField | null;
}

export function AccountField({ name, invalid, ...field }: AccountFieldProps) {
  const id = `acc-f-${name}`;
  const errorId = `${id}-error`;
  const message = invalid?.field === name ? invalid.message : null;
  return (
    <div className="ts-fld">
      <Field
        {...field}
        id={id}
        aria-invalid={message === null ? undefined : true}
        aria-describedby={message === null ? undefined : errorId}
      />
      {message === null ? null : (
        <p id={errorId} className="ts-fld-err" role="alert">
          {message}
        </p>
      )}
    </div>
  );
}
