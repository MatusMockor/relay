import type { AgentRun } from '@relay/shared';
import { useAppContext } from '../../data/hooks/services-context';
import { showToast } from '../../state/toast-store';
import { SOURCE_NAME } from './source-meta';

export const NO_LINK_TEXT = 'Táto úloha nemá odkaz.';

export const useOpenRun = (): ((run: AgentRun) => void) => {
  const { platform } = useAppContext();
  return ({ source, url }) => {
    if (url === null) {
      showToast(`${NO_LINK_TEXT} Nájdeš ju priamo v aplikácii ${SOURCE_NAME[source]}.`);
      return;
    }
    platform.openExternal(url);
  };
};
