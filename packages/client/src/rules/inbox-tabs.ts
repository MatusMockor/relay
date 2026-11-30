import type { SplitEntry } from '@relay/shared';
import type { AccountScope } from './accounts';

export const MAIN_TAB_LABEL = 'Dôležité';

export const splitsInScope = (splits: readonly SplitEntry[], scope: AccountScope): SplitEntry[] =>
  [...splits]
    .filter((split) => scope === 'all' || split.accountId === null || split.accountId === scope)
    .sort((a, b) => a.order - b.order);
