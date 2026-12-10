import { missingSubject } from '@relay/client';
import { useState } from 'react';

export interface SubjectWarning<T> {
  readonly held: T | null;
  readonly holds: (subject: string, action: T) => boolean;
  readonly accept: () => T | null;
  readonly dismiss: () => void;
}

export const useSubjectWarning = <T extends object>(): SubjectWarning<T> => {
  const [held, setHeld] = useState<T | null>(null);
  return {
    held,
    holds: (subject, action) => {
      if (!missingSubject(subject)) {
        return false;
      }
      setHeld(action);
      return true;
    },
    accept: () => {
      setHeld(null);
      return held;
    },
    dismiss: () => {
      setHeld(null);
    },
  };
};
