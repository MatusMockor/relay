import { useEffect } from 'react';
import { runListOf } from '../../agents/run-groups';
import { useAgentOverviewQuery, useVisibleAgentClient } from '../../agents/use-agent-overview';
import { useVisibleAgentSources } from '../../agents/use-visible-overview';
import { type KnownWork, knownWorkOf } from './known-work';
import { observeWork } from './series-store';

export const useKnownWork = (): KnownWork | null => {
  const { data } = useAgentOverviewQuery(useVisibleAgentClient());
  const sources = useVisibleAgentSources();
  const known =
    data === undefined || sources === null ? null : knownWorkOf(runListOf(data, sources), sources);
  useEffect(() => {
    observeWork(known);
  }, [known]);
  return known;
};
