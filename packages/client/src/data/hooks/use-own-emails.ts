import { useMemo } from 'react';
import { useAccounts } from './use-mail-queries';

const NO_EMAILS: ReadonlySet<string> = new Set();

export interface OwnEmails {
  readonly emails: ReadonlySet<string>;
  readonly ready: boolean;
}

export const useOwnEmails = (): OwnEmails => {
  const { data } = useAccounts();
  const emails = useMemo(
    () => (data === undefined ? NO_EMAILS : new Set(data.map(({ email }) => email))),
    [data],
  );
  return { emails, ready: data !== undefined };
};
