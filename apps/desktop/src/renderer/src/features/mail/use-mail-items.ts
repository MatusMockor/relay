import { useMemo } from 'react';
import {
  type ListPaging,
  NO_PAGING,
  useDrafts,
  useScheduled,
  useThreadList,
  useThreadListPaging,
} from '@relay/client/react';
import { isMailFolder, usesThreadList } from '../../state/folders';
import { useUiStore } from '../../state/ui-store';
import { orderTaskItems, priorityOfItem } from '../tasks/thread-priorities';
import { usePendingPriorities } from '../tasks/use-pending-priorities';
import { draftItems, itemAccountId, type MailItem, scheduledItems, threadItem } from './list-items';
import type { SourceStatus } from '../sources/merge-sources';
import { sourceStatusOf } from '../sources/source-status';
import { useListParams } from './use-list-params';

export interface MailItems {
  readonly items: readonly MailItem[];
  readonly loading: boolean;
  readonly paging: ListPaging;
  readonly placeholder: boolean;
  readonly status: SourceStatus;
  readonly retry: () => void;
}

export const useMailItems = (): MailItems => {
  const folder = useUiStore((state) => state.folder);
  const scope = useUiStore((state) => state.scope);
  const isDrafts = folder.kind === 'view' && folder.view === 'drafts';
  const isScheduled = folder.kind === 'view' && folder.view === 'scheduled';
  const isTasks = folder.kind === 'view' && folder.view === 'tasks';
  const hasMail = isMailFolder(folder) || usesThreadList(folder);
  const pending = usePendingPriorities();
  const params = useListParams();
  const threads = useThreadList(params, usesThreadList(folder));
  const threadPaging = useThreadListPaging(
    params,
    threads.isPlaceholderData ? undefined : threads.data,
  );
  const paging = usesThreadList(folder) ? threadPaging : NO_PAGING;
  const drafts = useDrafts();
  const scheduled = useScheduled();
  const listed = useMemo(() => {
    const inScope = (item: MailItem) => scope === 'all' || itemAccountId(item) === scope;
    if (!hasMail) {
      return { items: [], loading: false };
    }
    if (isDrafts) {
      return {
        items: draftItems(drafts.data ?? [], scheduled.data ?? []).filter(inScope),
        loading: drafts.isPending || scheduled.isPending,
      };
    }
    if (isScheduled) {
      return {
        items: scheduledItems(scheduled.data ?? [], drafts.data ?? []).filter(inScope),
        loading: scheduled.isPending,
      };
    }
    const items = (threads.data?.items ?? []).map(threadItem);
    return {
      items: isTasks ? orderTaskItems(items, priorityOfItem(pending)) : items,
      loading: threads.isPending,
    };
  }, [
    hasMail,
    isTasks,
    pending,
    isDrafts,
    isScheduled,
    drafts.data,
    drafts.isPending,
    scheduled.data,
    scheduled.isPending,
    threads.data,
    threads.isPending,
    scope,
  ]);
  const placeholder = usesThreadList(folder) && threads.isPlaceholderData;
  return {
    ...listed,
    paging,
    placeholder,
    status: sourceStatusOf([threads]),
    retry: () => {
      void threads.refetch();
    },
  };
};
