import { describeError } from '@relay/client';
import { actionStartsOf } from '@relay/client/mobile';
import { afterDelivery, deliverMail, type DeliveryOutcome } from '@relay/client/react';
import { persistDelivered } from './persist-delivered';
import type { SendAttempt, SendContext } from './send-attempt';
import { showRejected, showSent, showUncertain } from './send-cards';
import type { SendServices } from './send-services';
import { deliverWithin } from './send-watchdog';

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
  await sends.journal.remove(attempt.id).catch((error: unknown) => {
    sends.log(`The delivered send ${attempt.id} could not be removed: ${String(error)}`);
  });
};

const finishSent = async (context: SendContext, attempt: SendAttempt, outcome: SentOutcome) => {
  if (await persistDelivered(context.services.sends, attempt.id)) {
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

const backToPending = async ({ journal, log }: SendServices, attempt: SendAttempt) => {
  log(`The send ${attempt.id} missed the background deadline and waits for the app`);
  const sending = { messageIdHeader: attempt.messageIdHeader, state: 'sending' as const };
  await journal.transitionIf(attempt.id, sending, 'pending').catch((error: unknown) => {
    log(`The send ${attempt.id} could not be written back as pending: ${String(error)}`);
  });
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
  if (!sends.background.mayHandOff()) {
    await backToPending(sends, attempt);
    return 'deferred';
  }
  const identity = { messageIdHeader: attempt.messageIdHeader };
  const delivery = deliverMail(context.client, attempt.mail, identity);
  const outcome = await deliverWithin(delivery, sends.sendWatchdogMs);
  if (outcome.kind === 'sent') {
    await finishSent(context, attempt, outcome);
    return 'settled';
  }
  await finishUnsent(context, attempt, outcome);
  return 'settled';
};
