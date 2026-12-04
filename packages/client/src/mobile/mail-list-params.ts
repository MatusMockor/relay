import type { SplitId } from '@relay/shared';
import type { ThreadListParams } from '../data/MailClient';
import type { AccountScope } from '../rules/accounts';
import type { MailView } from './mail-view';

export interface MailListInput {
  readonly view: MailView;
  readonly scope: AccountScope;
  readonly splitId: SplitId | null;
}

export const scopeParams = (scope: AccountScope): Pick<ThreadListParams, 'accountId'> =>
  scope === 'all' ? {} : { accountId: scope };

export const mailListParams = ({ view, scope, splitId }: MailListInput): ThreadListParams => ({
  view,
  ...scopeParams(scope),
  ...(view !== 'inbox' || splitId === null ? {} : { splitId }),
});
