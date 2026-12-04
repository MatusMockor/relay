import {
  accountLabel,
  type RowTime,
  rowTimeOf,
  subjectWithKeyOf,
  summarySenderOf,
} from '@relay/client/mobile';
import type { ThreadSummary } from '@relay/shared';
import type { AccountLike } from '@relay/ui';
import { useDependencies } from '../composition/dependencies-context';
import { accountLike } from './account-display';
import { useRowView } from './row-view';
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

export const rowLabel = (parts: readonly (string | null)[]): string =>
  parts.filter((part) => part !== null).join(', ');

export const rowActionLabel = (action: string, { sender, time, spoken }: RowContent): string =>
  rowLabel([`${action}: ${spoken.subject}`, `od ${sender}`, time.spoken, spoken.account]);

export const useRowContent = (thread: ThreadSummary): RowContent => {
  const { now } = useDependencies();
  const { accounts, unified } = useAccountScope();
  const account = unified ? accounts.find(({ id }) => id === thread.accountId) : undefined;
  return {
    sender: summarySenderOf(thread),
    account: account === undefined ? null : accountLike(account),
    time: rowTimeOf(thread, useRowView(), now()),
    spoken: {
      unread: thread.unread ? 'Neprečítané' : null,
      subject: subjectWithKeyOf(thread),
      account: account === undefined ? null : `účet ${accountLabel(account, accounts)}`,
    },
  };
};
