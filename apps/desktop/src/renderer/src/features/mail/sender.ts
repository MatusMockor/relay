import type { AccountsModel } from './use-accounts-model';

export const ACCOUNTS_UNKNOWN = 'Účty sa nepodarilo načítať, mail sa zatiaľ nedá odoslať';
export const NO_ACCOUNT = 'Najprv pridaj e-mailový účet';
export const SENDER_GONE = 'Účet odosielateľa už nie je pripojený, vyber iný účet';

type Accounts = Pick<AccountsModel, 'byId' | 'loaded'>;

export const isSenderGone = ({ byId, loaded }: Accounts, accountId: string): boolean =>
  loaded && !byId.has(accountId);

export const senderProblem = (accounts: Accounts, accountId: string | undefined): string | null => {
  if (!accounts.loaded) {
    return ACCOUNTS_UNKNOWN;
  }
  if (accountId === undefined) {
    return NO_ACCOUNT;
  }
  return isSenderGone(accounts, accountId) ? SENDER_GONE : null;
};
