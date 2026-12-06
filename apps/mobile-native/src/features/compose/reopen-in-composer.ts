import type { OutgoingMail } from '@relay/client/mobile';
import { rootNavigation } from '../../navigation/root-navigation';
import { reopenComposedMail } from './composer-navigation';
import { sessionIdOfJournal, useComposerSessions } from './composer-sessions';
import type { JournaledSend } from './journaled-send';
import { mailOfEntry, warnsOf } from './journal-mail';
import type { SendServices } from './send-services';
import { SAVE_FAILED } from './send-texts';

export interface ReopenTarget {
  readonly id: string;
  readonly mail: OutgoingMail;
  readonly warn: boolean;
}

export const targetOfEntry = (entry: JournaledSend): ReopenTarget => ({
  id: entry.id,
  mail: mailOfEntry(entry),
  warn: warnsOf(entry),
});

const opening = new Set<string>();

const reopenedNotice = (sends: SendServices, target: ReopenTarget): Promise<string | null> =>
  sends.journal.reopen(target.id).then(
    () => null,
    (error: unknown) => {
      sends.log(`The send ${target.id} could not be reopened: ${String(error)}`);
      return SAVE_FAILED;
    },
  );

export const reopenInComposer = async (
  sends: SendServices,
  target: ReopenTarget,
): Promise<void> => {
  if (opening.has(target.id) || sessionIdOfJournal(target.id) !== null) {
    return;
  }
  opening.add(target.id);
  sends.active.add(target.id);
  try {
    const notice = await reopenedNotice(sends, target);
    const sessionId = useComposerSessions
      .getState()
      .reopen(target.mail, { notice, journalId: target.id, warn: target.warn });
    if (rootNavigation.isReady()) {
      reopenComposedMail(rootNavigation, target.mail, sessionId);
    }
  } finally {
    opening.delete(target.id);
    sends.active.delete(target.id);
  }
};

export const openJournalEntry = (sends: SendServices, entry: JournaledSend): Promise<void> =>
  reopenInComposer(sends, targetOfEntry(entry));

export const openSendOf = async (sends: SendServices, fallback: ReopenTarget): Promise<void> => {
  const entry = await sends.journal.read(fallback.id).catch(() => null);
  const target = entry === null ? fallback : targetOfEntry(entry);
  await reopenInComposer(sends, { ...target, warn: target.warn || fallback.warn });
};
