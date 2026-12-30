import { type RefObject, useEffect, useRef } from 'react';

export interface FormFocus {
  readonly errors: unknown;
  readonly focusFirst: boolean;
}

export const useFormFocus = ({
  errors,
  focusFirst,
}: FormFocus): RefObject<HTMLFormElement | null> => {
  const form = useRef<HTMLFormElement>(null);
  useEffect(() => {
    if (!focusFirst) {
      return;
    }
    form.current?.querySelector<HTMLElement>('input:not([disabled])')?.focus();
  }, [focusFirst]);
  useEffect(() => {
    form.current?.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus();
  }, [errors]);
  return form;
};
