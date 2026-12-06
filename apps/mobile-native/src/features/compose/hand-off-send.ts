import { checkMailSender, dispatchMail, type DeliveryOutcome } from '@relay/client/react';
import type { SendAttempt, SendContext } from './send-attempt';
import { answerWithin, watchReply } from './send-watchdog';

export type HandOff =
  | { readonly kind: 'deferred' }
  | { readonly kind: 'stalled' }
  | {
      readonly kind: 'answered';
      readonly outcome: DeliveryOutcome;
      readonly late: Promise<DeliveryOutcome> | null;
    };

export const handOffSend = async (context: SendContext, attempt: SendAttempt): Promise<HandOff> => {
  const { client, services } = context;
  const { background, sendWatchdogMs } = services.sends;
  const refused = await answerWithin(
    checkMailSender(client, attempt.mail),
    sendWatchdogMs,
    (error): DeliveryOutcome => ({ kind: 'rejected', error }),
  );
  if (refused === 'stalled') {
    return { kind: 'stalled' };
  }
  if (refused !== null) {
    return { kind: 'answered', outcome: refused, late: null };
  }
  if (!background.mayHandOff()) {
    return { kind: 'deferred' };
  }
  const identity = { messageIdHeader: attempt.messageIdHeader };
  const sending = dispatchMail(client, attempt.mail, identity);
  const { outcome, late } = await watchReply(sending, sendWatchdogMs);
  return { kind: 'answered', outcome, late };
};
