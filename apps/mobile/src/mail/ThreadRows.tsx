import { describeError, type ThreadListParams } from '@relay/client';
import { useThreadList, useThreadListPaging } from '@relay/client/react';
import type { ThreadSummary } from '@relay/shared';
import { hashKey } from '@tanstack/react-query';
import { type ReactNode, useMemo, useRef } from 'react';
import { KeepPlace } from './KeepPlace';
import { ListStatus } from './ListStatus';
import { NextPage } from './NextPage';
import { useRowFocus } from './use-row-focus';

export type ArrangeThreads = (threads: readonly ThreadSummary[]) => readonly ThreadSummary[];
export type RenderItems = (threads: readonly ThreadSummary[]) => ReactNode;

export interface ThreadRowsProps {
  readonly params: ThreadListParams;
  readonly emptyText: string;
  readonly renderRow: (thread: ThreadSummary) => ReactNode;
  readonly arrange?: ArrangeThreads;
  readonly renderLists?: (threads: readonly ThreadSummary[], renderItems: RenderItems) => ReactNode;
}

const NO_THREADS: readonly ThreadSummary[] = [];

const keepThreads: ArrangeThreads = (threads) => threads;

const renderOneList: NonNullable<ThreadRowsProps['renderLists']> = (threads, renderItems) => (
  <ul role="list" aria-label="Konverzácie">
    {renderItems(threads)}
  </ul>
);

function ThreadRowsContent({
  params,
  emptyText,
  renderRow,
  arrange = keepThreads,
  renderLists = renderOneList,
}: ThreadRowsProps) {
  const scroller = useRef<HTMLDivElement>(null);
  const list = useThreadList(params);
  const page = list.isPlaceholderData ? undefined : list.data;
  const paging = useThreadListPaging(params, page);
  const items = page?.items ?? NO_THREADS;
  const threads = useMemo(() => arrange(items), [arrange, items]);
  const { status, rowProps } = useRowFocus(threads, scroller);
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
  const { nextCursor } = page;
  if (threads.length === 0 && nextCursor === null) {
    return <ListStatus ref={status} text={emptyText} />;
  }
  return (
    <div ref={scroller} className="m-list">
      <KeepPlace cursor={nextCursor} scroller={scroller} />
      {renderLists(threads, (shown) =>
        shown.map((thread) => (
          <li key={thread.id} {...rowProps(thread.id)}>
            {renderRow(thread)}
          </li>
        )),
      )}
      {nextCursor === null ? null : (
        <NextPage paging={paging} cursor={nextCursor} scroller={scroller} />
      )}
    </div>
  );
}

export function ThreadRows(props: ThreadRowsProps) {
  return <ThreadRowsContent key={hashKey([props.params])} {...props} />;
}
