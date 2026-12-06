import type { DeliveryOutcome } from '@relay/client/react';
import { appToasts } from '../../ui/toasts';
import { finishDelivered } from './finish-delivered';
import type { JournalState } from './journaled-send';
import { retireOpenCard } from './open-cards';
import type { SendAttempt, SendContext } from './send-attempt';
import { showRejected } from './send-cards';
import type { SendServices } from './send-services';
import { resolvedCard } from './send-texts';

const RELEASED_STATES: readonly JournalState[] = ['uncertain', 'sending'];

type LateWrite = 'moved' | 'stale' | 'failed';

const settleAttempt = async (
  context: SendContext,
  attempt: SendAttempt,
  state: JournalState,
): Promise<LateWrite> => {
  const { journal, log } = context.services.sends;
  for (const expected of RELEASED_STATES) {
    const write = await journal
      .transitionIf(
        attempt.id,
        { messageIdHeader: attempt.messageIdHeader, state: expected },
        state,
      )
      .then(
        (moved): LateWrite | null => (moved ? 'moved' : null),
        (error: unknown): LateWrite => {
          log(`The late reply for ${attempt.id} could not be written: ${String(error)}`);
          return 'failed';
        },
      );
    if (write !== null) {
      return write;
    }
  }
  return 'stale';
};

const keepConfirmed = ({ checks, log }: SendServices, attempt: SendAttempt): void => {
  log(`The late confirmed send ${attempt.id} stays unwritten and is kept as confirmed`);
  checks.confirm(attempt.id, attempt.messageIdHeader);
  retireOpenCard(attempt.id);
  appToasts.show(resolvedCard(attempt.subject));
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
  const write = await settleAttempt(
    context,
    attempt,
    outcome.kind === 'sent' ? 'delivered' : 'failed',
  );
  if (write === 'stale') {
    sends.log(`The late reply for ${attempt.id} no longer matches its journal entry`);
    return;
  }
  if (write === 'failed') {
    if (outcome.kind === 'sent') {
      keepConfirmed(sends, attempt);
    }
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
