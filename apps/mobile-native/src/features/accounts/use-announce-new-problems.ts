import type { AccountId } from '@relay/shared';
import { useEffect, useRef } from 'react';
import { AccessibilityInfo } from 'react-native';

export interface AnnouncedProblem {
  readonly accountId: AccountId;
  readonly message: string;
}

export const useAnnounceNewProblems = (problems: readonly AnnouncedProblem[]): void => {
  const announced = useRef<ReadonlySet<AccountId>>(new Set());
  useEffect(() => {
    const fresh = problems.filter((problem) => !announced.current.has(problem.accountId));
    announced.current = new Set(problems.map((problem) => problem.accountId));
    if (fresh.length === 0) {
      return;
    }
    AccessibilityInfo.announceForAccessibility(fresh.map((problem) => problem.message).join(' '));
  }, [problems]);
};
