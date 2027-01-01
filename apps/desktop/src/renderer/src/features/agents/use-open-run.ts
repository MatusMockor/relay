import type { AgentRun } from '@relay/shared';
import { useCallback } from 'react';
import { useAppContext } from '../../data/hooks/services-context';
import { setUi } from '../../state/ui-store';
import { showToast } from '../../state/toast-store';
import { openAgentWork } from '../mail/navigation';
import { markRunOpened } from '../next/seen-runs-store';
import { runKeyOf } from './run-key';
import { SOURCE_NAME } from './source-meta';

export const NO_LINK_TEXT = 'Táto úloha nemá odkaz.';

export const useOpenRun = (): ((run: AgentRun) => void) => {
  const { platform, now } = useAppContext();
  return useCallback(
    (run) => {
      if (run.work !== null) {
        openAgentWork(run.work);
        setUi({ agentRunKey: runKeyOf(run) });
        markRunOpened(run, now?.() ?? new Date());
        return;
      }
      if (run.url === null) {
        showToast(`${NO_LINK_TEXT} Nájdeš ju priamo v aplikácii ${SOURCE_NAME[run.source]}.`);
        return;
      }
      platform.openExternal(run.url);
      markRunOpened(run, now?.() ?? new Date());
    },
    [now, platform],
  );
};
