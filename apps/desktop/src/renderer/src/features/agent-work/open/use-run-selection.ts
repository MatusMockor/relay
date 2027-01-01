import type { AgentWorkRef } from '@relay/shared';
import { useEffect } from 'react';
import { setUi } from '../../../state/ui-store';
import { runKeyOf } from '../../agents/run-key';
import { useWorkRun } from '../runs/use-work-runs';

export const useRunSelection = (work: AgentWorkRef): void => {
  const run = useWorkRun(work);
  const key = run === null ? null : runKeyOf(run);
  useEffect(() => {
    if (key !== null) {
      setUi({ agentRunKey: key });
    }
  }, [key]);
};
