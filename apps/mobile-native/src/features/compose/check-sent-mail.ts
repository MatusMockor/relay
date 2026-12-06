import type { SentLookup } from '@relay/shared';
import { appToasts } from '../../ui/toasts';
import { finishDelivered } from './finish-delivered';
import type { ExpectedAttempt, JournaledSend } from './journaled-send';
import { retireOpenCard } from './open-cards';
import type { CheckStatus } from './recovery-checks';
import type { SendContext } from './send-attempt';
import { resolvedCard } from './send-texts';
import { settleWithin } from './settle-within';

const UNKNOWN: SentLookup = { status: 'unknown' };

const lookUp = (context: SendContext, entry: JournaledSend): Promise<SentLookup> =>
  settleWithin(
    context.client.lookupSentMail({
      accountId: entry.draft.accountId,
      messageIdHeader: entry.messageIdHeader,
    }),
    context.services.sends.checks.lookupTimeoutMs,
    UNKNOWN,
  );

const resolveSent = async (
  context: SendContext,
  entry: JournaledSend,
  attempt: ExpectedAttempt,
): Promise<CheckStatus | null> => {
  const { journal, log } = context.services.sends;
  const delivered = await journal
    .transitionIf(entry.id, attempt, 'delivered')
    .catch((error: unknown) => {
      log(`The sent mail ${entry.id} could not be marked delivered: ${String(error)}`);
      return 'unsaved' as const;
    });
  if (delivered === 'unsaved') {
    retireOpenCard(entry.id);
    return 'confirmed';
  }
  if (!delivered) {
    return null;
  }
  retireOpenCard(entry.id);
  appToasts.show(resolvedCard(entry.subject));
  finishDelivered(context, entry.id).catch((error: unknown) => {
    log(`The sent mail ${entry.id} could not be finished: ${String(error)}`);
  });
  return null;
};

const markNotFound = async (
  context: SendContext,
  entry: JournaledSend,
  attempt: ExpectedAttempt,
): Promise<CheckStatus | null> => {
  if (attempt.state !== 'sending') {
    return 'not_found';
  }
  const { journal, log } = context.services.sends;
  const current = await journal
    .transitionIf(entry.id, attempt, 'uncertain')
    .catch((error: unknown) => {
      log(`The send ${entry.id} could not be marked uncertain: ${String(error)}`);
      return true;
    });
  return current ? 'not_found' : null;
};

const applyLookup = (
  context: SendContext,
  entry: JournaledSend,
  lookup: SentLookup,
): Promise<CheckStatus | null> => {
  const attempt = { messageIdHeader: entry.messageIdHeader, state: entry.state };
  if (lookup.status === 'sent') {
    return resolveSent(context, entry, attempt);
  }
  if (lookup.status === 'not_found') {
    return markNotFound(context, entry, attempt);
  }
  return Promise.resolve('unknown');
};

export const checkSentMail = async (context: SendContext, entry: JournaledSend): Promise<void> => {
  const { checks, log } = context.services.sends;
  const { id, messageIdHeader } = entry;
  if (!checks.begin(id, messageIdHeader)) {
    return;
  }
  const status = await lookUp(context, entry)
    .then((lookup) => applyLookup(context, entry, lookup))
    .catch((error: unknown): CheckStatus => {
      log(`The send ${id} could not be checked in Odoslané: ${String(error)}`);
      return 'unknown';
    });
  checks.finish(id, messageIdHeader, status);
};
