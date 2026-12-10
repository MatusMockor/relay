import type { OutgoingMail } from '@relay/client/mobile';
import { rootNavigation } from '../../navigation/root-navigation';
import { appToasts } from '../../ui/toasts';
import { reopenComposedMail } from './composer-navigation';
import { sessionIdOfJournal, useComposerSessions } from './composer-sessions';
import { basisOfEntry, type JournaledSend, type ReopenBasis } from './journaled-send';
import { mailOfEntry, warnsOf } from './journal-mail';
import type { ReopenOutcome } from './journal-reopen';
import { retireOpenCard } from './open-cards';
import type { SendAttempt } from './send-attempt';
import type { SendServices } from './send-services';
import { OPEN_FAILED, OPEN_STALE, SAVE_FAILED } from './send-texts';

export interface ReopenRequest {
  readonly id: string;
  readonly basis: ReopenBasis;
  readonly warn: boolean;
  readonly adjust?: (mail: OutgoingMail) => OutgoingMail;
}

export type UndoneAttempt = Pick<SendAttempt, 'id' | 'messageIdHeader' | 'warn'>;

const opening = new Set<string>();

const outcomeOf = (sends: SendServices, { id, basis }: ReopenRequest) =>
  sends.journal.reopen(id, basis).catch((error: unknown) => {
    sends.log(`The send ${id} could not be read to reopen it: ${String(error)}`);
    return null;
  });

const openComposer = (
  sends: SendServices,
  request: ReopenRequest,
  entry: JournaledSend,
  notice: string | null,
) => {
  const read = mailOfEntry(entry);
  const mail = sends.releases.mail(request.adjust?.(read) ?? read);
  const warn = request.warn || warnsOf(entry);
  const sessionId = useComposerSessions
    .getState()
    .reopen(mail, { notice, journalId: request.id, warn, basis: request.basis });
  if (rootNavigation.isReady()) {
    reopenComposedMail(rootNavigation, mail, sessionId);
  }
};

const applyOutcome = (
  sends: SendServices,
  request: ReopenRequest,
  outcome: ReopenOutcome | null,
): void => {
  retireOpenCard(request.id);
  if (outcome === null) {
    appToasts.show(OPEN_FAILED);
    return;
  }
  if (outcome.kind === 'stale') {
    sends.log(`The send ${request.id} changed before it could be reopened`);
    appToasts.show(OPEN_STALE);
    return;
  }
  if (outcome.kind === 'unsaved') {
    sends.log(`The send ${request.id} could not be reopened: ${String(outcome.error)}`);
    openComposer(sends, request, outcome.entry, SAVE_FAILED);
    return;
  }
  openComposer(sends, request, outcome.entry, null);
};

export const reopenJournaled = async (
  sends: SendServices,
  request: ReopenRequest,
): Promise<void> => {
  if (opening.has(request.id) || sessionIdOfJournal(request.id) !== null) {
    return;
  }
  opening.add(request.id);
  sends.active.add(request.id);
  try {
    applyOutcome(sends, request, await outcomeOf(sends, request));
  } finally {
    opening.delete(request.id);
    sends.active.delete(request.id);
  }
};

export const reopenInComposer = (sends: SendServices, attempt: UndoneAttempt): Promise<void> =>
  reopenJournaled(sends, {
    id: attempt.id,
    basis: { messageIdHeader: attempt.messageIdHeader, states: ['pending'] },
    warn: attempt.warn,
  });

export const openJournalEntry = (sends: SendServices, entry: JournaledSend): Promise<void> =>
  reopenJournaled(sends, { id: entry.id, basis: basisOfEntry(entry), warn: false });
