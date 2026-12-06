import { useMemo } from 'react';
import type { JournalListing } from './journal-entry-store';
import { useJournalView } from './use-journal-view';

export const useUnsentMails = (): JournalListing => {
  const { plan, unreadable } = useJournalView();
  return useMemo(
    () => ({ entries: plan.unsent.filter(({ uncertainSeen }) => !uncertainSeen), unreadable }),
    [plan, unreadable],
  );
};
