import { useEffect, useMemo, useState } from 'react';
import { useAppServices } from '../../app/app-services';
import { openJournalIds, useComposerSessions } from './composer-sessions';
import type { JournaledSend } from './journaled-send';
import { recoveryPlan } from './journal-recovery';

const NO_ENTRIES: readonly JournaledSend[] = [];
const SEPARATOR = '\n';

export const useUnsentMails = (): readonly JournaledSend[] => {
  const { sends } = useAppServices();
  const [entries, setEntries] = useState<readonly JournaledSend[]>(NO_ENTRIES);
  const [active, setActive] = useState<ReadonlySet<string>>(() => sends.active.snapshot());
  const composerIds = useComposerSessions((state) => openJournalIds(state).join(SEPARATOR));

  useEffect(() => {
    let latest = 0;
    const refresh = (): void => {
      latest += 1;
      const run = latest;
      setActive(sends.active.snapshot());
      sends.journal.list().then(
        ({ entries: listed }) => {
          if (run !== latest) {
            return;
          }
          setEntries(listed);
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
    return recoveryPlan(entries, open).unsent.filter(({ uncertainSeen }) => !uncertainSeen);
  }, [entries, active, composerIds]);
};
