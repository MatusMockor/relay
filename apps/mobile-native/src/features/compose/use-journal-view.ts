import { useEffect, useMemo, useState } from 'react';
import { useAppServices } from '../../app/app-services';
import { useRemovedAccounts } from '../accounts/use-visible-accounts';
import { openJournalIds, useComposerSessions } from './composer-sessions';
import type { JournalListing } from './journal-entry-store';
import { type RecoveryPlan, recoveryPlan } from './journal-recovery';

export interface JournalView {
  readonly plan: RecoveryPlan;
  readonly unreadable: readonly string[];
}

const NO_LISTING: JournalListing = { entries: [], unreadable: [] };
const SEPARATOR = '\n';

export const useJournalView = (): JournalView => {
  const { sends } = useAppServices();
  const [listing, setListing] = useState<JournalListing>(NO_LISTING);
  const [active, setActive] = useState<ReadonlySet<string>>(() => sends.active.snapshot());
  const composerIds = useComposerSessions((state) => openJournalIds(state).join(SEPARATOR));
  const removed = useRemovedAccounts();

  useEffect(() => {
    let latest = 0;
    const refresh = (): void => {
      latest += 1;
      const run = latest;
      setActive(sends.active.snapshot());
      sends.journal.list().then(
        (listed) => {
          if (run !== latest) {
            return;
          }
          setListing(listed);
        },
        (error: unknown) => {
          sends.log(`The send journal could not be listed: ${String(error)}`);
        },
      );
    };
    refresh();
    const stops = [sends.journal.subscribe(refresh), sends.active.subscribe(refresh)];
    return () => {
      latest = -1;
      stops.forEach((stop) => {
        stop();
      });
    };
  }, [sends]);

  return useMemo(() => {
    const open = new Set([...active, ...composerIds.split(SEPARATOR).filter(Boolean)]);
    const entries = listing.entries.filter(({ draft }) => !removed.has(draft.accountId));
    return { plan: recoveryPlan(entries, open), unreadable: listing.unreadable };
  }, [listing, active, composerIds, removed]);
};
