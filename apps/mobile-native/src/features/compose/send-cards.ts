import { describeError } from '@relay/client';
import { appToasts } from '../../ui/toasts';
import { openSendOf } from './reopen-in-composer';
import type { SendAttempt } from './send-attempt';
import type { SendServices } from './send-services';
import { FAILURE_CARD_MS, failedCard, OPEN_LABEL, SENT_CARD, UNCERTAIN_CARD } from './send-texts';

const openAction = (sends: SendServices, attempt: SendAttempt, about: string, warn: boolean) => ({
  label: OPEN_LABEL,
  about,
  run: () => {
    void openSendOf(sends, { id: attempt.id, mail: attempt.mail, warn });
  },
});

export const showSent = (): void => {
  appToasts.show(SENT_CARD);
};

export const showRejected = (sends: SendServices, attempt: SendAttempt, error: unknown): void => {
  const message = failedCard(describeError(error));
  appToasts.show(message, {
    durationMs: FAILURE_CARD_MS,
    action: openAction(sends, attempt, `${message}, ${attempt.subject}`, attempt.warn),
  });
};

export const showUncertain = (sends: SendServices, attempt: SendAttempt): void => {
  appToasts.show(UNCERTAIN_CARD, {
    durationMs: FAILURE_CARD_MS,
    action: openAction(sends, attempt, `${UNCERTAIN_CARD}, ${attempt.subject}`, true),
  });
};
