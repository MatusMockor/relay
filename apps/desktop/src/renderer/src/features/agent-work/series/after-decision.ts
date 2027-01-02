import type { AgentWorkDetail, AgentWorkRef } from '@relay/shared';
import { workSlot } from '../live/work-store';
import type { OpenedWork } from '../work-context';
import { itemOfWork, nextInSeries, solveItem, useSeriesStore } from './series-store';
import { canLeaveByItself, isShown, openRequestsOf } from './work-waiting';

export const MOVE_WITHIN_MS = 5_000;

const isCurrent = (key: string): boolean => {
  const { series } = useSeriesStore.getState();
  return series !== null && series.current === key && !series.finished;
};

const hasMore = (work: AgentWorkRef, detail: AgentWorkDetail | null, decidedId: string): boolean =>
  detail !== null && openRequestsOf(work, detail).some((requestId) => requestId !== decidedId);

export const moveAfterDecision = async (
  { work, watcher }: OpenedWork,
  requestId: string,
): Promise<void> => {
  const item = itemOfWork(work);
  if (item === null) {
    return;
  }
  const { key, sending } = item;
  if (!isShown(work)) {
    if (sending === requestId) {
      solveItem(key);
    }
    return;
  }
  if (hasMore(work, workSlot(work).read().detail, requestId)) {
    return;
  }
  const confirmedAt = performance.now();
  const detail = await watcher.reread();
  if (hasMore(work, detail, requestId)) {
    return;
  }
  solveItem(key);
  const inTime = performance.now() - confirmedAt < MOVE_WITHIN_MS;
  if (detail !== null && inTime && isCurrent(key) && canLeaveByItself(work)) {
    nextInSeries();
  }
};
