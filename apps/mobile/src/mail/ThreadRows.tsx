import { describeError, type ThreadListParams } from '@relay/client';
import { useThreadList, useThreadListPaging } from '@relay/client/react';
import type { ThreadSummary } from '@relay/shared';
import { hashKey } from '@tanstack/react-query';
import { type ReactNode, useRef } from 'react';
import { ListStatus } from './ListStatus';
import { NextPage } from './NextPage';

export interface ThreadRowsProps {
  readonly params: ThreadListParams;
  readonly emptyText: string;
  readonly renderRow: (thread: ThreadSummary) => ReactNode;
}

function ThreadRowsContent({ params, emptyText, renderRow }: ThreadRowsProps) {
  const scroller = useRef<HTMLDivElement>(null);
  const list = useThreadList(params);
  const page = list.isPlaceholderData ? undefined : list.data;
  const paging = useThreadListPaging(params, page);
  if (page === undefined && list.isError) {
    return (
      <ListStatus
        text={describeError(list.error)}
        onRetry={() => {
          void list.refetch();
        }}
      />
    );
  }
  if (page === undefined) {
    return <ListStatus text="Načítavam konverzácie…" loading />;
  }
  const { items, nextCursor } = page;
  if (items.length === 0 && nextCursor === null) {
    return <ListStatus text={emptyText} />;
  }
  return (
    <div ref={scroller} className="m-list">
      <ul role="list" aria-label="Konverzácie">
        {items.map((thread) => (
          <li key={thread.id}>{renderRow(thread)}</li>
        ))}
      </ul>
      {nextCursor === null ? null : (
        <NextPage paging={paging} cursor={nextCursor} scroller={scroller} />
      )}
    </div>
  );
}

export function ThreadRows(props: ThreadRowsProps) {
  return <ThreadRowsContent key={hashKey([props.params])} {...props} />;
}
