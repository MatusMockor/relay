import type { ThreadSummary } from '@relay/shared';
import { AccountSquare, cx, Icon } from '@relay/ui';
import { useLayoutEffect, useRef } from 'react';
import { ThreadSubject } from '../mail/ThreadSubject';
import { rowActionLabel, rowLabel, useRowContent } from '../mail/use-row-content';
import { isUsingPointer } from '../shell/pressed-control';

export interface TaskRowProps {
  readonly thread: ThreadSummary;
  readonly busy: boolean;
  readonly onOpen: () => void;
  readonly onComplete: () => void;
}

export function TaskRow({ thread, busy, onOpen, onComplete }: TaskRowProps) {
  const check = useRef<HTMLButtonElement>(null);
  const checkFocused = useRef(false);
  const row = useRef<HTMLButtonElement>(null);
  const content = useRowContent(thread);
  const { sender, account, time, spoken } = content;
  useLayoutEffect(() => {
    if (!busy || !checkFocused.current) {
      return;
    }
    checkFocused.current = false;
    const free = [document.body, check.current].some((item) => item === document.activeElement);
    if (isUsingPointer() || !free) {
      return;
    }
    row.current?.focus({ preventScroll: true });
  }, [busy]);
  return (
    <div className="m-task">
      <button
        ref={check}
        type="button"
        className="m-task-check"
        disabled={busy}
        aria-label={rowActionLabel('Dokončiť úlohy', content)}
        onFocus={() => {
          checkFocused.current = true;
        }}
        onBlur={() => {
          checkFocused.current = false;
        }}
        onClick={onComplete}
      >
        <span>
          <Icon name="check" size={16} />
        </span>
      </button>
      <button
        ref={row}
        type="button"
        className={cx('m-row', thread.unread && 'unread')}
        aria-label={rowLabel([spoken.unread, spoken.subject, sender, time.spoken, spoken.account])}
        onClick={onOpen}
      >
        <span className="m-row-subject">
          <ThreadSubject thread={thread} />
        </span>
        <span className="m-row-top">
          <span className="m-row-sender">{sender}</span>
          {account === null ? null : <AccountSquare account={account} small />}
          <time dateTime={time.at}>{time.text}</time>
        </span>
      </button>
    </div>
  );
}
