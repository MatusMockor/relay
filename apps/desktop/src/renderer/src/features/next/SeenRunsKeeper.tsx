import { useEffect } from 'react';
import { checkSeenRuns } from './seen-runs-store';
import { useNextAgents } from './use-next-sources';

export function SeenRunsKeeper() {
  const { overview } = useNextAgents();
  useEffect(() => {
    checkSeenRuns(overview);
  }, [overview]);
  return null;
}
