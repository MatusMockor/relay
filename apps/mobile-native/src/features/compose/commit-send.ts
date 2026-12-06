import { describeError } from '@relay/client';
import { actionStartsOf } from '@relay/client/mobile';
import { afterDelivery, type DeliveryOutcome } from '@relay/client/react';
import { handOffSend } from './hand-off-send';
import type { ExpectedAttempt } from './journaled-send';
import { reconcileLateReply } from './late-reply';
import { persistDelivered } from './persist-delivered';
import type { SendAttempt, SendContext } from './send-attempt';
import { showRejected, showSent, showUncertain } from './send-cards';
import type { SendServices } from './send-services';

export type CommitResult = 'settled' | 'deferred';

type SentOutcome = Extract<DeliveryOutcome, { kind: 'sent' }>;

const actedAfterOf = async ({ journal }: SendServices, id: string): Promise<boolean> =>
  (await journal.read(id).catch(() => null))?.replied?.actedAfter ?? false;

const followUp = async (context: SendContext, attempt: SendAttempt, outcome: SentOutcome) => {
  const { sends } = context.services;
  const replied =
    attempt.replied === null
      ? null
      : { ...attempt.replied, actedAfter: await actedAfterOf(sends, attempt.id) };
  const threadId = attempt.replied?.id ?? null;
  const result = await sends.followUps.run(attempt.id, context.client, threadId, () =>
    afterDelivery(context.client, context.queryClient, outcome, replied),
  );
  if (result !== 'done') {
    return;
  }
  const delivered: ExpectedAttempt = {
    messageIdHeader: attempt.messageIdHeader,
    state: 'delivered',
  };
  await sends.journal.removeIf(attempt.id, delivered).catch((error: unknown) => {
    sends.log(`The delivered send ${attempt.id} could not be removed: ${String(error)}`);
  });
};

const finishSent = async (context: SendContext, attempt: SendAttempt, outcome: SentOutcome) => {
  if (await persistDelivered(context.services.sends, attempt)) {
    await followUp(context, attempt, outcome);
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

export const commitSend = async (
  context: SendContext,
  attempt: SendAttempt,
): Promise<CommitResult> => {
  const { sends } = context.services;
  if (!sends.background.mayHandOff()) {
    return 'deferred';
  }
  if (!(await startSending(context, attempt))) {
    return 'settled';
  }
  const handOff = await handOffSend(context, attempt);
  if (handOff.kind === 'deferred') {
    return (await backToPending(sends, attempt, 'background deadline')) ? 'deferred' : 'settled';
  }
  if (handOff.kind === 'stalled') {
    await backToPending(sends, attempt, 'no answer to the account check');
    return 'settled';
  }
  if (handOff.outcome.kind === 'sent') {
    await finishSent(context, attempt, handOff.outcome);
    return 'settled';
  }
  await finishUnsent(context, attempt, handOff.outcome);
  if (handOff.late !== null) {
    reconcileLateReply(context, attempt, handOff.late);
  }
  return 'settled';
};
