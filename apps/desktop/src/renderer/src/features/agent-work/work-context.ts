import type { AgentWorkRef } from '@relay/shared';
import { createContext, useContext } from 'react';
import type { AgentWorkClient } from './agent-work-client';
import type { WorkWatcher } from './live/work-watcher';

export interface OpenedWork {
  readonly work: AgentWorkRef;
  readonly client: AgentWorkClient;
  readonly watcher: WorkWatcher;
}

export const OpenedWorkContext = createContext<OpenedWork | null>(null);

export const useOpenedWork = (): OpenedWork => {
  const value = useContext(OpenedWorkContext);
  if (value === null) {
    throw new Error('OpenedWorkContext chýba');
  }
  return value;
};
