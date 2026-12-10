import { describeError } from '@relay/client';
import { actionStartsOf } from '@relay/client/mobile';
import type { DeliveryOutcome } from '@relay/client/react';
import { handOffSend } from './hand-off-send';
import { reconcileLateReply } from './late-reply';
import { persistDelivered } from './persist-delivered';
import { releasedRetry } from './released-retry';
import type { SendAttempt, SendContext } from './send-attempt';
import { showRejected, showSent, showUncertain } from './send-cards';
import type { SendServices } from './send-services';
import { followUpSent } from './sent-follow-up';

export type CommitResult =
  | { readonly kind: 'settled' }
  | { readonly kind: 'deferred'; readonly attempt: SendAttempt };

const SETTLED: CommitResult = { kind: 'settled' };

type SentOutcome = Extract<DeliveryOutcome, { kind: 'sent' }>;

const finishSent = async (context: SendContext, attempt: SendAttempt, outcome: SentOutcome) => {
  if (await persistDelivered(context.services.sends, attempt)) {
    await followUpSent(context, attempt, outcome);
  }
  showSent();
};

const actedSinceSnapshot = ({ client }: SendContext, { replied }: SendAttempt): boolean =>
  replied !== null && actionStartsOf(client, replied.id) !== replied.actionStarts;

const startSending = async (context: SendContext, attempt: SendAttempt): Promise<boolean> => {
  const { journal, log } = context.services.sends;
  const acted = actedSinceSnapshot(context, attempt);
  const started = await journal
    .beginSending(attempt.id, attempt.messageIdHeader, acted)
    .catch((error: unknown) => {
      log(`The send ${attempt.id} stays unsent, its sending state failed: ${String(error)}`);
      return null;
    });
  if (started === false) {
    log(`The send ${attempt.id} is no longer pending, so it was not sent`);
  }
  return started === true;
};

const backToPending = async (
  { journal, log, checks }: SendServices,
  attempt: SendAttempt,
  reason: string,
): Promise<boolean> => {
  log(`The send ${attempt.id} was not handed to the core (${reason}) and is pending again`);
  const { id, messageIdHeader } = attempt;
  const pending = await journal
    .transitionIf(id, { messageIdHeader, state: 'sending' }, 'pending')
    .catch((error: unknown) => {
      log(`The send ${id} could not be written back as pending: ${String(error)}`);
      return false;
    });
  if (pending || !checks.begin(id, messageIdHeader)) {
    return pending;
  }
  checks.finish(id, messageIdHeader, 'unknown');
  return false;
};

const finishUnsent = async (
  context: SendContext,
  attempt: SendAttempt,
  outcome: DeliveryOutcome,
) => {
  const { sends } = context.services;
  const state = outcome.kind === 'rejected' ? 'failed' : 'uncertain';
  const reason = outcome.kind === 'rejected' ? describeError(outcome.error) : null;
  await sends.journal.transition(attempt.id, state, reason).catch((error: unknown) => {
    sends.log(`The ${state} send ${attempt.id} could not be written: ${String(error)}`);
  });
  if (outcome.kind === 'rejected') {
    showRejected(sends, attempt, outcome.error);
    return;
  }
  showUncertain(sends, attempt);
};

const sendClaimed = async (context: SendContext, attempt: SendAttempt): Promise<CommitResult> => {
  const { sends } = context.services;
  const handOff = await handOffSend(context, attempt);
  if (handOff.kind === 'deferred') {
    const pending = await backToPending(sends, attempt, 'background deadline');
    return pending ? { kind: 'deferred', attempt } : SETTLED;
  }
  if (handOff.kind === 'stalled') {
    await backToPending(sends, attempt, 'no answer to the account check');
    return SETTLED;
  }
  if (handOff.outcome.kind === 'sent') {
    await finishSent(context, attempt, handOff.outcome);
    return SETTLED;
  }
  const retried = await releasedRetry(context, attempt, handOff.outcome);
  if (retried !== null) {
    return sendClaimed(context, retried);
  }
  await finishUnsent(context, attempt, handOff.outcome);
  if (handOff.late !== null) {
    reconcileLateReply(context, attempt, handOff.late);
  }
  return SETTLED;
};

export const commitSend = async (
  context: SendContext,
  attempt: SendAttempt,
): Promise<CommitResult> => {
  if (!context.services.sends.background.mayHandOff()) {
    return { kind: 'deferred', attempt };
  }
  if (!(await startSending(context, attempt))) {
    return SETTLED;
  }
  return sendClaimed(context, attempt);
};
