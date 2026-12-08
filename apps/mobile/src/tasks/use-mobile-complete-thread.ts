import type { ThreadSummary } from '@relay/shared';
import { useCompleteThread } from '@relay/client/react';
import { useDependencies } from '../composition/dependencies-context';
import { completionStore } from '../state/completions';
import { toastStore } from '../state/toast-store';

export const useMobileCompleteThread = (): ((thread: ThreadSummary) => void) => {
  const { now } = useDependencies();
  return useCompleteThread({ toasts: toastStore, completions: completionStore, now });
};
