import type { SentLookup } from '@relay/shared';
import { appToasts } from '../../ui/toasts';
import { finishDelivered } from './finish-delivered';
import type { ExpectedAttempt, JournaledSend } from './journaled-send';
import type { CheckStatus } from './recovery-checks';
import type { SendContext } from './send-attempt';
import { resolvedCard } from './send-texts';

const UNKNOWN: SentLookup = { status: 'unknown' };

const lookUp = (context: SendContext, entry: JournaledSend): Promise<SentLookup> =>
  context.client
    .lookupSentMail({ accountId: entry.draft.accountId, messageIdHeader: entry.messageIdHeader })
    .catch(() => UNKNOWN);

const resolveSent = async (
  context: SendContext,
  entry: JournaledSend,
  attempt: ExpectedAttempt,
): Promise<CheckStatus | null> => {
  if (!(await context.services.sends.journal.transitionIf(entry.id, attempt, 'delivered'))) {
    return null;
  }
  appToasts.show(resolvedCard(entry.subject));
  await finishDelivered(context, entry.id);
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
  const marked = await context.services.sends.journal.transitionIf(entry.id, attempt, 'uncertain');
  return marked ? 'not_found' : null;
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
    .catch((error: unknown) => {
      log(`The send ${id} could not be checked in Odoslané: ${String(error)}`);
      return null;
    });
  checks.finish(id, messageIdHeader, status);
};
