import type { DeliveryOutcome } from '@relay/client/react';
import { appToasts } from '../../ui/toasts';
import { finishDelivered } from './finish-delivered';
import type { JournalState } from './journaled-send';
import { retireOpenCard } from './open-cards';
import type { SendAttempt, SendContext } from './send-attempt';
import { showRejected } from './send-cards';
import { resolvedCard } from './send-texts';

const RELEASED_STATES: readonly JournalState[] = ['uncertain', 'sending'];

const settleAttempt = async (
  context: SendContext,
  attempt: SendAttempt,
  state: JournalState,
): Promise<boolean> => {
  const { journal, log } = context.services.sends;
  for (const expected of RELEASED_STATES) {
    const moved = await journal
      .transitionIf(
        attempt.id,
        { messageIdHeader: attempt.messageIdHeader, state: expected },
        state,
      )
      .catch((error: unknown) => {
        log(`The late reply for ${attempt.id} could not be written: ${String(error)}`);
        return false;
      });
    if (moved) {
      return true;
    }
  }
  return false;
};

const applyLateReply = async (
  context: SendContext,
  attempt: SendAttempt,
  outcome: DeliveryOutcome,
): Promise<void> => {
  if (outcome.kind === 'uncertain') {
    return;
  }
  const { sends } = context.services;
  const state = outcome.kind === 'sent' ? 'delivered' : 'failed';
  if (!(await settleAttempt(context, attempt, state))) {
    sends.log(`The late reply for ${attempt.id} no longer matches its journal entry`);
    return;
  }
  retireOpenCard(attempt.id);
  if (outcome.kind === 'rejected') {
    showRejected(sends, attempt, outcome.error);
    return;
  }
  appToasts.show(resolvedCard(attempt.subject));
  await finishDelivered(context, attempt.id);
};

export const reconcileLateReply = (
  context: SendContext,
  attempt: SendAttempt,
  late: Promise<DeliveryOutcome>,
): void => {
  void late
    .then((outcome) => applyLateReply(context, attempt, outcome))
    .catch((error: unknown) => {
      context.services.sends.log(`The late reply for ${attempt.id} failed: ${String(error)}`);
    });
};
