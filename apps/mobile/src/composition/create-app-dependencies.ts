import { DEFAULT_UNDO_SEND_MS } from '@relay/client';
import { createDemoMailClient } from '@relay/client/demo';
import { CapacitorMobilePlatform } from '../platform/CapacitorMobilePlatform';
import type { AppDependencies } from './dependencies-context';

export const createAppDependencies = (): AppDependencies => {
  const now = () => new Date();
  return {
    client: createDemoMailClient({ now }),
    platform: new CapacitorMobilePlatform(),
    now,
    undoSendMs: DEFAULT_UNDO_SEND_MS,
  };
};
