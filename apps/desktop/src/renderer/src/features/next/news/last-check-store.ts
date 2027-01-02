import type { AgentOverview } from '@relay/shared';
import { create } from 'zustand';
import { readStored, writeStored } from '../../emoji/stored-value';
import { checkAfterLook, checkAfterReading, type LastCheck, LastCheckSchema } from './last-check';

export const LAST_CHECK_KEY = 'relay.next.last-check';

interface LastCheckState {
  readonly check: LastCheck | null;
}

const stored = (): LastCheckState => ({
  check: readStored<LastCheck | null>(LAST_CHECK_KEY, LastCheckSchema, null),
});

export const useLastCheckStore = create<LastCheckState>(stored);

const save = (check: LastCheck): void => {
  if (check === useLastCheckStore.getState().check) {
    return;
  }
  writeStored(LAST_CHECK_KEY, check);
  useLastCheckStore.setState({ check });
};

export const reloadLastCheck = (): void => {
  useLastCheckStore.setState(stored());
};

export const noteReading = (overview: AgentOverview, now: Date): void => {
  const { check } = useLastCheckStore.getState();
  if (check !== null) {
    save(checkAfterReading(check, overview, now));
  }
};

export const noteLook = (overview: AgentOverview, now: Date): void => {
  save(checkAfterLook(useLastCheckStore.getState().check, overview, now));
};
