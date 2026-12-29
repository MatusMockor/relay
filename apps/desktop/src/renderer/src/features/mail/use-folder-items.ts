import { type ListPaging, NO_PAGING } from '@relay/client/react';
import { useEffect, useMemo } from 'react';
import { useUiStore } from '../../state/ui-store';
import { mergeSources, type SourceId } from '../sources/merge-sources';
import { useChatItems } from '../sources/use-chat-items';
import type { ListItem } from './list-items';
import { useMailItems } from './use-mail-items';

export interface SourceFailure {
  readonly id: SourceId;
  readonly retry: () => void;
}

export interface FolderItems {
  readonly items: readonly ListItem[];
  readonly loading: boolean;
  readonly paging: ListPaging;
  readonly placeholder: boolean;
  readonly failures: readonly SourceFailure[];
}

const NO_FAILURES: readonly SourceFailure[] = [];

export const useFolderItems = (): FolderItems => {
  const kind = useUiStore((state) => state.folder.kind);
  const mail = useMailItems();
  const chat = useChatItems();
  const unified = kind === 'unified';
  const { hasMore, failed: pageFailed, loadMore } = mail.paging;
  const merged = useMemo(
    () =>
      mergeSources(
        unified
          ? [
              { id: 'mail', items: mail.items, status: mail.status, hasMore, pageFailed },
              {
                id: 'chat',
                items: chat.items,
                status: chat.status,
                hasMore: false,
                pageFailed: false,
              },
            ]
          : [],
      ),
    [unified, mail.items, mail.status, hasMore, pageFailed, chat.items, chat.status],
  );
  const starved = merged.starved === 'mail';
  useEffect(() => {
    if (starved) {
      loadMore();
    }
  }, [starved, loadMore]);
  if (unified) {
    const retries = {
      mail: mail.status === 'failed' ? mail.retry : mail.paging.retry,
      chat: chat.retry,
    };
    return {
      items: merged.items,
      loading: merged.loading,
      paging: merged.edge === 'mail' ? mail.paging : NO_PAGING,
      placeholder: mail.placeholder,
      failures: merged.failed.map((id) => ({ id, retry: retries[id] })),
    };
  }
  if (kind === 'chatWorkspace' || kind === 'chatConversation') {
    return {
      items: chat.items,
      loading: chat.status === 'loading',
      paging: NO_PAGING,
      placeholder: false,
      failures: chat.status === 'failed' ? [{ id: 'chat', retry: chat.retry }] : NO_FAILURES,
    };
  }
  return {
    items: mail.items,
    loading: mail.loading,
    paging: mail.paging,
    placeholder: mail.placeholder,
    failures: NO_FAILURES,
  };
};
