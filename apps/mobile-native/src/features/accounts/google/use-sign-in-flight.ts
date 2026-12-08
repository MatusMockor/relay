import { queryKeys } from '@relay/client/react';
import { useNavigation } from '@react-navigation/native';
import { useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { AccessibilityInfo } from 'react-native';
import type { RootNavigation } from '../../../navigation/routes';
import { useMountedRef } from '../finish-account-add';
import { useRegistrationGate } from '../registration-gate';

export interface SignInFlight {
  readonly busy: boolean;
  readonly problem: string | null;
  readonly navigation: RootNavigation;
  readonly run: (work: () => Promise<string | null>) => void;
  readonly owns: () => boolean;
  readonly refreshLists: () => Promise<unknown>;
}

export const useSignInFlight = (): SignInFlight => {
  const navigation = useNavigation<RootNavigation>();
  const queryClient = useQueryClient();
  const mounted = useMountedRef();
  const gate = useRegistrationGate();
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);

  const begin = (): boolean => {
    if (!gate.claim()) {
      return false;
    }
    setBusy(true);
    setProblem(null);
    return true;
  };

  const settle = (next: string | null) => {
    gate.release();
    if (!mounted.current) {
      return;
    }
    setBusy(false);
    if (!navigation.isFocused()) {
      return;
    }
    setProblem(next);
    if (next !== null) {
      AccessibilityInfo.announceForAccessibility(next);
    }
  };

  const run = (work: () => Promise<string | null>) => {
    if (!begin()) {
      return;
    }
    let outcome: string | null = null;
    void (async () => {
      try {
        outcome = await work();
      } finally {
        settle(outcome);
      }
    })().catch(() => undefined);
  };

  return {
    busy,
    problem,
    navigation,
    run,
    owns: () => mounted.current && navigation.isFocused(),
    refreshLists: () =>
      Promise.all([
        queryClient.invalidateQueries({ queryKey: queryKeys.accounts() }),
        queryClient.invalidateQueries({ queryKey: queryKeys.threadLists() }),
      ]),
  };
};
