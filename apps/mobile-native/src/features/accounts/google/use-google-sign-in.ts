import { queryKeys, useClient } from '@relay/client/react';
import { useNavigation } from '@react-navigation/native';
import { EmailAddressSchema, type MailAccount } from '@relay/shared';
import { useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { AccessibilityInfo } from 'react-native';
import { useAppServices } from '../../../app/app-services';
import type { AddAccountOrigin, RootNavigation } from '../../../navigation/routes';
import { finishAccountAdd, useMountedRef } from '../finish-account-add';
import { type RegistrationGate, useRegistrationGate } from '../registration-gate';
import type { GoogleSignInRequest } from './google-sign-in';
import { googleReloginProblem, googleSignInProblem } from './google-sign-in-problem';

export interface GoogleSignInState {
  readonly start: (loginHint?: string) => void;
  readonly startRelogin: (account: MailAccount) => void;
  readonly busy: boolean;
  readonly problem: string | null;
}

const requestOf = (loginHint: string | undefined): GoogleSignInRequest => {
  const parsed = EmailAddressSchema.safeParse(loginHint?.trim());
  return parsed.success ? { loginHint: parsed.data } : {};
};

export const useGoogleSignIn = (
  origin?: AddAccountOrigin,
  sharedGate?: RegistrationGate,
): GoogleSignInState => {
  const { google } = useAppServices();
  const client = useClient();
  const navigation = useNavigation<RootNavigation>();
  const queryClient = useQueryClient();
  const mounted = useMountedRef();
  const gate = useRegistrationGate(sharedGate);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);

  const owns = (): boolean => mounted.current && navigation.isFocused();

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

  const refreshLists = () =>
    Promise.all([
      queryClient.invalidateQueries({ queryKey: queryKeys.accounts() }),
      queryClient.invalidateQueries({ queryKey: queryKeys.threadLists() }),
    ]);

  const begin = (): boolean => {
    if (!gate.claim()) {
      return false;
    }
    setBusy(true);
    setProblem(null);
    return true;
  };

  const start = (loginHint?: string) => {
    if (!begin()) {
      return;
    }
    void google.signIn(requestOf(loginHint)).then(
      async () => {
        await refreshLists();
        finishAccountAdd(navigation, origin, owns);
        settle(null);
      },
      (error: unknown) => {
        settle(googleSignInProblem(error));
      },
    );
  };

  const startRelogin = (account: MailAccount) => {
    if (!begin()) {
      return;
    }
    void google.signIn({ accountId: account.id, loginHint: account.email }).then(
      async () => {
        await client.syncNow(account.id).catch(() => undefined);
        await refreshLists();
        settle(null);
      },
      (error: unknown) => {
        settle(googleReloginProblem(error, account.email));
      },
    );
  };

  return { start, startRelogin, busy, problem };
};
