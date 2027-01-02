import { useEffect, useMemo } from 'react';
import { useAgentOverviewQuery, useVisibleAgentClient } from '../../agents/use-agent-overview';
import { useVisibleAgentSources } from '../../agents/use-visible-overview';
import { useWaitingRuns } from '../../agents/use-waiting-runs';
import type { KnownWork } from './known-work';
import { observeWork } from './series-store';

export const useKnownWork = (): KnownWork | null => {
  const { data: overview } = useAgentOverviewQuery(useVisibleAgentClient());
  const sources = useVisibleAgentSources();
  const waiting = useWaitingRuns();
  const known = useMemo(
    () => (overview === undefined || sources === null ? null : { overview, sources, waiting }),
    [overview, sources, waiting],
  );
  useEffect(() => {
    observeWork(known);
  }, [known]);
  return known;
};
