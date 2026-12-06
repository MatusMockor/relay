import { checkSentMail } from './check-sent-mail';
import { openJournalIds, useComposerSessions } from './composer-sessions';
import { finishDelivered } from './finish-delivered';
import { recoveryPlan } from './journal-recovery';
import type { SendContext } from './send-attempt';

export const busyJournalIds = (context: SendContext): ReadonlySet<string> => {
  const { active } = context.services.sends;
  return new Set([...active.snapshot(), ...openJournalIds(useComposerSessions.getState())]);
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
  const results = await Promise.allSettled(
    plan.check.map((entry) => checkSentMail(context, entry)),
  );
  results.forEach((result) => {
    if (result.status === 'fulfilled') {
      return;
    }
    failed(result.reason);
  });
};
