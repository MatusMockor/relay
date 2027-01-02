import { type AgentOverview, type AgentWorkRef, sameAgentWork } from '@relay/shared';
import { useEffect } from 'react';
import { useAppContext } from '../../data/hooks/services-context';
import { useUiStore } from '../../state/ui-store';
import { isCurrent } from '../agent-work/live/work-state';
import { useEndWasShown, useWork } from '../agent-work/live/work-store';
import { usePageVisible } from '../agents/use-page-visible';
import { isSeen } from './seen-runs';
import { markRunOpened, useSeenRuns } from './seen-runs-store';
import { showsFinish } from './shown-finish';

export interface ShownWorkKeeperProps {
  readonly work: AgentWorkRef;
  readonly overview: AgentOverview;
}

export function ShownWorkKeeper({ work, overview }: ShownWorkKeeperProps) {
  const { now } = useAppContext();
  const state = useWork(work);
  const seen = useSeenRuns();
  const isVisible = usePageVisible();
  const isCovered = useUiStore(({ workDocument }) => workDocument !== null);
  const endShown = useEndWasShown(work);
  const isShown = isVisible && !isCovered && endShown && isCurrent(state);
  const shown = isShown ? state.detail : null;
  useEffect(() => {
    if (shown === null) {
      return;
    }
    overview
      .flatMap(({ runs }) => runs)
      .filter((run) => run.work !== null && sameAgentWork(run.work, work))
      .filter((run) => showsFinish(shown, run))
      .filter((run) => !isSeen(seen, run))
      .forEach((run) => {
        markRunOpened(run, now?.() ?? new Date());
      });
  }, [now, overview, seen, shown, work]);
  return null;
}
