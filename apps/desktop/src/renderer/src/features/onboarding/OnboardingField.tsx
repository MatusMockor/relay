import { Field, type FieldProps } from '@relay/ui';
import { useId } from 'react';

export interface OnboardingFieldProps extends FieldProps {
  readonly error: string | null;
}

export function OnboardingField({ error, ...field }: OnboardingFieldProps) {
  const errorId = `${useId()}-error`;
  return (
    <div className="ts-fld">
      <Field
        {...field}
        aria-invalid={error === null ? undefined : true}
        aria-describedby={error === null ? undefined : errorId}
      />
      {error === null ? null : (
        <p id={errorId} className="ts-fld-err" role="alert">
          {error}
        </p>
      )}
    </div>
  );
}
