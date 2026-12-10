import type { DeliveryOutcome } from '@relay/client/react';
import { goneParentRelease } from './gone-parent-release';
import { releasedMailBy } from './released-threads';
import type { SendAttempt, SendContext } from './send-attempt';

export const releasedRetry = async (
  context: SendContext,
  attempt: SendAttempt,
  outcome: DeliveryOutcome,
): Promise<SendAttempt | null> => {
  if (outcome.kind !== 'rejected') {
    return null;
  }
  const { journal, log, releases, survivorReadMs } = context.services.sends;
  const release = await goneParentRelease(
    context.client,
    attempt.mail,
    outcome.error,
    survivorReadMs,
  );
  if (release === null) {
    return null;
  }
  const entry = await journal
    .releaseSending(attempt.id, attempt.messageIdHeader, release)
    .catch((error: unknown) => {
      log(`The send ${attempt.id} could not drop its deleted parent: ${String(error)}`);
      return null;
    });
  if (entry === null) {
    return null;
  }
  log(`The send ${attempt.id} replied to a deleted message and is sent again without it`);
  return {
    ...attempt,
    mail: releases.mail(releasedMailBy(release)(attempt.mail)),
    replied: entry.replied === null ? null : attempt.replied,
  };
};
