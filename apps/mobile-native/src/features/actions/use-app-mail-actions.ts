import { type MailActions, useMailActions } from '@relay/client/react';
import { useAppServices } from '../../app/app-services';
import { appToasts } from '../../ui/toasts';

const noThreadBusy = (): boolean => false;

export const useAppMailActions = (): MailActions => {
  const { now } = useAppServices();
  return useMailActions({ toasts: appToasts, now, busy: noThreadBusy });
};
