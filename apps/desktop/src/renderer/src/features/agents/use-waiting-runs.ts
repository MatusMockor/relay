import type { AgentOverview, AgentRun } from '@relay/shared';
import { useMemo } from 'react';
import { isOutdated } from './outdated-runs';
import { type RunKeys, usePostponedKeys } from './postponed/use-postponed';
import { runKeyOf } from './run-key';
import { runsInState } from './run-order';
import { useAgentOverviewQuery, useVisibleAgentClient } from './use-agent-overview';
import { snapshotsOf, useVisibleAgentSources } from './use-visible-overview';

const NOT_READ: AgentOverview = [];

export const waitingRunsOf = (overview: AgentOverview, postponed: RunKeys): readonly AgentRun[] =>
  runsInState(overview, 'needsMe').filter(
    (run) => !isOutdated(run) && !postponed.has(runKeyOf(run)),
  );

export const useWaitingRuns = (): readonly AgentRun[] => {
  const { data = NOT_READ } = useAgentOverviewQuery(useVisibleAgentClient());
  const sources = useVisibleAgentSources();
  const postponed = usePostponedKeys(data);
  return useMemo(
    () => waitingRunsOf(snapshotsOf(data, sources ?? []), postponed),
    [data, postponed, sources],
  );
};
