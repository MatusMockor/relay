import { isWithinWindow } from '@relay/agent-overview';
import type { AgentSourceSnapshot } from '@relay/shared/domain';

export const withLastKnownRuns = (
  previous: AgentSourceSnapshot | null,
  next: AgentSourceSnapshot,
): AgentSourceSnapshot => {
  if (next.status === 'ok' || next.status === 'notConfigured' || previous === null) {
    return next;
  }
  if (previous.runs.length === 0) {
    return next;
  }
  const { checkedAt } = previous;
  const now = new Date(next.checkedAt);
  const runs = previous.runs
    .filter((run) => isWithinWindow(run, now))
    .map((run) => ({ outdatedSince: checkedAt, ...run }));
  return { ...next, runs, checkedAt };
};
