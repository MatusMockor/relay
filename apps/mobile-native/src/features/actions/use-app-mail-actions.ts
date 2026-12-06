import { errorCopyOf } from '@relay/client/mobile';
import { type MailActions, useMailActions } from '@relay/client/react';
import { useAppServices } from '../../app/app-services';
import { appToasts } from '../../ui/toasts';

const noThreadBusy = (): boolean => false;

export const useAppMailActions = (): MailActions => {
  const { now, sends } = useAppServices();
  const describeFailure = (error: unknown): string => {
    sends.log(`A mail action failed: ${String(error)}`);
    return errorCopyOf(error);
  };
  return useMailActions({ toasts: appToasts, now, busy: noThreadBusy, describeFailure });
};
