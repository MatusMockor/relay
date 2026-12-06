import { useMemo } from 'react';
import type { JournalListing } from './journal-entry-store';
import type { JournalView } from './use-journal-view';

export const useUnsentMails = ({ plan, unreadable }: JournalView): JournalListing => {
  return useMemo(
    () => ({ entries: plan.unsent.filter(({ uncertainSeen }) => !uncertainSeen), unreadable }),
    [plan, unreadable],
  );
};
