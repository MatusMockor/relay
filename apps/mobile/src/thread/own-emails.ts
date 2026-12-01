import { useAccounts } from '@relay/client/react';
import type { Address, Message } from '@relay/shared';
import { useMemo } from 'react';

const NO_EMAILS: ReadonlySet<string> = new Set();

export const emailKey = (email: string): string => email.trim().toLowerCase();

export const isOwnAddress = (address: Address, ownEmails: ReadonlySet<string>): boolean => {
  const key = emailKey(address.email);
  return [...ownEmails].some((email) => emailKey(email) === key);
};

export const isOwnMessage = (
  { from }: Pick<Message, 'from'>,
  ownEmails: ReadonlySet<string>,
): boolean => from !== null && isOwnAddress(from, ownEmails);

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
