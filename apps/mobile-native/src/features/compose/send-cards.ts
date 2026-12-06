import { errorCopyOf } from '@relay/client/mobile';
import { appToasts } from '../../ui/toasts';
import type { JournalState } from './journaled-send';
import { openCardKey } from './open-cards';
import { reopenJournaled } from './reopen-in-composer';
import type { SendAttempt } from './send-attempt';
import type { SendServices } from './send-services';
import { FAILURE_CARD_MS, failedCard, OPEN_LABEL, SENT_CARD, UNCERTAIN_CARD } from './send-texts';

const showOpenCard = (
  sends: SendServices,
  attempt: SendAttempt,
  message: string,
  states: readonly JournalState[],
  warn: boolean,
): void => {
  const basis = { messageIdHeader: attempt.messageIdHeader, states };
  appToasts.show(message, {
    durationMs: FAILURE_CARD_MS,
    key: openCardKey(attempt.id),
    action: {
      label: OPEN_LABEL,
      about: `${message}, ${attempt.subject}`,
      run: () => {
        void reopenJournaled(sends, { id: attempt.id, basis, warn });
      },
    },
  });
};

export const showSent = (): void => {
  appToasts.show(SENT_CARD);
};

export const showRejected = (sends: SendServices, attempt: SendAttempt, error: unknown): void => {
  sends.log(`The send ${attempt.id} was rejected: ${String(error)}`);
  const message = failedCard(errorCopyOf(error));
  showOpenCard(sends, attempt, message, ['failed', 'sending'], attempt.warn);
};

export const showUncertain = (sends: SendServices, attempt: SendAttempt): void => {
  showOpenCard(sends, attempt, UNCERTAIN_CARD, ['uncertain', 'sending'], true);
};
