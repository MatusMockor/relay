import { type MailActions, useMailActions } from '@relay/client/react';
import { useDependencies } from '../../composition/dependencies-context';
import { completionStore } from '../../state/completions';
import { toastStore } from '../../state/toast-store';

export const useMobileMailActions = (): MailActions => {
  const { now } = useDependencies();
  return useMailActions({ toasts: toastStore, now, busy: completionStore.isBusy });
};
