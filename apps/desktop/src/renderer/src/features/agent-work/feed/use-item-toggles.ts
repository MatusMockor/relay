import { useMemo, useState } from 'react';
import type { ItemToggles } from './WorkItem';

export interface FeedToggles extends ItemToggles {
  readonly open: ReadonlySet<string>;
  readonly show: (key: string) => void;
}

export const assignmentToggleOf = (entryId: string): string => `assignment:${entryId}`;

const NONE: ReadonlySet<string> = new Set();

export const useItemToggles = (opened: ReadonlySet<string> = NONE): FeedToggles => {
  const [open, setOpen] = useState(opened);
  return useMemo(
    () => ({
      open,
      show: (key) => {
        setOpen((current) => new Set([...current, key]));
      },
      isOpen: (key) => open.has(key),
      toggle: (key) => {
        setOpen((current) => {
          const rest = [...current].filter((known) => known !== key);
          return new Set(current.has(key) ? rest : [...rest, key]);
        });
      },
    }),
    [open],
  );
};
