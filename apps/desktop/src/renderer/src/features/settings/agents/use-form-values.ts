import { type ChangeEvent, useState } from 'react';
import type { FormErrors } from './validate-form';

export const useFormValues = <Field extends string>(initial: Readonly<Record<Field, string>>) => {
  const [values, setValues] = useState(initial);
  const [errors, setErrors] = useState<FormErrors<Field> | null>(null);
  const bind = (field: Field) => ({
    value: values[field],
    error: errors?.[field],
    onChange: (event: ChangeEvent<HTMLInputElement>) => {
      const { value } = event.target;
      setValues((current) => ({ ...current, [field]: value }));
    },
  });
  return { values, errors, bind, setErrors };
};
