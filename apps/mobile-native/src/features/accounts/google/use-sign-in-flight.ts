import { queryKeys } from '@relay/client/react';
import { useNavigation } from '@react-navigation/native';
import { useQueryClient } from '@tanstack/react-query';
import { useCallback, useRef, useState } from 'react';
import { AccessibilityInfo } from 'react-native';
import type { RootNavigation } from '../../../navigation/routes';
import { useMountedRef } from '../finish-account-add';
import { useRegistrationGate } from '../registration-gate';

export type SignInWork = (registered: () => void) => Promise<string | null>;

export const SIGN_IN_BUSY = 'Prebieha iné prihlásenie. Skús to o chvíľu.';

export interface SignInFlight {
  readonly busy: boolean;
  readonly problem: string | null;
  readonly navigation: RootNavigation;
  readonly run: (work: SignInWork) => boolean;
  readonly dismissProblem: () => void;
  readonly owns: () => boolean;
  readonly refreshLists: () => Promise<unknown>;
}

export const useSignInFlight = (): SignInFlight => {
  const navigation = useNavigation<RootNavigation>();
  const queryClient = useQueryClient();
  const mounted = useMountedRef();
  const gate = useRegistrationGate();
  const latest = useRef(0);
  const dismissed = useRef(0);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const dismissProblem = useCallback(() => {
    dismissed.current = latest.current;
    setProblem(null);
  }, []);

  const begin = (): number | null => {
    if (!gate.claim()) {
      AccessibilityInfo.announceForAccessibility(SIGN_IN_BUSY);
      return null;
    }
    latest.current += 1;
    setBusy(true);
    setProblem(null);
    return latest.current;
  };

  const settle = (attempt: number, next: string | null) => {
    if (!mounted.current || attempt !== latest.current) {
      return;
    }
    setBusy(false);
    if (!navigation.isFocused() || attempt <= dismissed.current) {
      return;
    }
    setProblem(next);
    if (next !== null) {
      AccessibilityInfo.announceForAccessibility(next);
    }
  };

  const run = (work: SignInWork): boolean => {
    const attempt = begin();
    if (attempt === null) {
      return false;
    }
    let held = true;
    const registered = () => {
      if (!held) {
        return;
      }
      held = false;
      gate.release();
    };
    let outcome: string | null = null;
    void (async () => {
      try {
        outcome = await work(registered);
      } finally {
        registered();
        settle(attempt, outcome);
      }
    })().catch(() => undefined);
    return true;
  };

  return {
    busy,
    problem,
    navigation,
    run,
    dismissProblem,
    owns: () => mounted.current && navigation.isFocused(),
    refreshLists: () =>
      Promise.all([
        queryClient.invalidateQueries({ queryKey: queryKeys.accounts() }),
        queryClient.invalidateQueries({ queryKey: queryKeys.threadLists() }),
      ]),
  };
};
