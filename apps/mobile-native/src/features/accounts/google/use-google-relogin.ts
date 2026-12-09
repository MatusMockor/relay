import { useClient } from '@relay/client/react';
import type { AccountId, MailAccount } from '@relay/shared';
import { useCallback, useEffect, useState } from 'react';
import { useAppServices } from '../../../app/app-services';
import { accountProblemsOf } from '../account-problems';
import { useGateReleased } from '../registration-gate';
import { googleReloginProblem } from './google-sign-in-problem';
import { SIGN_IN_BUSY, useSignInFlight } from './use-sign-in-flight';

export interface ReloginStatus {
  readonly busy: boolean;
  readonly problem: string | null;
}

export interface GoogleReloginState {
  readonly start: (account: MailAccount) => void;
  readonly statusOf: (accountId: AccountId) => ReloginStatus | undefined;
}

const failsLogin = (accounts: readonly MailAccount[], accountId: AccountId | null): boolean =>
  accountId !== null &&
  accountProblemsOf(accounts).some(
    (problem) => problem.account.id === accountId && problem.kind === 'login',
  );

const recovered = (accounts: readonly MailAccount[], accountId: AccountId | null): boolean => {
  if (accountId === null) {
    return false;
  }
  const account = accounts.find((candidate) => candidate.id === accountId);
  return account === undefined || (account.status === 'connected' && account.lastError === null);
};

export const useGoogleRelogin = (accounts: readonly MailAccount[]): GoogleReloginState => {
  const { google } = useAppServices();
  const client = useClient();
  const flight = useSignInFlight();
  const { dismissProblem } = flight;
  const [accountId, setAccountId] = useState<AccountId | null>(null);
  const [refusedId, setRefusedId] = useState<AccountId | null>(null);
  useGateReleased(
    useCallback(() => {
      setRefusedId(null);
    }, []),
  );
  const failing = failsLogin(accounts, accountId);
  const recovers = recovered(accounts, accountId);

  useEffect(() => {
    if (!recovers) {
      return;
    }
    dismissProblem();
  }, [recovers, dismissProblem]);

  const start = (account: MailAccount) => {
    const claimed = flight.run(async (registered) => {
      setAccountId(account.id);
      try {
        await google.signIn({ accountId: account.id, loginHint: account.email });
      } catch (error) {
        return googleReloginProblem(error, account.email);
      }
      registered();
      await client.syncNow(account.id).catch(() => undefined);
      await flight.refreshLists();
      return null;
    });
    setRefusedId(claimed ? null : account.id);
  };

  const statusOf = (id: AccountId): ReloginStatus | undefined => {
    if (id === refusedId) {
      return { busy: false, problem: SIGN_IN_BUSY };
    }
    if (id !== accountId) {
      return undefined;
    }
    return { busy: flight.busy, problem: failing ? flight.problem : null };
  };

  return { start, statusOf };
};
