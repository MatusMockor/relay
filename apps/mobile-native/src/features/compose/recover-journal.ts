import { checkSentMail } from './check-sent-mail';
import { openJournalIds, useComposerSessions } from './composer-sessions';
import { finishDelivered } from './finish-delivered';
import { recoveryPlan } from './journal-recovery';
import type { JournaledSend } from './journaled-send';
import { statusIn } from './recovery-checks';
import { retryDelivered } from './retry-delivered';
import type { SendContext } from './send-attempt';

export const busyJournalIds = (context: SendContext): ReadonlySet<string> => {
  const { active } = context.services.sends;
  return new Set([...active.snapshot(), ...openJournalIds(useComposerSessions.getState())]);
};

const resolveCheck = async (context: SendContext, entry: JournaledSend): Promise<void> => {
  const answers = context.services.sends.checks.snapshot();
  if (statusIn(answers, entry.id, entry.messageIdHeader) === 'confirmed') {
    await retryDelivered(context, entry);
    return;
  }
  await checkSentMail(context, entry);
};

export const recoverJournal = async (context: SendContext): Promise<void> => {
  const { journal, log } = context.services.sends;
  const failed = (error: unknown): void => {
    log(`A send could not be recovered: ${String(error)}`);
  };
  const { entries } = await journal.list();
  const plan = recoveryPlan(entries, busyJournalIds(context));
  plan.finish.forEach(({ id }) => {
    finishDelivered(context, id).catch(failed);
  });
  const results = await Promise.allSettled(plan.check.map((entry) => resolveCheck(context, entry)));
  results.forEach((result) => {
    if (result.status === 'fulfilled') {
      return;
    }
    failed(result.reason);
  });
};
