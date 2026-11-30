import { type AccountScope, splitsInScope } from '@relay/client';
import { useSplits } from '@relay/client/react';
import type { SplitEntry } from '@relay/shared';
import { useLayoutEffect } from 'react';
import { useMobileUi } from '../state/mobile-ui-store';

export interface InboxSplitModel {
  readonly splits: readonly SplitEntry[];
  readonly split: SplitEntry | null;
}

export const useInboxSplit = (scope: AccountScope): InboxSplitModel => {
  const { data } = useSplits();
  const storedScope = useMobileUi((state) => state.scope);
  const storedId = useMobileUi((state) => state.splitId);
  const selectSplit = useMobileUi((state) => state.selectSplit);
  const splits = splitsInScope(data ?? [], scope);
  const stored = splits.find(({ id }) => id === storedId) ?? null;
  const split = storedScope === scope ? stored : null;
  const stale = data !== undefined && storedId !== null && split === null;
  useLayoutEffect(() => {
    if (!stale) {
      return;
    }
    selectSplit(null);
  }, [stale, selectSplit]);
  return { splits, split };
};
