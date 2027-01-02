import type { SourceWorkDetail } from '../../work/agent-work-source';

export interface WorkPace {
  readonly workingMs: number;
  readonly idleMs: number;
  readonly completeMs: number;
  readonly retryMs: number;
  readonly longestRetryMs: number;
}

export const DEFAULT_WORK_PACE: WorkPace = {
  workingMs: 2_500,
  idleMs: 8_000,
  completeMs: 60_000,
  retryMs: 1_000,
  longestRetryMs: 30_000,
};

export const paceAfter = ({ working }: SourceWorkDetail, pace: WorkPace): number =>
  working ? pace.workingMs : pace.idleMs;

export const paceAfterFailures = (failures: number, pace: WorkPace): number =>
  Math.min(pace.retryMs * 2 ** (failures - 1), pace.longestRetryMs);
