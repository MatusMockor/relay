import { type RefObject, useEffect, useRef } from 'react';

export interface FormFocus {
  readonly errors: unknown;
  readonly focusFirst: boolean;
  readonly failure?: string | null;
  readonly failureField?: string | null;
}

const FIRST_INPUT = 'input:not([disabled])';

export const useFormFocus = ({
  errors,
  focusFirst,
  failure = null,
  failureField = null,
}: FormFocus): RefObject<HTMLFormElement | null> => {
  const form = useRef<HTMLFormElement>(null);
  useEffect(() => {
    if (!focusFirst) {
      return;
    }
    form.current?.querySelector<HTMLElement>(FIRST_INPUT)?.focus();
  }, [focusFirst]);
  useEffect(() => {
    if (failure === null) {
      return;
    }
    const target = failureField === null ? FIRST_INPUT : `input[name="${failureField}"]`;
    form.current?.querySelector<HTMLElement>(target)?.focus();
  }, [failure, failureField]);
  useEffect(() => {
    form.current?.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus();
  }, [errors]);
  return form;
};
