import { useEffect } from 'react';
import { useAppContext } from '../../data/hooks/services-context';
import { openAgentWorkOf } from '../../state/folders';
import { useUiStore } from '../../state/ui-store';
import { checkPostponedRuns } from '../agents/postponed/postponed-store';
import { noteReading } from './news/last-check-store';
import { checkSeenRuns } from './seen-runs-store';
import { ShownWorkKeeper } from './ShownWorkKeeper';
import { useNextAgents } from './use-next-sources';

export function SeenRunsKeeper() {
  const { now } = useAppContext();
  const { overview } = useNextAgents();
  const work = useUiStore(({ folder }) => openAgentWorkOf(folder));
  useEffect(() => {
    const at = now?.() ?? new Date();
    checkSeenRuns(overview);
    checkPostponedRuns(overview, at);
    noteReading(overview, at);
  }, [now, overview]);
  return work === null ? null : <ShownWorkKeeper work={work} overview={overview} />;
}
