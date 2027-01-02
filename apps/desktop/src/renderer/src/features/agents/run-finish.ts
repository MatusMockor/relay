import type { AgentRun, AgentSourceKind } from '@relay/shared';

export const FINISH_DRIFT_MS = 5 * 60_000;

const HAS_EXACT_FINISH: Readonly<Record<AgentSourceKind, boolean>> = {
  t3: false,
  hermes: false,
  paperclip: true,
};

export interface KnownFinish {
  readonly finishedAt: string;
  readonly checkedAt: string;
}

export const endedAgain = (known: KnownFinish, run: AgentRun): boolean => {
  const finishedAt = Date.parse(run.updatedAt);
  return (
    finishedAt > Date.parse(known.finishedAt) &&
    (HAS_EXACT_FINISH[run.source] || finishedAt > Date.parse(known.checkedAt) + FINISH_DRIFT_MS)
  );
};

export const isOutcomePending = (known: KnownFinish, run: AgentRun): boolean =>
  run.state === 'done' && run.ending === 'idle' && !endedAgain(known, run);
