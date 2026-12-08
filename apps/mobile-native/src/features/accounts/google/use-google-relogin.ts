import { useClient } from '@relay/client/react';
import type { AccountId, MailAccount } from '@relay/shared';
import { useState } from 'react';
import { useAppServices } from '../../../app/app-services';
import { googleReloginProblem } from './google-sign-in-problem';
import { useSignInFlight } from './use-sign-in-flight';

export interface GoogleReloginState {
  readonly start: (account: MailAccount) => void;
  readonly accountId: AccountId | null;
  readonly busy: boolean;
  readonly problem: string | null;
}

export const useGoogleRelogin = (): GoogleReloginState => {
  const { google } = useAppServices();
  const client = useClient();
  const flight = useSignInFlight();
  const [accountId, setAccountId] = useState<AccountId | null>(null);

  const start = (account: MailAccount) => {
    flight.run(async () => {
      setAccountId(account.id);
      try {
        await google.signIn({ accountId: account.id, loginHint: account.email });
      } catch (error) {
        return googleReloginProblem(error, account.email);
      }
      await client.syncNow(account.id).catch(() => undefined);
      await flight.refreshLists();
      return null;
    });
  };

  return { start, accountId, busy: flight.busy, problem: flight.problem };
};
