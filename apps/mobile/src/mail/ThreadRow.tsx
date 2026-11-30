import { jiraActorOf } from '@relay/client';
import { displaySubject, type ThreadSummary } from '@relay/shared';
import { AccountSquare, cx } from '@relay/ui';
import { useId } from 'react';
import { useDependencies } from '../composition/dependencies-context';
import { accountLabel, accountLike } from './account-display';
import { rowTimeOf } from './row-time';
import { useRowView } from './row-view';
import { useAccountScope } from './use-account-scope';

export interface ThreadRowProps {
  readonly thread: ThreadSummary;
  readonly onOpen: () => void;
}

const senderOf = (thread: ThreadSummary): string => {
  const first = thread.participants[0];
  return jiraActorOf(thread) ?? first?.name ?? first?.email ?? 'Neznámy';
};

const subjectOf = ({ subject, jiraKey }: ThreadSummary): string => {
  const shown = displaySubject(subject, jiraKey);
  return shown === '' ? '(bez predmetu)' : shown;
};

export function ThreadRow({ thread, onOpen }: ThreadRowProps) {
  const snippetId = useId();
  const { now } = useDependencies();
  const { accounts, unified } = useAccountScope();
  const account = unified ? accounts.find(({ id }) => id === thread.accountId) : undefined;
  const sender = senderOf(thread);
  const subject = subjectOf(thread);
  const time = rowTimeOf(thread, useRowView(), now());
  const label = [
    thread.unread ? 'Neprečítané' : null,
    sender,
    [thread.jiraKey, subject].filter((part) => part !== null).join(' '),
    time.spoken,
    account === undefined ? null : `účet ${accountLabel(account, accounts)}`,
  ];
  return (
    <button
      type="button"
      className={cx('m-row', thread.unread && 'unread')}
      aria-label={label.filter((part) => part !== null).join(', ')}
      aria-describedby={snippetId}
      onClick={onOpen}
    >
      <span className="m-row-top">
        <span className="m-row-sender">{sender}</span>
        {account === undefined ? null : <AccountSquare account={accountLike(account)} small />}
        <time dateTime={time.at}>{time.text}</time>
      </span>
      <span className="m-row-subject">
        {thread.jiraKey === null ? null : <span className="m-row-key">{thread.jiraKey} </span>}
        {subject}
      </span>
      <span id={snippetId} className="m-row-snippet">
        {thread.snippet}
      </span>
    </button>
  );
}
