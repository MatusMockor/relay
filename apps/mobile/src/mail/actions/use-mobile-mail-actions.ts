import { type MailActions, useMailActions } from '@relay/client/react';
import { useDependencies } from '../../composition/dependencies-context';
import { isCompletionBusy } from '../../state/completion-store';
import { toastStore } from '../../state/toast-store';

export const useMobileMailActions = (): MailActions => {
  const { now } = useDependencies();
  return useMailActions({ toasts: toastStore, now, busy: isCompletionBusy });
};
