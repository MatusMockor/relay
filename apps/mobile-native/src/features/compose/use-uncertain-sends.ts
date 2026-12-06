import { useMemo, useSyncExternalStore } from 'react';
import { useAppServices } from '../../app/app-services';
import { type UncertainRow, uncertainRows } from './journal-recovery';
import { statusIn } from './recovery-checks';
import type { JournalView } from './use-journal-view';

export const useUncertainSends = ({ plan }: JournalView): readonly UncertainRow[] => {
  const { checks } = useAppServices().sends;
  const answers = useSyncExternalStore(checks.subscribe, checks.snapshot);
  return useMemo(
    () => uncertainRows(plan, (entry) => statusIn(answers, entry.id, entry.messageIdHeader)),
    [plan, answers],
  );
};
