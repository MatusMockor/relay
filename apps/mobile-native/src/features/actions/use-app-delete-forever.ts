import { deleteForeverFailureOf } from '@relay/client/mobile';
import { type DeleteForever, useDeleteForever } from '@relay/client/react';
import { useAppServices } from '../../app/app-services';
import { appToasts } from '../../ui/toasts';
import { appCompletions } from '../tasks/completions';

export const useAppDeleteForever = (): DeleteForever => {
  const { sends } = useAppServices();
  return useDeleteForever({
    toasts: appToasts,
    busy: appCompletions.isBusy,
    describeFailure: (error) => {
      sends.log(`Deleting forever failed: ${String(error)}`);
      return deleteForeverFailureOf(error);
    },
  });
};
