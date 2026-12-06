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
  const { entries } = await journal.list();
  const plan = recoveryPlan(entries, busyJournalIds(context));
  const steps = [
    ...plan.finish.map(({ id }) => finishDelivered(context, id)),
    ...plan.check.map((entry) => checkSentMail(context, entry)),
  ];
  const results = await Promise.allSettled(steps);
  results.forEach((result) => {
    if (result.status === 'fulfilled') {
      return;
    }
    log(`A send could not be recovered: ${String(result.reason)}`);
  });
};
