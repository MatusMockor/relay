import { type AgentOverview, type AgentWorkRef, sameAgentWork } from '@relay/shared';
import { useEffect } from 'react';
import { useAppContext } from '../../data/hooks/services-context';
import { isCurrent } from '../agent-work/live/work-state';
import { useWork } from '../agent-work/live/work-store';
import { usePageVisible } from '../agents/use-page-visible';
import { isSeen } from './seen-runs';
import { markRunOpened, useSeenRuns } from './seen-runs-store';

export interface ShownWorkKeeperProps {
  readonly work: AgentWorkRef;
  readonly overview: AgentOverview;
}

export function ShownWorkKeeper({ work, overview }: ShownWorkKeeperProps) {
  const { now } = useAppContext();
  const state = useWork(work);
  const seen = useSeenRuns();
  const isShown = usePageVisible() && state.detail !== null && isCurrent(state);
  useEffect(() => {
    if (!isShown) {
      return;
    }
    overview
      .flatMap(({ runs }) => runs)
      .filter((run) => run.state === 'done' && run.work !== null && sameAgentWork(run.work, work))
      .filter((run) => !isSeen(seen, run))
      .forEach((run) => {
        markRunOpened(run, now?.() ?? new Date());
      });
  }, [isShown, now, overview, seen, work]);
  return null;
}
