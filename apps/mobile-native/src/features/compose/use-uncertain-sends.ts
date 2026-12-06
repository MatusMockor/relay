import { useMemo, useSyncExternalStore } from 'react';
import { useAppServices } from '../../app/app-services';
import { type UncertainRow, uncertainRows } from './journal-recovery';
import { statusIn } from './recovery-checks';
import { useJournalView } from './use-journal-view';

export const useUncertainSends = (): readonly UncertainRow[] => {
  const { checks } = useAppServices().sends;
  const { plan } = useJournalView();
  const answers = useSyncExternalStore(checks.subscribe, checks.snapshot);
  return useMemo(
    () => uncertainRows(plan, (entry) => statusIn(answers, entry.id, entry.messageIdHeader)),
    [plan, answers],
  );
};
