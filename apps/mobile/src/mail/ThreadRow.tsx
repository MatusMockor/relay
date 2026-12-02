import type { ThreadSummary } from '@relay/shared';
import { AccountSquare, cx } from '@relay/ui';
import { useId } from 'react';
import { ThreadSubject } from './ThreadSubject';
import { rowLabel, useRowContent } from './use-row-content';

export interface ThreadRowProps {
  readonly thread: ThreadSummary;
  readonly onOpen: () => void;
}

export function ThreadRow({ thread, onOpen }: ThreadRowProps) {
  const snippetId = useId();
  const { sender, account, time, spoken } = useRowContent(thread);
  return (
    <button
      type="button"
      className={cx('m-row', thread.unread && 'unread')}
      aria-label={rowLabel([spoken.unread, sender, spoken.subject, time.spoken, spoken.account])}
      aria-describedby={snippetId}
      onClick={onOpen}
    >
      <span className="m-row-top">
        <span className="m-row-sender">{sender}</span>
        {account === null ? null : <AccountSquare account={account} small />}
        <time dateTime={time.at}>{time.text}</time>
      </span>
      <span className="m-row-subject">
        <ThreadSubject thread={thread} />
      </span>
      <span id={snippetId} className="m-row-snippet">
        {thread.snippet}
      </span>
    </button>
  );
}
