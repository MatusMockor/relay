import type { AccountScope, ThreadListParams } from '@relay/client';
import type { SplitId } from '@relay/shared';
import type { MailView } from '../state/mobile-ui-store';

export interface MailListInput {
  readonly view: MailView;
  readonly scope: AccountScope;
  readonly splitId: SplitId | null;
}

export const mailListParams = ({ view, scope, splitId }: MailListInput): ThreadListParams => ({
  view,
  ...(scope === 'all' ? {} : { accountId: scope }),
  ...(view !== 'inbox' || splitId === null ? {} : { splitId }),
});
