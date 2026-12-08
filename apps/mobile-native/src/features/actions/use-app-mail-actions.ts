import { type MailActions, useMailActions } from '@relay/client/react';
import { useAppServices } from '../../app/app-services';
import { appToasts } from '../../ui/toasts';
import { appCompletions } from '../tasks/completions';
import { describeActionFailure } from './action-failure';

export const useAppMailActions = (): MailActions => {
  const { now, sends } = useAppServices();
  return useMailActions({
    toasts: appToasts,
    now,
    busy: appCompletions.isBusy,
    describeFailure: describeActionFailure(sends.log, 'A mail action'),
  });
};
