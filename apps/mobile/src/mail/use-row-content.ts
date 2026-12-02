import { jiraActorOf } from '@relay/client';
import type { ThreadSummary } from '@relay/shared';
import type { AccountLike } from '@relay/ui';
import { useDependencies } from '../composition/dependencies-context';
import { accountLabel, accountLike } from './account-display';
import { type RowTime, rowTimeOf } from './row-time';
import { useRowView } from './row-view';
import { subjectWithKeyOf } from './thread-subject';
import { useAccountScope } from './use-account-scope';

export interface RowContent {
  readonly sender: string;
  readonly account: AccountLike | null;
  readonly time: RowTime;
  readonly spoken: {
    readonly unread: string | null;
    readonly subject: string;
    readonly account: string | null;
  };
}

const senderOf = (thread: ThreadSummary): string => {
  const first = thread.participants[0];
  return jiraActorOf(thread) ?? first?.name ?? first?.email ?? 'Neznámy';
};

export const rowLabel = (parts: readonly (string | null)[]): string =>
  parts.filter((part) => part !== null).join(', ');

export const rowActionLabel = (action: string, { sender, time, spoken }: RowContent): string =>
  rowLabel([`${action}: ${spoken.subject}`, `od ${sender}`, time.spoken, spoken.account]);

export const useRowContent = (thread: ThreadSummary): RowContent => {
  const { now } = useDependencies();
  const { accounts, unified } = useAccountScope();
  const account = unified ? accounts.find(({ id }) => id === thread.accountId) : undefined;
  return {
    sender: senderOf(thread),
    account: account === undefined ? null : accountLike(account),
    time: rowTimeOf(thread, useRowView(), now()),
    spoken: {
      unread: thread.unread ? 'Neprečítané' : null,
      subject: subjectWithKeyOf(thread),
      account: account === undefined ? null : `účet ${accountLabel(account, accounts)}`,
    },
  };
};
