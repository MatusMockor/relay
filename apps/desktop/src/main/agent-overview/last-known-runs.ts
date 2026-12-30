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
  return { ...next, runs: previous.runs, checkedAt: previous.checkedAt };
};
