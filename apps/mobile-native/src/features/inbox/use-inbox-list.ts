import type { ThreadListParams } from '@relay/client';
import { mailListParams, type MailView } from '@relay/client/mobile';
import { type ListPaging, useThreadList, useThreadListPaging } from '@relay/client/react';
import type { ThreadPage } from '@relay/shared';
import { useMemo } from 'react';
import { useVisibleThreadPage } from '../accounts/use-visible-threads';
import { useAccountScope } from './use-account-scope';
import { useInboxScope } from './use-inbox-scope';

export interface InboxParams {
  readonly view: MailView;
  readonly params: ThreadListParams;
}

export interface InboxList {
  readonly page: ThreadPage | undefined;
  readonly failed: boolean;
  readonly paging: ListPaging;
  readonly refetch: () => Promise<unknown>;
}

export const useInboxParams = (): InboxParams => {
  const view = useInboxScope((state) => state.view);
  const { scope } = useAccountScope();
  const params = useMemo(() => mailListParams({ view, scope, splitId: null }), [view, scope]);
  return { view, params };
};

export const useInboxList = (params: ThreadListParams): InboxList => {
  const list = useThreadList(params);
  const page = list.isPlaceholderData ? undefined : list.data;
  const paging = useThreadListPaging(params, page);
  const visible = useVisibleThreadPage(page);
  return {
    page: visible,
    failed: page === undefined && list.isError,
    paging,
    refetch: list.refetch,
  };
};
