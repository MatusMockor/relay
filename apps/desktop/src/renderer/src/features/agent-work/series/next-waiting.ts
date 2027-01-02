import { type AgentRun, type AgentWorkRef, sameAgentWork } from '@relay/shared';
import { listOrigin, showRun } from './show-run';
import { itemOfWork, nextInSeries, previousInSeries, useSeriesStore } from './series-store';

export type WaitingStep = 1 | -1;

const isOf =
  (work: AgentWorkRef) =>
  (run: AgentRun): boolean =>
    run.work !== null && sameAgentWork(run.work, work);

export const othersWaiting = (
  waiting: readonly AgentRun[],
  work: AgentWorkRef,
): readonly AgentRun[] => {
  const index = waiting.findIndex(isOf(work));
  return index < 0 ? waiting : [...waiting.slice(index + 1), ...waiting.slice(0, index)];
};

const isInSeries = (work: AgentWorkRef): boolean => {
  const { series } = useSeriesStore.getState();
  return series?.finished === false && itemOfWork(work) !== null;
};

export const stepWaiting = (work: AgentWorkRef, step: WaitingStep): void => {
  if (isInSeries(work)) {
    (step === 1 ? nextInSeries : previousInSeries)();
    return;
  }
  const others = othersWaiting(useSeriesStore.getState().known?.waiting ?? [], work);
  const run = step === 1 ? others[0] : others.at(-1);
  if (run !== undefined) {
    showRun(run, listOrigin());
  }
};
