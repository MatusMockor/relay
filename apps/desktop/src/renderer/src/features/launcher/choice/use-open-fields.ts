import { toLaunchChoice } from '@relay/agent-launch/choice';
import { type RefObject, useLayoutEffect, useRef, useState } from 'react';
import type { Picker } from '../picker/use-picker';

const needsAttention = ({ choice, error, failure, loading, replaced }: Picker): boolean =>
  !loading &&
  (choice === null ||
    toLaunchChoice(choice) === null ||
    replaced.length > 0 ||
    failure !== null ||
    error !== null);

export interface OpenFields {
  readonly fields: RefObject<HTMLDivElement | null>;
  readonly open: boolean;
  readonly change: () => void;
}

export const useOpenFields = (picker: Picker): OpenFields => {
  const fields = useRef<HTMLDivElement>(null);
  const [open, setOpen] = useState(false);
  const [requested, setRequested] = useState(false);
  if (!open && needsAttention(picker)) {
    setOpen(true);
  }
  useLayoutEffect(() => {
    if (requested) {
      fields.current?.querySelector<HTMLElement>('input, select')?.focus();
    }
  }, [requested]);
  return {
    fields,
    open,
    change: () => {
      setOpen(true);
      setRequested(true);
    },
  };
};
