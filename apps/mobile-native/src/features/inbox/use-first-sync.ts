import type { ThreadListParams } from '@relay/client';
import type { MailView } from '@relay/client/mobile';
import { useThreadList } from '@relay/client/react';
import { useVisibleAccounts } from '../accounts/use-visible-accounts';
import { useVisibleThreadPage } from '../accounts/use-visible-threads';
import { awaitsFirstSync } from './first-sync';
import { useInboxScope } from './use-inbox-scope';

export const useFirstSync = (view: MailView): boolean => {
  const accounts = useVisibleAccounts();
  const scope = useInboxScope((state) => state.scope);
  const current = accounts.find((account) => account.id === scope);
  return awaitsFirstSync(view, current === undefined ? accounts : [current]);
};

export const useFirstSyncShown = (view: MailView, params: ThreadListParams): boolean => {
  const firstSync = useFirstSync(view);
  const list = useThreadList(params);
  const page = useVisibleThreadPage(list.isPlaceholderData ? undefined : list.data);
  return firstSync && page?.items.length === 0;
};
