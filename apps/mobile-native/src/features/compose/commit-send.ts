import { describeError } from '@relay/client';
import { actionStartsOf } from '@relay/client/mobile';
import { afterDelivery, deliverMail, type DeliveryOutcome } from '@relay/client/react';
import type { SendAttempt, SendContext } from './send-attempt';
import { showRejected, showSent, showUncertain } from './send-cards';
import type { SendServices } from './send-services';

type SentOutcome = Extract<DeliveryOutcome, { kind: 'sent' }>;

const writeDelivered = async ({ journal, log }: SendServices, id: string): Promise<void> => {
  for (const attempt of [1, 2]) {
    try {
      await journal.transition(id, 'delivered');
      return;
    } catch (error) {
      log(`Writing the delivered send ${id} failed (attempt ${String(attempt)}): ${String(error)}`);
    }
  }
};

const actedAfterOf = async ({ journal }: SendServices, id: string): Promise<boolean> =>
  (await journal.read(id).catch(() => null))?.replied?.actedAfter ?? false;

const finishSent = async (
  context: SendContext,
  attempt: SendAttempt,
  outcome: SentOutcome,
): Promise<void> => {
  const { sends } = context.services;
  await writeDelivered(sends, attempt.id);
  const replied =
    attempt.replied === null
      ? null
      : { ...attempt.replied, actedAfter: await actedAfterOf(sends, attempt.id) };
  const threadId = attempt.replied?.id ?? null;
  const result = await sends.followUps.run(attempt.id, context.client, threadId, () =>
    afterDelivery(context.client, context.queryClient, outcome, replied),
  );
  if (result === 'done') {
    await sends.journal.remove(attempt.id).catch((error: unknown) => {
      sends.log(`The delivered send ${attempt.id} could not be removed: ${String(error)}`);
    });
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

export const commitSend = async (context: SendContext, attempt: SendAttempt): Promise<void> => {
  const { sends } = context.services;
  const { journal, log } = sends;
  if (!(await startSending(context, attempt))) {
    return;
  }
  const identity = { messageIdHeader: attempt.messageIdHeader };
  const outcome = await deliverMail(context.client, attempt.mail, identity);
  if (outcome.kind === 'sent') {
    await finishSent(context, attempt, outcome);
    return;
  }
  const state = outcome.kind === 'rejected' ? 'failed' : 'uncertain';
  const reason = outcome.kind === 'rejected' ? describeError(outcome.error) : null;
  await journal.transition(attempt.id, state, reason).catch((error: unknown) => {
    log(`The ${state} send ${attempt.id} could not be written: ${String(error)}`);
  });
  if (outcome.kind === 'rejected') {
    showRejected(sends, attempt, outcome.error);
    return;
  }
  showUncertain(sends, attempt);
};
