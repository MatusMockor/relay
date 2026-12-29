import { useDrafts } from '@relay/client/react';
import type { ToastAction } from '@relay/ui';
import { useEffect, useMemo } from 'react';
import { isGone, type ReturnedNotice, returnedNoticesOf } from './returned-notices';
import { useRecoveredStore } from './recovery/recovered-store';
import { loadReturned, settleReturned, useReturnedStore } from './returned-store';
import { useAccountsModel } from './use-accounts-model';
import { useOpenDraft } from './use-open-draft';

export interface ReturnedToast {
  readonly key: string;
  readonly message: string;
  readonly action: ToastAction;
  readonly close: () => void;
}

export const useReturnedSends = (): readonly ReturnedToast[] => {
  const { accounts } = useAccountsModel();
  const drafts = useDrafts().data;
  const stored = useReturnedStore((state) => state.returned);
  const recovered = useRecoveredStore((state) => state.copies);
  const { openDraft, openDrafts } = useOpenDraft();
  useEffect(loadReturned, []);
  const returned = useMemo(() => {
    const known = new Set(accounts.map(({ id }) => id));
    return stored.filter(({ accountId }) => known.has(accountId));
  }, [accounts, stored]);
  useEffect(() => {
    if (drafts !== undefined) {
      settleReturned((send) => returned.includes(send) && isGone(send, drafts));
    }
  }, [drafts, returned]);
  if (drafts === undefined || recovered === null) {
    return [];
  }
  const withText = new Set(recovered.map(({ id }) => id));
  const actionOf = ({ draft, sends }: ReturnedNotice, close: () => void): ToastAction => {
    if (draft !== null) {
      return {
        label: 'Otvoriť',
        run: () => {
          openDraft(draft);
        },
      };
    }
    return {
      label: 'Otvoriť Koncepty',
      run: () => {
        close();
        openDrafts(sends.map(({ accountId }) => accountId));
      },
    };
  };
  return returnedNoticesOf(
    returned.filter(({ id }) => !withText.has(id)),
    drafts,
  ).map((notice) => {
    const close = () => {
      settleReturned((send) => notice.sends.includes(send));
    };
    return {
      key: notice.key,
      message: notice.message,
      action: actionOf(notice, close),
      close,
    };
  });
};
