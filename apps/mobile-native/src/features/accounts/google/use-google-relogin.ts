import { useClient } from '@relay/client/react';
import type { AccountId, MailAccount } from '@relay/shared';
import { useEffect, useState } from 'react';
import { useAppServices } from '../../../app/app-services';
import { accountProblemsOf } from '../account-problems';
import { googleReloginProblem } from './google-sign-in-problem';
import { useSignInFlight } from './use-sign-in-flight';

export interface GoogleReloginState {
  readonly start: (account: MailAccount) => void;
  readonly accountId: AccountId | null;
  readonly busy: boolean;
  readonly problem: string | null;
}

const failsLogin = (accounts: readonly MailAccount[], accountId: AccountId | null): boolean =>
  accountId !== null &&
  accountProblemsOf(accounts).some(
    (problem) => problem.account.id === accountId && problem.kind === 'login',
  );

export const useGoogleRelogin = (accounts: readonly MailAccount[]): GoogleReloginState => {
  const { google } = useAppServices();
  const client = useClient();
  const flight = useSignInFlight();
  const { dismissProblem } = flight;
  const [accountId, setAccountId] = useState<AccountId | null>(null);
  const failing = failsLogin(accounts, accountId);

  useEffect(() => {
    if (failing) {
      return;
    }
    dismissProblem();
  }, [failing, dismissProblem]);

  const start = (account: MailAccount) => {
    flight.run(async (registered) => {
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
  };

  return { start, accountId, busy: flight.busy, problem: failing ? flight.problem : null };
};
