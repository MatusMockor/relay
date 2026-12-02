import type { AccountScope, ThreadListParams } from '@relay/client';
import type { SplitId } from '@relay/shared';
import type { MailView } from '../state/mobile-ui-store';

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
