import { useMemo, useState } from 'react';
import type { ItemToggles } from './WorkItem';

const NONE: ReadonlySet<string> = new Set();

export const useItemToggles = (): ItemToggles => {
  const [open, setOpen] = useState(NONE);
  return useMemo(
    () => ({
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
